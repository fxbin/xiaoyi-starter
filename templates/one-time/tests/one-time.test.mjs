/**
 * [INPUT]: 临时签名密钥、隔离 SQLite 和真实 Worker 处理函数。
 * [OUTPUT]: 检查一次性领取、价格、退款、会话与通道隔离。
 * [POS]: 模拟官方通知，不请求商户、不运行远程迁移。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import test from 'node:test'
import { localContext } from '../scripts/local-pass.mjs'
import worker, { receive } from '../src/server/pass-worker.ts'
import { handlePass } from '../src/server/one-time.ts'

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})
const origin = 'http://127.0.0.1'
const pass = 'a'.repeat(64)
const request = (path, token = pass) => new Request(origin + '/api/pass/' + path,
  { method: 'POST', headers: { origin, 'x-tool-pass': token } })

function deliver(ctx, event, signed = true) {
  const raw = JSON.stringify(event)
  const at = Date.now()
  const signature = createSign('RSA-SHA256').update(at + '.' + raw).sign(privateKey, 'base64')
  const req = new Request(origin + '/api/webhooks/waffo', {
    method: 'POST', body: signed ? raw : raw + ' ', headers: { 'X-Waffo-Signature': 't=' + at + ',v1=' + signature },
  })
  return receive(req, ctx, publicKey)
}

async function order() {
  const ctx = localContext()
  const purchase = () => handlePass(request('checkout'), ctx)
  const [first, again] = await Promise.all([purchase(), purchase()])
  assert.equal(first.status, 200)
  assert.equal(again.status, 200)
  const saved = ctx.db.prepare('SELECT id, COUNT(*) AS n FROM payment_orders').bind().first()
  assert.equal(saved.n, 1)
  const price = (ctx.plan.amountCents / 100).toFixed(2)
  const paymentId = 'pay_' + randomUUID()
  const event = { eventId: randomUUID(), mode: 'test', storeId: ctx.store, timestamp: new Date().toISOString() }
  const paid = { ...event, eventType: 'order.completed', data: {
    paymentId, paymentStatus: 'succeeded', orderStatus: 'completed', currency: 'USD', chargedAmount: price,
    listPrice: { subtotal: price, total: price, taxAmount: '0.00' }, orderMerchantExternalId: saved.id,
    orderMetadata: { orderId: saved.id, planId: ctx.plan.id, productId: ctx.product },
  } }
  const refund = { ...event, eventId: randomUUID(), eventType: 'refund.succeeded', data: {
    paymentId, currency: 'USD', refundStatus: 'succeeded', refundedAmount: price, originalChargedAmount: price,
  } }
  return { ctx, paid, refund }
}

test('一次购买，重复领取。重放只写一条回执，退款后禁止再次领取', async () => {
  const { ctx, paid, refund } = await order()
  assert.equal((await handlePass(request('download'), ctx)).status, 402)
  assert.equal((await deliver(ctx, paid)).status, 200)
  assert.equal((await deliver(ctx, paid)).status, 200)
  assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM webhook_events').bind().first().n, 1)
  for (let i = 0; i < 2; i++) assert.equal((await handlePass(request('download'), ctx)).status, 200)
  assert.equal((await handlePass(request('download', 'b'.repeat(64)), ctx)).status, 402)
  assert.equal((await handlePass(request('download'), { ...ctx, channel: 'sandbox' })).status, 402)
  assert.equal((await deliver(ctx, refund)).status, 200)
  await deliver(ctx, paid)
  assert.equal((await handlePass(request('download'), ctx)).status, 402)
})

test('拒绝错价、错商品、错商店、无效签名及退款先到后的错误发放', async () => {
  const { ctx, paid, refund } = await order()
  assert.equal((await deliver(ctx, paid, false)).status, 401)
  assert.equal((await deliver(ctx, { ...paid, storeId: 'other' })).status, 403)
  for (const update of [{ currency: 'EUR' }, { chargedAmount: undefined }, { chargedAmount: '0.01' },
    { orderMetadata: { ...paid.data.orderMetadata, productId: 'other' } }, { paymentStatus: 'failed' }]) {
    assert.equal((await deliver(ctx, { ...paid, data: { ...paid.data, ...update } })).status, 409)
  }
  await deliver(ctx, refund)
  await deliver(ctx, paid)
  assert.equal((await handlePass(request('download'), ctx)).status, 402)
})

test('托管入口无商户配置时拒绝收银台和本地模拟', async () => {
  for (const action of ['test-pay', 'checkout', 'download']) {
    assert.equal((await worker.fetch(request(action), {})).status, 503)
  }
})

test('多次领取保留首次发放时间，订单不记录输入', async () => {
  const { ctx, paid } = await order()
  await deliver(ctx,paid)
  const metadata = async()=>JSON.parse((await ctx.db.prepare('SELECT metadata_json FROM payment_orders LIMIT 1').bind().first()).metadata_json)
  await handlePass(request('download'),ctx)
  const first = await metadata()
  assert.deepEqual(Object.keys(first),['firstIssuedAt'])
  await handlePass(request('download'),ctx)
  assert.deepEqual(await metadata(),first)
})
