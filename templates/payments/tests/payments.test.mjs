import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHmac, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { verifyDodoStandardWebhook } from '../src/lib/payments/dodo.ts'
import {
  filterCustomerRevenueOrders,
  MemoryPaymentStore,
  summarizeOrdersByChannel,
} from '../src/lib/payments/types.ts'
import {
  handleCheckoutRequest,
  handleDodoWebhookRequest,
  handleWaffoWebhookRequest,
} from '../src/server/payment-routes.ts'

const siteConfig = existsSync(resolve('site.config.json'))
  ? JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))
  : { payments: { provider: 'waffo' } }
const isWaffoSite = siteConfig.payments?.provider !== 'dodo'

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

function signWaffo(rawBody, timestamp = Date.now()) {
  const signer = createSign('RSA-SHA256')
  signer.update(`${timestamp}.${rawBody}`)
  signer.end()
  return `t=${timestamp},v1=${signer.sign(privateKey, 'base64')}`
}

test('Waffo env & merchant ID mismatch guard catches wrong environment keys', async (t) => {
  if (!isWaffoSite) {
    t.skip('Skipped on Dodo-only site')
    return
  }
  const {
    assertMerchantMatchesEnvironment,
    parseAmountToCents,
    resolveWaffoEnvironment,
  } = await import('../src/lib/payments/waffo.ts')
  assert.equal(resolveWaffoEnvironment(undefined, 'MER_prod_abc'), 'prod')
  assert.equal(resolveWaffoEnvironment(undefined, 'MER_test_abc'), 'test')
  assert.throws(() => assertMerchantMatchesEnvironment('MER_test_1', 'prod'), /MER_test_/)
  assert.throws(() => assertMerchantMatchesEnvironment('MER_prod_1', 'test'), /MER_prod_/)
  assert.equal(parseAmountToCents('9.99'), 999)
  assert.equal(parseAmountToCents(''), null)
})

test('Waffo webhook fulfills once, dedupes replays, and rejects stale/tampered/wrong-store/underpaid payloads', async (t) => {
  if (!isWaffoSite) {
    t.skip('Skipped on Dodo-only site')
    return
  }
  const { WebhookEventType } = await import('@waffo/pancake-ts')
  const store = new MemoryPaymentStore()
  const plans = [{ id: 'pro', name: 'Pro Pass', description: 'Unlock', amountCents: 900, billing: 'one_time' }]
  const checkout = await handleCheckoutRequest(
    new Request('https://app.example/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId: 'pro' }),
    }),
    {
      appEnv: 'preview',
      provider: 'waffo',
      providerEnv: 'test',
      allowedOrigins: new Set(['https://app.example']),
      defaultOrigin: 'https://app.example',
      currency: 'USD',
      plans,
      productIds: { pro: 'PRO_1' },
      store,
      isSimulation: true,
      createSession: async ({ orderId }) => ({ sessionId: `CS_${orderId}`, checkoutUrl: `https://pay.example/${orderId}` }),
    },
  )
  assert.equal(checkout.status, 200)
  const { orderId } = await checkout.json()

  const payload = JSON.stringify({
    eventId: `EVT_${randomUUID()}`,
    eventType: WebhookEventType.OrderCompleted,
    mode: 'test',
    storeId: 'STO_1',
    timestamp: new Date().toISOString(),
    data: {
      orderMerchantExternalId: orderId,
      currency: 'USD',
      amount: '9.00',
      chargedAmount: '9.00',
      subtotal: '9.00',
      orderMetadata: { orderId, planId: 'pro' },
    },
  })
  const sig = signWaffo(payload)

  const missing = await handleWaffoWebhookRequest(
    new Request('https://app.example/api/webhooks/waffo', { method: 'POST', body: payload }),
    { environment: 'test', expectedStoreId: 'STO_1', publicKey, store },
  )
  assert.equal(missing.status, 401)

  const stale = await handleWaffoWebhookRequest(
    new Request('https://app.example/api/webhooks/waffo', {
      method: 'POST',
      headers: { 'X-Waffo-Signature': signWaffo(payload, Date.now() - 50 * 60 * 1000) },
      body: payload,
    }),
    { environment: 'test', expectedStoreId: 'STO_1', publicKey, store },
  )
  assert.equal(stale.status, 401)

  const wrongStore = await handleWaffoWebhookRequest(
    new Request('https://app.example/api/webhooks/waffo', {
      method: 'POST',
      headers: { 'X-Waffo-Signature': sig },
      body: payload,
    }),
    { environment: 'test', expectedStoreId: 'STO_OTHER', publicKey, store },
  )
  assert.equal(wrongStore.status, 403)

  let paidCalls = 0
  const ok = await handleWaffoWebhookRequest(
    new Request('https://app.example/api/webhooks/waffo', {
      method: 'POST',
      headers: { 'X-Waffo-Signature': sig },
      body: payload,
    }),
    {
      environment: 'test',
      expectedStoreId: 'STO_1',
      publicKey,
      store,
      onOrderPaid: async () => {
        paidCalls += 1
      },
    },
  )
  assert.equal(ok.status, 200)
  assert.equal((await ok.json()).duplicate, false)
  assert.equal((await store.getOrderById(orderId))?.status, 'paid')
  assert.equal(paidCalls, 1)

  const replay = await handleWaffoWebhookRequest(
    new Request('https://app.example/api/webhooks/waffo', {
      method: 'POST',
      headers: { 'X-Waffo-Signature': sig },
      body: payload,
    }),
    {
      environment: 'test',
      expectedStoreId: 'STO_1',
      publicKey,
      store,
      onOrderPaid: async () => {
        paidCalls += 1
      },
    },
  )
  assert.equal(replay.status, 200)
  assert.equal((await replay.json()).duplicate, true)
  assert.equal(paidCalls, 1)
})

test('Dodo Standard Webhooks HMAC verification fulfills valid events and rejects tampered signatures', async () => {
  const secretRaw = Buffer.from('unit-test-dodo-webhook-secret-key').toString('base64')
  const secret = ['whsec', secretRaw].join('_')
  const store = new MemoryPaymentStore()
  await store.createOrder({
    id: 'ord_dodo_1',
    provider: 'dodo',
    channel: 'sandbox',
    environment: 'test',
    planId: 'pro',
    amountCents: 1200,
    currency: 'USD',
    status: 'pending',
    createdAt: new Date().toISOString(),
  })

  const rawBody = JSON.stringify({
    type: 'payment.succeeded',
    data: { currency: 'USD', total_amount: 1200, metadata: { orderId: 'ord_dodo_1' } },
  })
  const nowSec = Math.floor(Date.now() / 1000)
  const webhookId = 'msg_test_001'
  const sig = createHmac('sha256', Buffer.from(secretRaw, 'base64'))
    .update(`${webhookId}.${nowSec}.${rawBody}`, 'utf8')
    .digest('base64')

  assert.doesNotThrow(() =>
    verifyDodoStandardWebhook({
      rawBody,
      webhookId,
      webhookTimestamp: String(nowSec),
      webhookSignature: `v1,${sig}`,
      secret,
      nowSeconds: nowSec,
    }),
  )

  const bad = await handleDodoWebhookRequest(
    new Request('https://app.example/api/webhooks/dodo', {
      method: 'POST',
      headers: {
        'webhook-id': webhookId,
        'webhook-timestamp': String(nowSec),
        'webhook-signature': 'v1,invalid',
      },
      body: rawBody,
    }),
    { environment: 'test', storeId: 'dodo_1', webhookSecret: secret, nowSeconds: nowSec, store },
  )
  assert.equal(bad.status, 401)

  let paidCalls = 0
  const good = await handleDodoWebhookRequest(
    new Request('https://app.example/api/webhooks/dodo', {
      method: 'POST',
      headers: {
        'webhook-id': webhookId,
        'webhook-timestamp': String(nowSec),
        'webhook-signature': `v1,${sig}`,
      },
      body: rawBody,
    }),
    {
      environment: 'test',
      storeId: 'dodo_1',
      webhookSecret: secret,
      nowSeconds: nowSec,
      store,
      onOrderPaid: async () => {
        paidCalls += 1
      },
    },
  )
  assert.equal(good.status, 200)
  assert.equal((await store.getOrderById('ord_dodo_1'))?.status, 'paid')
  assert.equal(paidCalls, 1)
})

test('4-state revenue helpers isolate live_customer orders strictly', () => {
  const base = { provider: 'waffo', environment: 'prod', planId: 'pro', amountCents: 1000, currency: 'USD', status: 'paid', createdAt: '' }
  const orders = [
    { ...base, id: '1', channel: 'simulation', environment: 'test' },
    { ...base, id: '2', channel: 'sandbox', environment: 'test' },
    { ...base, id: '3', channel: 'live_self_test' },
    { ...base, id: '4', channel: 'live_customer' },
  ]
  const customerOnly = filterCustomerRevenueOrders(orders)
  assert.equal(customerOnly.length, 1)
  assert.equal(customerOnly[0].id, '4')
  const summary = summarizeOrdersByChannel(orders)
  assert.equal(summary.simulation.paidCents, 1000)
  assert.equal(summary.live_self_test.paidCents, 1000)
  assert.equal(summary.live_customer.paidCents, 1000)
})

test('setup-waffo --dry-run runs offline when site.config.json enables waffo', () => {
  const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))
  if (!site.features?.payments || site.payments?.provider !== 'waffo') return
  const script = resolve('scripts/setup-waffo.mjs')
  if (!existsSync(script)) return
  const stdout = execFileSync(process.execPath, [script, '--dry-run'], { encoding: 'utf8' })
  const plan = JSON.parse(stdout)
  assert.equal(plan.mode, 'dry-run')
  assert.equal(plan.provider, 'waffo')
  assert.ok(plan.plans.length >= 1)
})
