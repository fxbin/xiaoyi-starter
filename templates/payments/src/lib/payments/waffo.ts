/**
 * Waffo Pancake integration (default payment provider for XiaoYi Starter).
 * Aligned with official AI integration docs: https://docs.waffo.ai/zh/integrate/ai-integration
 * Uses @waffo/pancake-ts (MIT, zero runtime deps, RSA-SHA256 signing & webhook verification).
 */
import {
  verifyWebhook,
  WaffoPancake,
  type VerifyWebhookOptions,
  type WebhookEvent,
  type WebhookEventData,
} from '@waffo/pancake-ts'
import type { PaymentChannel, PaymentEnvironment } from './types.ts'

export interface WaffoCredentials {
  merchantId: string
  privateKey: string
  environment: PaymentEnvironment
}

export function normalizePrivateKeyPem(raw: string): string {
  const withNewlines = raw.trim().replace(/\\n/g, '\n')
  if (withNewlines.includes('BEGIN ')) {
    return withNewlines
  }
  try {
    const decoded = Buffer.from(withNewlines, 'base64').toString('utf8').trim()
    if (decoded.includes('BEGIN ')) {
      return decoded
    }
  } catch {
    // Fall back to SDK internal normalization.
  }
  return withNewlines
}

export function resolveWaffoEnvironment(
  rawEnv?: string | null,
  merchantId?: string | null,
): PaymentEnvironment {
  if (rawEnv === 'prod') return 'prod'
  if (rawEnv === 'test') return 'test'
  if (merchantId?.startsWith('MER_prod_')) return 'prod'
  return 'test'
}

export function assertMerchantMatchesEnvironment(
  merchantId: string,
  environment: PaymentEnvironment,
): void {
  if (environment === 'prod' && merchantId.startsWith('MER_test_')) {
    throw new Error('WAFFO_ENV is prod but WAFFO_MERCHANT_ID uses a MER_test_ key.')
  }
  if (environment === 'test' && merchantId.startsWith('MER_prod_')) {
    throw new Error('WAFFO_ENV is test but WAFFO_MERCHANT_ID uses a MER_prod_ key.')
  }
}

export function parseAmountToCents(amount: string | number | undefined | null): number | null {
  if (amount === undefined || amount === null) return null
  const trimmed = typeof amount === 'string' ? amount.trim() : String(amount)
  if (!trimmed) return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return Math.round(parsed * 100)
}

export function resolveWaffoChannel(input: {
  environment: PaymentEnvironment
  isSelfTest?: boolean
  isSimulation?: boolean
}): PaymentChannel {
  if (input.isSimulation) return 'simulation'
  if (input.environment === 'test') return 'sandbox'
  return input.isSelfTest ? 'live_self_test' : 'live_customer'
}

export function createWaffoClient(
  creds: Pick<WaffoCredentials, 'merchantId' | 'privateKey'>,
): WaffoPancake {
  return new WaffoPancake({
    merchantId: creds.merchantId,
    privateKey: normalizePrivateKeyPem(creds.privateKey),
  })
}

export async function createWaffoCheckoutSession(params: {
  client: WaffoPancake
  productId: string
  orderId: string
  planId: string
  currency: string
  successUrl: string
  metadata?: Record<string, string>
}): Promise<{ sessionId: string; checkoutUrl: string }> {
  const session = await params.client.checkout.anonymous.create({
    productId: params.productId,
    currency: params.currency,
    successUrl: params.successUrl,
    orderMerchantExternalId: params.orderId,
    metadata: {
      orderId: params.orderId,
      planId: params.planId,
      ...params.metadata,
    },
  })
  return {
    sessionId: session.sessionId,
    checkoutUrl: session.checkoutUrl,
  }
}

export function verifyWaffoWebhookEvent(
  rawBody: string,
  signature: string | null | undefined,
  options: VerifyWebhookOptions,
): WebhookEvent<WebhookEventData> {
  return verifyWebhook<WebhookEventData>(rawBody, signature, options)
}
