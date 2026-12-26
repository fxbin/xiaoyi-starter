/**
 * [INPUT]: Waffo SDK、服务端商户参数与订单号。
 * [OUTPUT]: 提供一次性匿名收银台和原始通知验签。
 * [POS]: 以本地订单号为幂等键，禁止客户端更改商品。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {
  verifyWebhook,
  WaffoPancake,
  type VerifyWebhookOptions,
  type WebhookEvent,
  type WebhookEventData,
} from '@waffo/pancake-ts'
import {
  parseAmountToCents,
  resolveChannelForProvider,
  type PaymentChannel,
  type PaymentEnvironment,
} from './types.ts'

export { parseAmountToCents }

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

export function resolveWaffoChannel(input: {
  environment: PaymentEnvironment
  isSelfTest?: boolean
  isSimulation?: boolean
}): PaymentChannel {
  return resolveChannelForProvider(input)
}

export function createWaffoClient(
  creds: WaffoCredentials,
): WaffoPancake {
  assertMerchantMatchesEnvironment(creds.merchantId, creds.environment)
  return new WaffoPancake({
    environment: creds.environment,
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
      ...params.metadata,
      orderId: params.orderId,
      planId: params.planId,
    },
    allowPromotionCodes: false,
    expiresInSeconds: 1800,
  }, { idempotencyKey: params.orderId })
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
