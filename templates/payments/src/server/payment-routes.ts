/**
 * Framework-agnostic Fetch / Cloudflare Workers payment route handlers.
 * Supports Waffo Pancake (default) and Dodo Payments (alternative).
 * Always reads raw webhook body BEFORE JSON parsing so cryptographic verification succeeds.
 */
import { randomUUID } from 'node:crypto'
import { resolveDodoChannel, verifyDodoStandardWebhook, type DodoEnvironment } from '../lib/payments/dodo.ts'
import {
  parseAmountToCents,
  resolveChannelForProvider,
  type PaymentEnvironment,
  type PaymentOrderRecord,
  type PaymentPlanConfig,
  type PaymentProvider,
  type PaymentStore,
  type WebhookEventRecord,
} from '../lib/payments/types.ts'

const WAFFO_ORDER_COMPLETED = 'order.completed'

export interface CheckoutHandlerDeps {
  appEnv: 'preview' | 'production'
  provider: PaymentProvider
  providerEnv: PaymentEnvironment | DodoEnvironment
  allowedOrigins: ReadonlySet<string>
  defaultOrigin: string
  currency: string
  plans: ReadonlyArray<PaymentPlanConfig>
  productIds: Record<string, string>
  store: PaymentStore
  metadata?: Record<string, string>
  isSimulation?: boolean
  createSession: (params: {
    orderId: string
    plan: PaymentPlanConfig
    productId: string
    currency: string
    successUrl: string
    metadata?: Record<string, string>
  }) => Promise<{ sessionId: string; checkoutUrl: string }>
}

function pickSafeOrigin(request: Request, allowedOrigins: ReadonlySet<string>, fallback: string): string {
  try {
    const reqOrigin = new URL(request.url).origin
    if (allowedOrigins.has(reqOrigin)) return reqOrigin
  } catch {
    // Ignore malformed request URL and fall back.
  }
  return fallback
}

export async function handleCheckoutRequest(
  request: Request,
  deps: CheckoutHandlerDeps,
): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  let body: { planId?: unknown; isSelfTest?: unknown }
  try {
    body = (await request.json()) as { planId?: unknown; isSelfTest?: unknown }
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const planId = typeof body.planId === 'string' ? body.planId.trim() : ''
  const plan = deps.plans.find((p) => p.id === planId)
  if (!plan) {
    return Response.json({ error: 'Unknown payment plan' }, { status: 400 })
  }

  const productId = deps.productIds[plan.id]
  if (!productId) {
    return Response.json({ error: `Missing product mapping for plan "${plan.id}"` }, { status: 503 })
  }

  const normalizedEnv: PaymentEnvironment =
    deps.providerEnv === 'live' || deps.providerEnv === 'prod' ? 'prod' : 'test'
  if (deps.appEnv === 'production' && normalizedEnv !== 'prod') {
    return Response.json({ error: 'Paid upgrades are unavailable in this environment' }, { status: 503 })
  }

  const origin = pickSafeOrigin(request, deps.allowedOrigins, deps.defaultOrigin)
  const orderId = randomUUID()
  const currency = (plan.currency ?? deps.currency ?? 'USD').toUpperCase()
  const successUrl = `${origin}/?order=${encodeURIComponent(orderId)}`
  const isSelfTest = Boolean(body.isSelfTest)
  const channel =
    deps.provider === 'waffo'
      ? resolveChannelForProvider({
          environment: normalizedEnv,
          isSelfTest,
          isSimulation: deps.isSimulation,
        })
      : resolveDodoChannel({
          environment: normalizedEnv === 'prod' ? 'live' : 'test',
          isSelfTest,
          isSimulation: deps.isSimulation,
        })

  const session = await deps.createSession({
    orderId,
    plan,
    productId,
    currency,
    successUrl,
    ...(deps.metadata ? { metadata: deps.metadata } : {}),
  })

  await deps.store.createOrder({
    id: orderId,
    provider: deps.provider,
    channel,
    environment: normalizedEnv,
    planId: plan.id,
    amountCents: plan.amountCents,
    currency,
    status: 'pending',
    sessionId: session.sessionId,
    ...(deps.metadata ? { metadata: deps.metadata } : {}),
    createdAt: new Date().toISOString(),
  })

  return Response.json({
    ok: true,
    provider: deps.provider,
    channel,
    orderId,
    sessionId: session.sessionId,
    checkoutUrl: session.checkoutUrl,
  })
}

export interface WaffoWebhookDeps {
  environment: PaymentEnvironment
  expectedStoreId: string
  publicKey?: string
  toleranceMs?: number
  store: PaymentStore
  onOrderPaid?: (order: PaymentOrderRecord, event: WebhookEventRecord) => Promise<void>
}

export async function handleWaffoWebhookRequest(
  request: Request,
  deps: WaffoWebhookDeps,
): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  const rawBody = await request.text()
  const signature = request.headers.get('X-Waffo-Signature') ?? request.headers.get('x-waffo-signature')
  if (!signature) {
    return Response.json({ error: 'Missing X-Waffo-Signature header' }, { status: 401 })
  }

  const waffoModulePath = '../lib/payments/waffo.ts'
  const waffoMod = (await import(/* @vite-ignore */ waffoModulePath)) as {
    verifyWaffoWebhookEvent: (
      raw: string,
      sig: string,
      opts: { environment: PaymentEnvironment; publicKey?: string; toleranceMs?: number },
    ) => {
      mode: string
      storeId: string
      eventType: string
      eventId: string
      data?: {
        orderMerchantExternalId?: string
        currency?: string
        amount?: string | number
        chargedAmount?: string | number
        subtotal?: string | number
        orderMetadata?: Record<string, string>
      }
    }
  }
  let event: ReturnType<typeof waffoMod.verifyWaffoWebhookEvent>
  try {
    event = waffoMod.verifyWaffoWebhookEvent(rawBody, signature, {
      environment: deps.environment,
      ...(deps.publicKey ? { publicKey: deps.publicKey } : {}),
      ...(deps.toleranceMs !== undefined ? { toleranceMs: deps.toleranceMs } : {}),
    })
  } catch {
    return Response.json({ error: 'Invalid Waffo webhook signature' }, { status: 401 })
  }

  if (event.mode !== deps.environment) {
    return Response.json({ error: 'Webhook environment mismatch' }, { status: 403 })
  }
  if (event.storeId !== deps.expectedStoreId) {
    return Response.json({ error: 'Webhook store mismatch' }, { status: 403 })
  }

  const receivedAt = new Date().toISOString()
  if (event.eventType === WAFFO_ORDER_COMPLETED) {
    const data = event.data
    const metadata =
      data?.orderMetadata && typeof data.orderMetadata === 'object' ? data.orderMetadata : undefined
    const orderId =
      (typeof data?.orderMerchantExternalId === 'string' && data.orderMerchantExternalId.trim()) ||
      (typeof metadata?.orderId === 'string' ? metadata.orderId.trim() : undefined)

    const order = orderId ? await deps.store.getOrderById(orderId) : null
    if (order && order.provider === 'waffo') {
      const eventCurrency = String(data?.currency ?? '').toUpperCase()
      if (eventCurrency && order.currency.toUpperCase() !== eventCurrency) {
        return Response.json({ error: 'Webhook currency mismatch' }, { status: 400 })
      }
      const paidCents = parseAmountToCents(data?.chargedAmount ?? data?.amount)
      if (paidCents !== null && paidCents < order.amountCents) {
        return Response.json({ error: 'Webhook amount mismatch' }, { status: 400 })
      }
      if (data?.subtotal !== undefined) {
        const subtotalCents = parseAmountToCents(data.subtotal)
        if (subtotalCents !== null && subtotalCents < order.amountCents) {
          return Response.json({ error: 'Webhook subtotal mismatch' }, { status: 400 })
        }
      }
      if (metadata?.planId && metadata.planId !== order.planId) {
        return Response.json({ error: 'Webhook plan mismatch' }, { status: 400 })
      }

      const eventRecord: WebhookEventRecord = {
        provider: 'waffo',
        storeId: event.storeId,
        environment: deps.environment,
        eventType: event.eventType,
        eventId: event.eventId,
        orderId: order.id,
        payloadJson: rawBody,
        receivedAt,
      }
      const result = await deps.store.recordWebhookEvent(eventRecord, true)
      if (!result.duplicate && deps.onOrderPaid) {
        await deps.onOrderPaid({ ...order, status: 'paid', paidAt: receivedAt }, eventRecord)
      }
      return Response.json({ received: true, orderId: order.id, duplicate: result.duplicate })
    }
  }

  const result = await deps.store.recordWebhookEvent(
    {
      provider: 'waffo',
      storeId: event.storeId,
      environment: deps.environment,
      eventType: event.eventType,
      eventId: event.eventId,
      orderId: undefined,
      payloadJson: rawBody,
      receivedAt,
    },
    false,
  )
  return Response.json({ received: true, unmatched: true, duplicate: result.duplicate })
}

export interface DodoWebhookDeps {
  environment: DodoEnvironment
  storeId: string
  webhookSecret: string
  toleranceSeconds?: number
  nowSeconds?: number
  store: PaymentStore
  onOrderPaid?: (order: PaymentOrderRecord, event: WebhookEventRecord) => Promise<void>
}

export async function handleDodoWebhookRequest(
  request: Request,
  deps: DodoWebhookDeps,
): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  const rawBody = await request.text()
  const webhookId = request.headers.get('webhook-id')
  let event: Record<string, unknown>
  try {
    event = verifyDodoStandardWebhook({
      rawBody,
      webhookId,
      webhookTimestamp: request.headers.get('webhook-timestamp'),
      webhookSignature: request.headers.get('webhook-signature'),
      secret: deps.webhookSecret,
      toleranceSeconds: deps.toleranceSeconds,
      nowSeconds: deps.nowSeconds,
    })
  } catch {
    return Response.json({ error: 'Invalid Dodo webhook signature' }, { status: 401 })
  }

  const normalizedEnv: PaymentEnvironment = deps.environment === 'live' ? 'prod' : 'test'
  const eventType = String(event.type ?? 'unknown')
  const data = (event.data && typeof event.data === 'object' ? event.data : {}) as Record<string, unknown>
  const metadata = (data.metadata && typeof data.metadata === 'object' ? data.metadata : {}) as Record<
    string,
    unknown
  >
  const orderId = typeof metadata.orderId === 'string' ? metadata.orderId.trim() : undefined
  const order = orderId ? await deps.store.getOrderById(orderId) : null

  if (order && order.provider === 'dodo' && eventType === 'payment.succeeded') {
    const eventCurrency = String(data.currency ?? '').toUpperCase()
    if (eventCurrency && order.currency.toUpperCase() !== eventCurrency) {
      return Response.json({ error: 'Webhook currency mismatch' }, { status: 400 })
    }
    const paidCents = typeof data.total_amount === 'number' ? data.total_amount : parseAmountToCents(data.total_amount as string | undefined)
    if (paidCents !== null && paidCents < order.amountCents) {
      return Response.json({ error: 'Webhook amount mismatch' }, { status: 400 })
    }
    const receivedAt = new Date().toISOString()
    const eventRecord: WebhookEventRecord = {
      provider: 'dodo',
      storeId: deps.storeId,
      environment: normalizedEnv,
      eventType,
      eventId: webhookId ?? randomUUID(),
      orderId: order.id,
      payloadJson: rawBody,
      receivedAt,
    }
    const result = await deps.store.recordWebhookEvent(eventRecord, true)
    if (!result.duplicate && deps.onOrderPaid) {
      await deps.onOrderPaid({ ...order, status: 'paid', paidAt: receivedAt }, eventRecord)
    }
    return Response.json({ received: true, orderId: order.id, duplicate: result.duplicate })
  }

  const result = await deps.store.recordWebhookEvent(
    {
      provider: 'dodo',
      storeId: deps.storeId,
      environment: normalizedEnv,
      eventType,
      eventId: webhookId ?? randomUUID(),
      orderId: undefined,
      payloadJson: rawBody,
      receivedAt: new Date().toISOString(),
    },
    false,
  )
  return Response.json({ received: true, unmatched: true, duplicate: result.duplicate })
}
