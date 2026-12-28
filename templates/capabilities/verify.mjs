/**
 * [INPUT]: 当前站点的能力清单、服务端适配器与本机浏览器。
 * [OUTPUT]: 核验选配文件、授权隔离、文件往返和统计拒收，按需执行全套检查。
 * [POS]: 只执行固定的本机任务。不读取部署私钥，不调用真实渠道。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
const read = (path) => readFileSync(path, 'utf8')
const graph = JSON.parse(read('capabilities.json'))
const c = graph.enabled
const saas = graph.preset === 'saas'
const baseline = JSON.parse(read(saas ? 'xiaoyi.overlay.json' : 'starter.json'))
assert.deepEqual(graph, baseline.composition)
if (c.files) {
  const module = 'public/xy-files.mjs'
  assert.equal(
    createHash('sha256').update(read(module)).digest('hex'),
    baseline.generatedFiles[module],
    'file bundle mismatch',
  )
}
const seen = new Set()
for (const node of graph.nodes) {
  assert.ok(c[node.id] && node.requires.every((id) => seen.has(id)), node.id)
  seen.add(node.id)
}
assert.deepEqual([...seen], Object.keys(c))
for (const path of graph.artifacts) assert.ok(existsSync(path), path)
const db = new DatabaseSync(':memory:')
const sql = {
  prepare(statement) {
    const stmt = db.prepare(statement)
    return {
      bind: (...args) => ({ first: () => stmt.get(...args), run: () => stmt.run(...args) }),
      first: () => stmt.get(),
    }
  },
}
if (c.storage) {
  const { services } = await import('../integrations/services.mjs')
  const { policy, access } = await import('../integrations/policy.mjs')
  assert.deepEqual(policy, c)
  assert.equal(access, graph.access)
  if (c.storage.database) db.exec(read('integrations/capabilities.sql'))
  const store = new Map()
  const bucket = {
    put: (k, v) => store.set(k, v),
    get: (k) => (store.has(k) ? new Blob([store.get(k)]) : null),
    delete: (k) => store.delete(k),
  }
  const api = services({ CAP_DB: sql, CAP_OBJECTS: bucket })
  if (graph.a7sCommerce) await (await import('./verify-identity.mjs')).verifyIdentity(graph, api)
  let paid = false
  async function identity(owner) {
    if (access === 'anonymous') {
      const item = await api.issue()
      return { ...item, scope: await api.resume(item.secret) }
    }
    const resolve = async () => ({ owner, paid: async () => ({ features: paid ? ['download'] : [] }) })
    return { owner, scope: c.auth ? await api.fromVerifiedSession(resolve) : api.forOwner(owner) }
  }
  const a = await identity('a')
  const b = await identity('b')
  if (c.storage.database) {
    await a.scope.records.put('record', { count: 3 })
    assert.equal((await a.scope.records.get('record')).count, 3)
    assert.equal(await b.scope.records.get('record'), null)
    await a.scope.records.remove('record')
    assert.equal(await a.scope.records.get('record'), null)
  }
  if (c.storage.objects) {
    await a.scope.objects.put('file', new Uint8Array([7]))
    assert.equal((await a.scope.objects.get('file'))[0], 7)
    assert.equal(await b.scope.objects.get('file'), null)
    await assert.rejects(a.scope.objects.get('../file'))
    await a.scope.objects.remove('file')
    assert.equal(await a.scope.objects.get('file'), null)
  }
  if (c.entitlements) {
    assert.equal(await a.scope.allowed('download'), false)
    if (c.commerce) {
      assert.equal(api.grant, undefined)
      paid = true
      assert.equal(await a.scope.allowed('download'), true)
      paid = false
    } else {
      await api.grant(a.owner, 'download', Math.ceil(Date.now() / 1000) + 120)
      assert.equal(await a.scope.allowed('download'), true)
      assert.equal(await b.scope.allowed('download'), false)
      await api.withdraw(a.owner, 'download')
    }
    assert.equal(await a.scope.allowed('download'), false)
  }
  if (access === 'anonymous') {
    await api.revoke(a.secret)
    await assert.rejects(api.resume(a.secret))
    await assert.rejects(api.resume('invalid'))
  }
}
if (c.analytics) {
  const { default: worker } = await import('./outcome-worker.mjs')
  db.exec(read('scripts/metrics.sql'))
  const origin = 'https://metrics.example'
  const send = (body) =>
    worker.fetch(
      new Request(origin + '/api/outcomes', {
        method: 'POST',
        body,
        headers: { origin, 'content-length': String(body.length) },
      }),
      { SITE_ORIGIN: origin, CHANNEL: 'production', REVISION: c.analytics.revision, METRICS: sql },
    )
  assert.equal((await send('page_view')).status, 204)
  assert.equal((await send('private=secret')).status, 400)
  assert.equal(db.prepare('SELECT sum(total) AS n FROM outcomes').get().n, 1)
}
db.close()
if (c.files) await (await import('./check-files.mjs')).checkFiles(graph)
if (c.seo) assert.ok(existsSync('scripts/seo-task.mjs'))
if (graph.a7sCommerce) {
  const dir = saas ? '' : 'commerce-server/'
  assert.ok(existsSync(dir + 'src/commerce/xy-access.ts'))
  const entry = read(dir + 'src/commerce/entry.ts')
  if (c.commerce) {
    assert.ok(entry.includes('waitUntil, xyPolicy'))
    assert.deepEqual(JSON.parse(read(dir + 'xiaoyi.overlay.json')).commerce, c.commerce)
  } else assert.ok(entry.includes("path === '/api/commerce/checkout'"))
}
const tasks = new Set([
  'verify:local',
  'typecheck',
  'lint',
  'build',
  'xiaoyi:check',
  'security:scan',
  'ads:check',
  'analytics:check',
  'test:commerce',
  'test:xy-commerce',
  'test:e2e:commerce:mock',
])
if (process.argv.includes('--full'))
  for (const { dir, task } of graph.commands) {
    assert.ok(['.', 'commerce-server'].includes(dir) && tasks.has(task))
    execFileSync('pnpm', ['run', task], { cwd: dir, stdio: 'inherit' })
  }
console.log(
  JSON.stringify({ preset: graph.preset, verified: graph.checks, full: process.argv.includes('--full') }),
)
