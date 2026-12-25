/**
 * Dodo Payments integration (opt-in alternative provider for XiaoYi Starter).
 * Aligned with official docs: https://docs.dodopayments.com/cn/developer-resources/build-with-ai-coding-agents
 * Implements zero-dependency Standard Webhooks HMAC-SHA256 verification via node:crypto.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { PaymentChannel } from './types.ts'

export type DodoEnvironment = 'test' | 'live'

export function resolveDodoEnvironment(rawEnv?: string | null): DodoEnvironment {
  return rawEnv === 'live' ? 'live' : 'test'
}

export function resolveDodoChannel(input: {
  environment: DodoEnvironment
  isSelfTest?: boolean
  isSimulation?: boolean
}): PaymentChannel {
  if (input.isSimulation) return 'simulation'
  if (input.environment === 'test') return 'sandbox'
  return input.isSelfTest ? 'live_self_test' : 'live_customer'
}

export async function createDodoCheckoutSession(params: {
  apiKey: string
  environment: DodoEnvironment
  productId: string
  returnUrl: string
  metadata?: Record<string, string>
  fetchImpl?: typeof fetch
}): Promise<{ sessionId: string; checkoutUrl: string }> {
  const baseUrl =
    params.environment === 'live'
      ? 'https://live.dodopayments.com'
      : 'https://test.dodopayments.com'
  const doFetch = params.fetchImpl ?? fetch
  const res = await doFetch(`${baseUrl}/checkouts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      product_cart: [{ product_id: params.productId, quantity: 1 }],
      return_url: params.returnUrl,
      metadata: params.metadata ?? {},
    }),
  })
  if (!res.ok) {
    throw new Error(`Dodo checkout creation failed: HTTP ${res.status}`)
  }
  const data = (await res.json()) as { session_id?: string; checkout_url?: string }
  if (!data.session_id || !data.checkout_url) {
    throw new Error('Dodo checkout response missing session_id or checkout_url.')
  }
  return {
    sessionId: data.session_id,
    checkoutUrl: data.checkout_url,
  }
}

export interface DodoWebhookVerifyInput {
  rawBody: string
  webhookId: string | null | undefined
  webhookTimestamp: string | null | undefined
  webhookSignature: string | null | undefined
  secret: string
  toleranceSeconds?: number
  nowSeconds?: number
}

export function verifyDodoStandardWebhook(input: DodoWebhookVerifyInput): Record<string, unknown> {
  const {
    rawBody,
    webhookId,
    webhookTimestamp,
    webhookSignature,
    secret,
    toleranceSeconds = 300,
    nowSeconds = Math.floor(Date.now() / 1000),
  } = input

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    throw new Error('Missing Standard Webhooks headers (webhook-id, webhook-timestamp, webhook-signature).')
  }
  const ts = Number.parseInt(webhookTimestamp, 10)
  if (!Number.isFinite(ts)) {
    throw new Error('Invalid webhook-timestamp header.')
  }
  if (toleranceSeconds > 0 && Math.abs(nowSeconds - ts) > toleranceSeconds) {
    throw new Error('Webhook timestamp outside allowed tolerance window.')
  }

  const secretRaw = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret
  const keyBytes = Buffer.from(secretRaw, 'base64')
  const signedPayload = `${webhookId}.${webhookTimestamp}.${rawBody}`
  const expected = createHmac('sha256', keyBytes).update(signedPayload, 'utf8').digest('base64')
  const expectedBuf = Buffer.from(expected, 'utf8')

  const signatures = webhookSignature
    .trim()
    .split(/\s+/)
    .map((part) => part.split(','))
    .filter(([version, value]) => version === 'v1' && Boolean(value))
    .map(([, value]) => value)

  const matched = signatures.some((sig) => {
    const candidateBuf = Buffer.from(sig, 'utf8')
    return candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf)
  })
  if (!matched) {
    throw new Error('Invalid Dodo Standard Webhook signature.')
  }

  return JSON.parse(rawBody) as Record<string, unknown>
}
