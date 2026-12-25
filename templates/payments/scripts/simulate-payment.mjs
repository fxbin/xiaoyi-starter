#!/usr/bin/env node
/**
 * Zero-network local payment simulation using an ephemeral RSA-2048 keypair
 * and the real @waffo/pancake-ts verifyWebhook verifier.
 * Verifies: checkout creation, signed webhook fulfillment, replay idempotency,
 * tampered signature rejection, underpayment rejection, and 4-state revenue isolation.
 */
import assert from 'node:assert/strict'
import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { WebhookEventType } from '@waffo/pancake-ts'
import {
  filterCustomerRevenueOrders,
  MemoryPaymentStore,
  summarizeOrdersByChannel,
} from '../src/lib/payments/types.ts'
import { handleCheckoutRequest, handleWaffoWebhookRequest } from '../src/server/payment-routes.ts'

function signWaffoPayload(rawBody, privateKeyPem, timestamp = Date.now()) {
  const signer = createSign('RSA-SHA256')
  signer.update(`${timestamp}.${rawBody}`)
  signer.end()
  const sig = signer.sign(privateKeyPem, 'base64')
  return `t=${timestamp},v1=${sig}`
}

async function main() {
  const sitePath = resolve(process.cwd(), 'site.config.json')
  if (!existsSync(sitePath)) throw new Error('Missing site.config.json')
  const site = JSON.parse(readFileSync(sitePath, 'utf8'))
  const plan = site.payments?.plans?.[0]
  if (!plan) throw new Error('No plans found in site.config.json payments.plans.')

  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })

  const store = new MemoryPaymentStore()
  const storeId = 'STO_sim_001'
  const productIds = { [plan.id]: 'PRO_sim_001' }
  const origin = 'https://simulation.local'

  // 1. Simulated checkout session creation
  const checkoutRes = await handleCheckoutRequest(
    new Request(`${origin}/api/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId: plan.id }),
    }),
    {
      appEnv: 'preview',
      provider: 'waffo',
      providerEnv: 'test',
      allowedOrigins: new Set([origin]),
      defaultOrigin: origin,
      currency: site.payments.currency ?? 'USD',
      plans: site.payments.plans,
      productIds,
      store,
      isSimulation: true,
      createSession: async ({ orderId }) => ({
        sessionId: `CS_sim_${orderId.slice(0, 8)}`,
        checkoutUrl: `${origin}/simulated-checkout/${orderId}`,
      }),
    },
  )
  assert.equal(checkoutRes.status, 200)
  const checkoutJson = await checkoutRes.json()
  assert.equal(checkoutJson.channel, 'simulation')

  const validEvent = JSON.stringify({
    eventId: `EVT_${randomUUID()}`,
    eventType: WebhookEventType.OrderCompleted,
    mode: 'test',
    storeId,
    timestamp: new Date().toISOString(),
    data: {
      orderMerchantExternalId: checkoutJson.orderId,
      currency: site.payments.currency ?? 'USD',
      amount: (plan.amountCents / 100).toFixed(2),
      chargedAmount: (plan.amountCents / 100).toFixed(2),
      subtotal: (plan.amountCents / 100).toFixed(2),
      orderMetadata: { orderId: checkoutJson.orderId, planId: plan.id },
    },
  })
  const validSig = signWaffoPayload(validEvent, privateKey)

  // 2. Valid signed webhook fulfills pending -> paid
  const okRes = await handleWaffoWebhookRequest(
    new Request(`${origin}/api/webhooks/waffo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Waffo-Signature': validSig },
      body: validEvent,
    }),
    { environment: 'test', expectedStoreId: storeId, publicKey, store },
  )
  assert.equal(okRes.status, 200)
  assert.equal((await okRes.json()).duplicate, false)
  assert.equal((await store.getOrderById(checkoutJson.orderId))?.status, 'paid')

  // 3. Replay returns 200 duplicate=true (idempotent)
  const replayRes = await handleWaffoWebhookRequest(
    new Request(`${origin}/api/webhooks/waffo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Waffo-Signature': validSig },
      body: validEvent,
    }),
    { environment: 'test', expectedStoreId: storeId, publicKey, store },
  )
  assert.equal(replayRes.status, 200)
  assert.equal((await replayRes.json()).duplicate, true)

  // 4. Tampered body fails 401
  const tamperRes = await handleWaffoWebhookRequest(
    new Request(`${origin}/api/webhooks/waffo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Waffo-Signature': validSig },
      body: validEvent.replace('paid', 'tampered') + ' ',
    }),
    { environment: 'test', expectedStoreId: storeId, publicKey, store },
  )
  assert.equal(tamperRes.status, 401)

  // 5. Underpaid signed event fails 400
  const underpaidBody = JSON.stringify({
    eventId: `EVT_${randomUUID()}`,
    eventType: WebhookEventType.OrderCompleted,
    mode: 'test',
    storeId,
    timestamp: new Date().toISOString(),
    data: {
      orderMerchantExternalId: checkoutJson.orderId,
      currency: site.payments.currency ?? 'USD',
      amount: '0.01',
      chargedAmount: '0.01',
      subtotal: '0.01',
      orderMetadata: { orderId: checkoutJson.orderId, planId: plan.id },
    },
  })
  const underpaidRes = await handleWaffoWebhookRequest(
    new Request(`${origin}/api/webhooks/waffo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Waffo-Signature': signWaffoPayload(underpaidBody, privateKey),
      },
      body: underpaidBody,
    }),
    { environment: 'test', expectedStoreId: storeId, publicKey, store },
  )
  assert.equal(underpaidRes.status, 400)

  // 6. 4-state revenue isolation check
  const now = new Date().toISOString()
  for (const channel of ['sandbox', 'live_self_test', 'live_customer']) {
    await store.createOrder({
      id: `ord_${channel}`,
      provider: 'waffo',
      channel,
      environment: channel === 'sandbox' ? 'test' : 'prod',
      planId: plan.id,
      amountCents: plan.amountCents,
      currency: site.payments.currency ?? 'USD',
      status: 'paid',
      createdAt: now,
      paidAt: now,
    })
  }
  const allOrders = await store.listOrders()
  const realRevenue = filterCustomerRevenueOrders(allOrders)
  assert.equal(realRevenue.length, 1)
  assert.equal(realRevenue[0].channel, 'live_customer')

  console.log(
    JSON.stringify(
      {
        simulationPassed: true,
        provider: 'waffo',
        verifier: '@waffo/pancake-ts verifyWebhook (RSA-SHA256)',
        checks: [
          'checkout_session_created',
          'valid_signed_webhook_fulfilled',
          'replay_deduplicated_idempotent',
          'tampered_payload_rejected_401',
          'underpayment_rejected_400',
          'four_state_revenue_isolated',
        ],
        summaryByChannel: summarizeOrdersByChannel(allOrders),
        countedCustomerRevenueCents: realRevenue.reduce((sum, o) => sum + o.amountCents, 0),
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(`[payment:simulate] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
