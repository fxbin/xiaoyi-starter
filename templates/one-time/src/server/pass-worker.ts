/**
 * [INPUT]: Waffo 官方 SDK、站点单品、Worker Secrets、D1 与静态资源。
 * [OUTPUT]: 数据库健康检查、单次购买接口和已验签的订单、过期、退款通知。
 * [POS]: 托管站唯一入口。模拟支付只存在于本机预览脚本。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import site from '../../site.config.json' with { type: 'json' }
import { createWaffoClient, createWaffoCheckoutSession, verifyWaffoWebhookEvent } from '../lib/payments/waffo.ts'
import { type Context, type Database, handlePass, reply, settle } from './one-time.ts'

interface Env {
  DB: Database
  ASSETS: { fetch(request: Request): Promise<Response> }
  PAYMENT_CHANNEL: 'sandbox' | 'live_self_test' | 'live_customer'
  PAYMENT_ORIGIN: string
  WAFFO_ENV: 'test' | 'prod'
  WAFFO_MERCHANT_ID: string
  WAFFO_STORE_ID: string
  WAFFO_PRIVATE_KEY: string
  WAFFO_PRODUCT_ID: string
  WAFFO_WEBHOOK_PUBLIC_KEY?: string
}

function cents(value?: string) {
  if (typeof value !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(value)) return Number.NaN
  return Math.round(Number(value) * 100)
}

export async function receive(request: Request, ctx: Context, publicKey?: string) {
  if (request.method !== 'POST') return reply({ error: 'POST required' }, 405)
  const raw = await request.text()
  let event: ReturnType<typeof verifyWaffoWebhookEvent>
  try {
    event = verifyWaffoWebhookEvent(raw, request.headers.get('X-Waffo-Signature'), {
      environment: ctx.environment, publicKey: publicKey?.replaceAll('\\n', '\n'),
    })
  } catch {
    return reply({ error: 'Invalid signature' }, 401)
  }
  if (!event.eventId || event.mode !== ctx.environment || event.storeId !== ctx.store) {
    return reply({ error: 'Wrong event, environment or store' }, 403)
  }
  const data = event.data
  if (event.eventType === 'checkout.expired') {
    const session = (data as { sessionId?: string })?.sessionId
    if (!session) return reply({ error: 'Missing checkout' }, 400)
    return settle(ctx, { kind: 'expired', session }, event.eventId)
  }
  if (event.eventType === 'refund.succeeded') {
    if (!data?.paymentId || data.currency !== 'USD' || data.refundStatus !== 'succeeded' ||
      !(cents(data.refundedAmount) > 0) || cents(data.refundedAmount) !== cents(data.originalChargedAmount)) {
      return reply({ error: 'Refund requires review' }, 409)
    }
    return settle(ctx, { kind: 'refund', payment: data.paymentId }, event.eventId)
  }
  if (event.eventType !== 'order.completed') return reply({ ignored: true })
  const meta = data?.orderMetadata
  if (!meta?.orderId || !meta.planId || !meta.productId) return reply({ ignored: true })
  const price = data.listPrice
  const amount = cents(price?.subtotal)
  if (data.orderStatus !== 'completed' || data.paymentStatus !== 'succeeded' || !data.paymentId ||
    data.orderMerchantExternalId !== meta.orderId || data.currency !== 'USD' || !(amount > 0) ||
    cents(price?.discountAmount ?? '0') !== 0 || cents(price?.total) !== amount + cents(price?.taxAmount ?? '0') ||
    cents(data.chargedAmount) !== cents(price?.total)) return reply({ error: 'Invalid payment' }, 409)
  return settle(ctx, { kind: 'paid', orderId: meta.orderId, payment: data.paymentId,
    productId: meta.productId, planId: meta.planId, cents: amount }, event.eventId)
}

function context(env: Env, origin: string): Context | null {
  const channel = env.PAYMENT_CHANNEL
  const plan = site.payments.plans[0]
  const sandbox = channel === 'sandbox'
  if (!site.features.payments || site.payments.provider !== 'waffo' || site.payments.plans.length !== 1 ||
    plan?.billing !== 'one_time' || site.payments.currency !== 'USD' || !Number.isSafeInteger(plan.amountCents) ||
    plan.amountCents <= 0 || !env.DB || !env.WAFFO_MERCHANT_ID || !env.WAFFO_PRIVATE_KEY || !env.WAFFO_STORE_ID ||
    !env.WAFFO_PRODUCT_ID || !['sandbox', 'live_self_test', 'live_customer'].includes(channel) ||
    env.WAFFO_ENV !== (sandbox ? 'test' : 'prod') || !origin.startsWith('https://') ||
    env.PAYMENT_ORIGIN !== origin || (sandbox ? site.environment !== 'preview' :
      site.environment !== 'production' || new URL(site.site.url).origin !== origin)) return null
  return {
    db: env.DB, environment: env.WAFFO_ENV, store: env.WAFFO_STORE_ID, product: env.WAFFO_PRODUCT_ID,
    plan: { ...plan, billing: 'one_time' }, channel,
    async create(id) {
      const client = createWaffoClient({ merchantId: env.WAFFO_MERCHANT_ID, privateKey: env.WAFFO_PRIVATE_KEY,
        environment: env.WAFFO_ENV })
      type Products = { onetimeProducts: { id: string; prices: { currency: string; priceInfo: { amount: string } }[] }[] }
      const result = await client.graphql.query<Products>({
        query: 'query ($storeId: String!) { onetimeProducts(storeId: $storeId, filter: {status: {eq: "active"}}) { id prices { currency priceInfo { amount } } } }',
        variables: { storeId: env.WAFFO_STORE_ID },
      })
      const sku = result.data?.onetimeProducts?.find(p => p.id === env.WAFFO_PRODUCT_ID)
      const price = sku?.prices.find(p => p.currency === 'USD')
      if (result.errors?.length || cents(price?.priceInfo.amount) !== plan.amountCents) throw new Error('Check product price')
      const session = await createWaffoCheckoutSession({ client, productId: env.WAFFO_PRODUCT_ID, orderId: id,
        planId: plan.id, currency: 'USD', successUrl: origin + '/#purchase', metadata: { productId: env.WAFFO_PRODUCT_ID } })
      const url = new URL(session.checkoutUrl)
      if (!session.sessionId || url.origin !== 'https://pancake.waffo.ai' || url.username || url.password ||
        (!sandbox && url.searchParams.has('test'))) throw new Error('Invalid checkout session')
      if (sandbox) url.searchParams.set('test', 'true')
      return { ...session, checkoutUrl: url.href }
    },
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    try {
      const ctx = context(env, url.origin)
      if (!ctx) return reply({ error: 'Checkout not configured' }, 503)
      if (url.pathname === '/api/pass/health' && request.method === 'GET') {
        await ctx.db.prepare('SELECT buyer_hash FROM payment_orders LIMIT 1').first()
        await ctx.db.prepare('SELECT payment_id FROM tool_refunds LIMIT 1').first()
        return reply({ available: true, channel: ctx.channel })
      }
      if (url.pathname === '/api/webhooks/waffo') return await receive(request, ctx, env.WAFFO_WEBHOOK_PUBLIC_KEY)
      return await handlePass(request, ctx)
    } catch {
      return reply({ error: 'Cannot confirm payment. Try the same order again.' }, 503)
    }
  },
}
