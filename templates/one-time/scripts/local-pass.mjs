/**
 * [INPUT]: 本机回环预览、示例商品与两份 SQLite 迁移。
 * [OUTPUT]: 用内存库模拟下单、完成及全额退款。
 * [POS]: 仅供 payment:preview 和离线测试使用，不进入 Worker。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { handlePass, reply, settle } from '../src/server/one-time.ts'

export function localContext() {
  const sqlite = new DatabaseSync(':memory:')
  for (const file of ['0001_payments.sql', '0002_tool_delivery.sql']) sqlite.exec(readFileSync('migrations/' + file, 'utf8'))
  const db = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql)
      return { bind: (...args) => ({ first: () => stmt.get(...args), run: () => stmt.run(...args) }) }
    },
    async batch(queries) {
      sqlite.exec('BEGIN')
      try {
        const results = queries.map(query => query.run())
        sqlite.exec('COMMIT')
        return results
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
    },
  }
  return {
    environment: 'test', channel: 'simulation', store: 'local', product: 'demo',
    plan: JSON.parse(readFileSync('site.config.json')).payments.plans[0], db,
    create: async id => ({ sessionId: id, checkoutUrl: '/local-demo' }),
  }
}

export function createLocalHandler(port) {
  const ctx = localContext()
  const origin = 'http://127.0.0.1:' + port
  return async function localHandler(req, res) {
    const token = req.headers['x-tool-pass']
    let response
    if (req.method !== 'POST' || req.headers.host !== '127.0.0.1:' + port ||
      req.headers.origin !== origin || !/^[a-f0-9]{64}$/.test(token ?? '')) {
      response = reply({ error: 'Local test only' }, 403)
    } else if (['/api/pass/test-pay', '/api/pass/test-refund'].includes(req.url)) {
      const buyer = createHash('sha256').update(token).digest('hex')
      const order = ctx.db.prepare('SELECT * FROM payment_orders WHERE buyer_hash=? ORDER BY rowid DESC LIMIT 1').bind(buyer).first()
      if (!order) response = reply({ error: 'Missing local order' }, 404)
      else {
        const payment = 'local-' + order.id
        const notice = req.url.endsWith('test-pay')
          ? { kind: 'paid', orderId: order.id, payment, planId: ctx.plan.id, productId: ctx.product, cents: ctx.plan.amountCents }
          : { kind: 'refund', payment }
        response = await settle(ctx, notice, notice.kind + '-' + order.id)
      }
    } else {
      response = await handlePass(new Request(origin + req.url, {
        method: 'POST', headers: { origin, 'x-tool-pass': token },
      }), ctx)
    }
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  }
}
