/**
 * [INPUT]: 同源领取码、固定商品、D1 和经过 SDK 验签的支付事件。
 * [OUTPUT]: 创建一次性结账、查询状态、记录首次发放时间、发放私有打印版式并回收退款权益。
 * [POS]: Worker 和本地模拟共用订单规则，客户端输入永不参与计价。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash, randomUUID } from 'node:crypto'
import type { PaymentChannel, PaymentEnvironment, PaymentPlanConfig } from '../lib/payments/types.ts'

interface Statement {
  bind(...args: (string | number)[]): Statement
  first<T>(): Promise<T | null>
  run(): Promise<unknown>
}
export interface Database {
  prepare(sql: string): Statement
  batch(queries: Statement[]): Promise<unknown>
}
interface Order {
  id: string
  status: 'pending' | 'paid' | 'refunded' | 'failed'
  payment_id?: string
  checkout_url?: string
  created_at: string
  amount_cents: number
  product_id: string
  plan_id: string
}
export interface Context {
  db: Database
  environment: PaymentEnvironment
  channel: PaymentChannel
  store: string
  product: string
  plan: PaymentPlanConfig
  create: (id: string) => Promise<{ sessionId: string; checkoutUrl: string }>
}
export type Notice =
  | { kind: 'paid'; orderId: string; productId: string; planId: string; cents: number; payment: string }
  | { kind: 'expired'; session: string }
  | { kind: 'refund'; payment: string }

export function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } })
}

export async function settle(ctx: Context, notice: Notice, eventId: string) {
  const { db, store, environment } = ctx
  const sql = (s: string, ...params: (string | number)[]) => db.prepare(s).bind(...params)
  const now = new Date().toISOString()
  const queries: Statement[] = []
  const key = [store, environment, notice.kind, eventId].join(':')
  const orderId = notice.kind === 'paid' ? notice.orderId : ''
  if (notice.kind === 'paid') {
    const order = await sql("SELECT * FROM payment_orders WHERE id=? AND store_id=? AND environment=? AND provider='waffo'",
      orderId, store, environment).first<Order>()
    if (!order || order.amount_cents !== notice.cents || order.product_id !== notice.productId ||
        order.plan_id !== notice.planId || (order.payment_id && order.payment_id !== notice.payment)) {
      return reply({ error: 'Order mismatch' }, 409)
    }
    // 全额退款先到也不允许后到的完成通知重新授权。
    queries.push(sql(`UPDATE payment_orders SET payment_id=?, paid_at=?,
      status=CASE WHEN EXISTS(SELECT 1 FROM tool_refunds WHERE store_id=? AND environment=? AND payment_id=?)
        THEN 'refunded' ELSE 'paid' END
      WHERE id=? AND status='pending'`, notice.payment, now, store, environment, notice.payment, orderId))
  } else if (notice.kind === 'refund') {
    queries.push(sql('INSERT OR IGNORE INTO tool_refunds(store_id,environment,payment_id) VALUES (?,?,?)',
      store, environment, notice.payment))
    queries.push(sql("UPDATE payment_orders SET status='refunded' WHERE store_id=? AND environment=? AND payment_id=?",
      store, environment, notice.payment))
  } else {
    queries.push(sql("UPDATE payment_orders SET status='failed' WHERE store_id=? AND environment=? AND session_id=? AND status='pending'",
      store, environment, notice.session))
  }
  // 所有状态变化均可重复执行。D1 批次同时记录回执，不保存原始买家资料。
  queries.push(sql(`INSERT OR IGNORE INTO webhook_events
    (id,provider,store_id,environment,event_type,event_id,order_id,payload_json,received_at)
    VALUES (?,'waffo',?,?,?,?,?,'{}',?)`, key, store, environment, notice.kind, eventId, orderId, now))
  await db.batch(queries)
  return reply({ received: true })
}

export async function handlePass(request: Request, ctx: Context) {
  if (request.method !== 'POST') return reply({ error: 'POST required' }, 405)
  const url = new URL(request.url)
  if (request.headers.get('origin') !== url.origin) return reply({ error: 'Origin mismatch' }, 403)
  const token = request.headers.get('x-tool-pass') ?? ''
  if (!/^[a-f0-9]{64}$/.test(token)) return reply({ error: 'Missing pass' }, 401)
  const buyer = createHash('sha256').update(token).digest('hex')
  const { plan, environment, channel, db, product, store } = ctx
  const find = () => db.prepare(`SELECT * FROM payment_orders WHERE provider='waffo' AND channel=?
    AND store_id=? AND plan_id=? AND buyer_hash=? AND environment=?
    ORDER BY (status='paid') DESC, (status='pending') DESC, rowid DESC LIMIT 1`)
    .bind(channel, store, plan.id, buyer, environment).first<Order>()
  let order = await find()
  if (url.pathname === '/api/pass/status') {
    return reply({ status: order?.status ?? 'none', channel })
  }
  if (url.pathname === '/api/pass/download') {
    if (order?.status !== 'paid') return reply({ error: 'Payment required' }, 402)
    // 只记录首次发放版式的时间，不能证明买家已成功存盘。
    const issued = await db.prepare(`UPDATE payment_orders SET metadata_json =
      json_insert(COALESCE(metadata_json,'{}'),'$.firstIssuedAt',?)
      WHERE id=? AND buyer_hash=? AND status='paid' RETURNING id`)
      .bind(new Date().toISOString(), order.id, buyer).first()
    return issued ? reply({ template: printable }) : reply({ error: 'Payment required' }, 402)
  }
  if (url.pathname !== '/api/pass/checkout') return reply({ error: 'Unknown action' }, 404)
  if (order?.status === 'paid') return reply({ status: 'paid', channel })
  if (order?.status !== 'pending') {
    await db.prepare(`INSERT OR IGNORE INTO payment_orders
      (id,provider,environment,channel,plan_id,amount_cents,currency,status,created_at,buyer_hash,product_id,store_id)
      VALUES (?,'waffo',?,?,?,?, 'USD','pending',?,?,?,?)`)
      .bind(randomUUID(), environment, channel, plan.id, plan.amountCents, new Date().toISOString(), buyer, product, store).run()
    order = await find()
  }
  if (order?.status !== 'pending' || order.product_id !== product || order.amount_cents !== plan.amountCents) {
    return reply({ error: 'Check existing order' }, 409)
  }
  if (order.checkout_url) return reply({ status: 'pending', channel, url: order.checkout_url })
  if (Date.now() - Date.parse(order.created_at) > 60 * 60 * 1000) return reply({ error: 'Manual review required' }, 409)
  const session = await ctx.create(order.id)
  await db.prepare("UPDATE payment_orders SET session_id=?, checkout_url=? WHERE id=? AND status='pending' AND session_id IS NULL")
    .bind(session.sessionId, session.checkoutUrl, order.id).run()
  const saved = await find()
  return reply({ status: saved?.status, channel, url: saved?.status === 'pending' ? saved.checkout_url : undefined })
}

// 仅在授权后返回版式。清单内容由浏览器以文本填入。
const printable = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Checklist</title>
<style>body{font:17px system-ui,sans-serif;max-width:44rem;margin:6vh auto;padding:0 5%;color:#193731}
h1{font:normal 42px Georgia,serif;border-bottom:3px solid;padding-bottom:16px}
ul{padding:0}li{list-style:none;padding:12px 0;overflow-wrap:anywhere;border-bottom:1px solid #cbd5d0;break-inside:avoid}
li:before{content:"□";font-size:21px;margin-right:14px}small{letter-spacing:.14em}@media print{body{margin:0}}</style>
<small>TO DO &nbsp; / &nbsp; ____ &nbsp; ____ &nbsp; ______</small><h1>Checklist</h1><ul id="items"></ul></html>`
