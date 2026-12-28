/**
 * [INPUT]: 生成站的 A7s 账户、内存数据库、模拟渠道和项目访问适配器。
 * [OUTPUT]: 核验现有会话、跨主体拒绝和结算前后实时权益。
 * [POS]: 用站内实际身份模块关联通用服务，禁止请求外部收银台。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
export async function verifyIdentity(graph, services) {
  const base = graph.backend === 'embedded' ? '../' : '../commerce-server/'
  const { fixture, request, seedIdentity } = await import(base + 'commerce/tests/fixture.ts')
  const { serverIdentity } = await import(base + 'src/commerce/xy-access.ts')
  const { commerce } = await import(base + 'src/commerce/worker.ts')
  const { sqlite, env } = fixture()
  const policy = graph.enabled.commerce
  const anonymous = policy?.identity === 'anonymous'
  if (policy) {
    sqlite.exec(readFileSync(new URL(base + 'app-migrations/0001_xy_commerce.sql', import.meta.url), 'utf8'))
    env.COMMERCE_CATALOG = readFileSync(
      new URL(base + 'commerce/catalog.example.json', import.meta.url),
      'utf8',
    )
  }
  let order, proof, event
  const adapter = {
    async create(row, link) {
      order = row
      proof = link
      return { id: 'mock_' + row.id, url: 'https://mock.example/' + row.id }
    },
    async read() {
      return { eventId: event.type + '-test', event }
    },
  }
  const api = (req) =>
    commerce(req, env, () => ({ waffo: adapter, dodo: adapter, stripe: adapter }), undefined, policy)
  const credentials = anonymous ? await (await api(request('project/create', {}))).json() : undefined
  const user = anonymous ? null : await seedIdentity(sqlite, 'access')
  const scope = user ? user.context.accountId + ':0' : undefined
  const req = (path, data) => request(path, data, user?.cookie, scope)
  const actual = await services.fromVerifiedSession(() => serverIdentity(req('access', {}), env, credentials))
  await assert.rejects(
    services.fromVerifiedSession(() => serverIdentity(request('access', {}), env, undefined)),
  )
  if (anonymous) {
    const other = await (await api(request('project/create', {}))).json()
    await assert.rejects(serverIdentity(req('access', {}), env, { ...credentials, project: other.project }))
  }
  await actual.records.put('proof', 1)
  assert.equal(await actual.records.get('proof'), 1)
  if (policy?.oneTime) {
    const checkout = await api(
      req(anonymous ? 'project/checkout' : 'checkout', {
        ...credentials,
        sku: 'basic',
        key: crypto.randomUUID(),
      }),
    )
    assert.equal(checkout.status, 200)
    assert.equal(await actual.allowed('basic'), false)
    const hook = () => api(request('webhooks/' + order.provider, {}))
    event = {
      type: 'payment',
      order: proof,
      payment: 'xy_access',
      customer: order.account_id,
      productSku: order.sku,
      product: order.product_ref,
      cycle: 'one',
      currency: 'USD',
      amount: 500,
      list: 500,
      due: 500,
    }
    assert.equal((await hook()).status, 200)
    assert.equal(await actual.allowed('basic'), true)
    event = {
      type: 'refund',
      refund: 'xy_return',
      payment: 'xy_access',
      amount: 500,
      currency: 'USD',
      full: true,
    }
    assert.equal((await hook()).status, 200)
    assert.equal(await actual.allowed('basic'), false)
  }
  sqlite.close()
}
