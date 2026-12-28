// [INPUT]: A7s 站内测试环境。
// [OUTPUT]: 站内购买回归。
// [POS]: 只用本机 SQLite 与模拟渠道。
// [PROTOCOL]: Update this header on change, then check AGENTS.md
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fixture, request, seedIdentity } from '../commerce/tests/fixture.ts'
import { commerce } from '../src/commerce/worker.ts'
import type { Adapter, Adapters, PaymentEvent, CheckoutLink, Order } from '../src/commerce/billing.ts'
import type { Policy } from '../src/commerce/xy-checkout.ts'
import { xyPolicy } from '../src/commerce/xy-policy.ts'

const policy: Policy = {
  enabled: true,
  identity: 'anonymous',
  providers: ['waffo', 'dodo'],
  primaryProvider: 'waffo',
  oneTime: true,
  subscriptions: false,
  credits: false,
  entitlements: true,
  upgrades: true,
}
const file = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
function setup(selected: Policy = policy) {
  const { sqlite, env } = fixture()
  sqlite.exec(file('app-migrations/0001_xy_commerce.sql'))
  env.COMMERCE_CATALOG = file('commerce/catalog.example.json')
  const created: { order: Order; link: CheckoutLink }[] = []
  const adapter: Adapter = {
    async create(order, link) {
      created.push({ order, link })
      return { id: 'session_' + order.id, url: 'https://cashier.example.test/' + order.id }
    },
    async read() {
      throw new Error('missing fixture')
    },
    async portal() {
      throw new Error('unexpected portal')
    },
  }
  const channels: Adapters = { waffo: { ...adapter }, dodo: { ...adapter }, stripe: { ...adapter } }
  const api = (path: string, data?: object, cookie?: string, scope?: string) =>
    commerce(request(path, data, cookie, scope), env, () => channels, undefined, selected)
  const post = async (path: string, data: object = {}) => {
    const res = await api('project/' + path, data)
    const body = await res.json()
    assert.equal(res.status, 200, body.error)
    return body
  }
  const buy = (project: object, sku = 'basic') => ({
    ...project,
    sku,
    key: crypto.randomUUID(),
    amount: 1,
    selfTest: true,
    provider: 'stripe',
  })
  async function settle(i: number, refund = false) {
    const { order, link } = created[i]
    const amount = order.minor_amount
    const event: PaymentEvent = refund
      ? {
          type: 'refund',
          refund: 'refund_' + i,
          payment: 'payment_' + i,
          amount,
          currency: 'USD',
          full: true,
        }
      : {
          type: 'payment',
          order: link,
          payment: 'payment_' + i,
          customer: order.account_id,
          productSku: order.sku,
          product: order.product_ref,
          cycle: 'one',
          currency: 'USD',
          amount,
          list: amount,
          due: amount,
        }
    channels[order.provider]!.read = async () => ({ eventId: event.type + i, event })
    for (let n = 0; n < 2; n++) {
      const result = await api('webhooks/' + order.provider, {})
      assert.equal(result.status, 200, await result.text())
    }
  }
  return { sqlite, env, created, channels, api, post, buy, settle }
}

test('生成的策略接入真实 Worker 分支', async () => {
  const { api } = setup(xyPolicy)
  assert.ok(file('src/commerce/entry.ts').includes('undefined, waitUntil, xyPolicy)'))
  assert.equal((await api('project/create', {})).status, xyPolicy.identity === 'anonymous' ? 200 : 404)
})

test('跨项目恢复、伪造主体、越权直购与未结算交付全部拒绝', async () => {
  const { api, post, buy, sqlite } = setup()
  const a = await post('create')
  const b = await post('create')
  assert.equal((await api('project/restore', { ...a, recovery: b.recovery })).status, 403)
  assert.equal((await api('project/checkout', buy(a, 'upgrade.basic.pro'))).status, 409)
  assert.equal((await api('project/checkout', buy(a, 'monthly'))).status, 409)
  const { cookie, context } = await seedIdentity(sqlite, 'bypass')
  const billing = await api('billing', undefined, cookie, context.accountId + ':0')
  assert.deepEqual((await billing.json()).products, [])
  assert.equal((await api('checkout', buy(a), cookie, context.accountId + ':0')).status, 403)
  await post('checkout', buy(a))
  assert.deepEqual((await post('restore', a)).features, [])
  assert.equal(
    sqlite.prepare('SELECT recovery_hash FROM app_projects').get()?.recovery_hash === a.recovery,
    false,
  )
  sqlite.prepare('UPDATE app_projects SET revoked=1 WHERE account_id=?').run(a.project)
  assert.equal((await api('project/restore', a)).status, 403)
})

for (const refunded of [0, 1])
  test('并发购买、恢复、补差、重复回调和退款 ' + refunded, async () => {
    const { post, api, buy, settle, created, sqlite, env } = setup()
    const a = await post('create')
    const attempts = await Promise.all([api('project/checkout', buy(a)), api('project/checkout', buy(a))])
    assert.ok(attempts.some((r) => r.status === 200))
    assert.equal(created.length, 1)
    assert.equal(created[0].order.minor_amount, 500)
    assert.equal(created[0].order.provider, 'waffo')
    assert.equal((await post('checkout', buy(a))).order, created[0].order.id)
    await settle(0)
    assert.deepEqual((await post('restore', a)).features, ['basic'])
    assert.equal((await api('project/checkout', buy(a, 'pro'))).status, 409)
    const original = env.COMMERCE_CATALOG!
    env.COMMERCE_CATALOG = original.replace('"amount":700', '"amount":701')
    assert.equal((await api('project/checkout', buy(a, 'upgrade.basic.pro'))).status, 409)
    env.COMMERCE_CATALOG = original
    await post('checkout', buy(a, 'upgrade.basic.pro'))
    assert.equal(created[1].order.minor_amount, 700)
    assert.equal(
      sqlite.prepare('SELECT parent_id FROM app_order_audit WHERE id=?').get(created[1].order.id)?.parent_id,
      created[0].order.id,
    )
    await settle(1)
    assert.deepEqual((await post('restore', a)).features.sort(), ['basic', 'pro'])
    assert.equal(sqlite.prepare('SELECT count(*) n FROM starter_charges').get()?.n, 2)
    await settle(refunded, true)
    assert.deepEqual((await post('restore', a)).features, refunded === 0 ? [] : ['basic'])
    if (refunded === 1) {
      await post('checkout', buy(a, 'upgrade.basic.pro'))
      assert.equal(created.length, 3)
    }
  })

test('主渠道不可用时自动改走备用。已发出的请求不重开', async () => {
  const { post, api, buy, created, channels, sqlite } = setup()
  const a = await post('create')
  channels.waffo!.checkoutEnabled = false
  assert.equal((await post('checkout', buy(a))).provider, 'dodo')
  channels.waffo!.checkoutEnabled = true
  assert.equal((await post('checkout', buy(a))).provider, 'dodo')
  const b = await post('create')
  channels.waffo!.create = async () => {
    throw new Error('timeout')
  }
  assert.equal((await api('project/checkout', buy(b))).status, 503)
  assert.equal((await api('project/checkout', buy(b))).status, 409)
  const c = await post('create')
  assert.equal((await post('checkout', buy(c))).provider, 'dodo')
  assert.equal(created.length, 2)
  assert.equal(sqlite.prepare('SELECT count(*) n FROM starter_orders').get()?.n, 3)
})

test('正式模式的模拟订单仅按服务端标记隔离。自测退款保留审计', async () => {
  const { post, buy, settle, sqlite, env } = setup()
  sqlite.exec("UPDATE starter_environment SET mode='live'")
  env.COMMERCE_MODE = 'live'
  const a = await post('create')
  const b = await post('create')
  sqlite.prepare('INSERT INTO app_test_accounts(account_id) VALUES (?)').run(a.project)
  await post('checkout', buy(a))
  await post('checkout', buy(b))
  await settle(0)
  await settle(1)
  await settle(0, true)
  assert.equal(sqlite.prepare('SELECT count(*) n FROM app_order_audit').get()?.n, 2)
  assert.equal(sqlite.prepare('SELECT account_id FROM app_customer_orders').get()?.account_id, b.project)
  assert.equal(sqlite.prepare('SELECT count(*) n FROM app_customer_charges').get()?.n, 1)
})

test('账户使用原生会话、订阅与积分开关', async () => {
  const { api, sqlite, buy, created } = setup({
    ...policy,
    identity: 'account',
    credits: true,
    subscriptions: true,
  })
  const { cookie, context } = await seedIdentity(sqlite, 'user')
  const scope = context.accountId + ':0'
  assert.equal((await api('checkout', buy({}, 'units'), cookie, 'wrong')).status, 409)
  for (const sku of ['units', 'monthly']) {
    assert.equal((await api('checkout', buy({}, sku), cookie, scope)).status, 200)
  }
  assert.equal(created.length, 2)
})

test('原单退款后才收到补差回调，禁止发货并进入核对视图', async () => {
  const { post, buy, settle, sqlite, created } = setup()
  const a = await post('create')
  await post('checkout', buy(a))
  await settle(0)
  await post('checkout', buy(a, 'upgrade.basic.pro'))
  await settle(0, true)
  await settle(1)
  assert.deepEqual((await post('restore', a)).features, [])
  assert.equal(sqlite.prepare('SELECT id FROM app_checkout_review').get()?.id, created[1].order.id)
})

test('固定商品渠道不得静默改用备用。请求键不能换购商品', async () => {
  const { post, buy, api, env, channels, created } = setup()
  const a = await post('create')
  const catalog = JSON.parse(env.COMMERCE_CATALOG!)
  catalog.products[0].provider = 'waffo'
  env.COMMERCE_CATALOG = JSON.stringify(catalog)
  const req = buy(a)
  channels.waffo!.checkoutEnabled = false
  assert.equal((await api('project/checkout', req)).status, 409)
  channels.waffo!.checkoutEnabled = true
  await post('checkout', req)
  assert.equal((await api('project/checkout', { ...req, sku: 'pro' })).status, 409)
  assert.equal(created.length, 1)
})

test('服务端停用积分与订阅后拒绝直调，身份仍可查询', async () => {
  const { api, sqlite, buy, created } = setup({ ...policy, identity: 'account' })
  const { cookie, context } = await seedIdentity(sqlite, 'owner')
  const scope = context.accountId + ':0'
  for (const sku of ['units', 'monthly']) {
    assert.equal((await api('checkout', buy({}, sku), cookie, scope)).status, 409)
  }
  const billing = await api('billing', undefined, cookie, scope)
  assert.deepEqual(
    (await billing.json()).products.map((p: { sku: string }) => p.sku),
    ['basic', 'pro'],
  )
  assert.equal(created.length, 0)
})
