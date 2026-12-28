/**
 * [INPUT]: 预设、合法与冲突的能力组合、旧版模板及本机 A7s 缓存。
 * [OUTPUT]: 核对依赖图、零写入、生成清单、撤权、统计与 SEO 选题验收。
 * [POS]: 母工程只使用临时目录。真实浏览器检查由生成站执行。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { validateAndNormalizeConfig } from '../lib/config-schema.mjs'
import { planOrCreateSite } from '../lib/generator.mjs'
import { DEFAULT_A7S_CACHE_DIR } from '../lib/constants.mjs'
import { syncOrPlanSite } from '../lib/sync.mjs'
import { presets } from '../lib/capabilities.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const resolve = (capabilities, preset = 'tool') =>
  validateAndNormalizeConfig({ preset, capabilities }).siteConfig
function site(t, input) {
  const folder = mkdtempSync(join(tmpdir(), 'xy-cap-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const configPath = join(folder, 'input.json')
  const targetPath = join(folder, 'site')
  writeFileSync(configPath, JSON.stringify(input))
  return {
    targetPath,
    generate: (plan) => planOrCreateSite({ configPath, targetPath, plan }),
    run: (...args) =>
      execFileSync(process.execPath, args, { cwd: targetPath, encoding: 'utf8', stdio: 'pipe' }),
  }
}

test('五种预设和旧模板分别解析，主题预设彼此独立', () => {
  for (const preset of Object.keys(presets)) {
    const s = resolve({}, preset)
    assert.equal(s.template, preset)
    assert.ok(s.composition.enabled.seo)
    assert.ok(!s.composition.enabled.commerce)
  }
  const legacy = read(new URL('../../examples/text-tool.json', import.meta.url))
  assert.equal(validateAndNormalizeConfig(legacy).siteConfig.composition, undefined)
  assert.throws(() => validateAndNormalizeConfig({ ...legacy, preset: 'wiki' }))
  assert.throws(() => validateAndNormalizeConfig({ ...legacy, storage: { database: 'd1' } }))
  assert.throws(() => validateAndNormalizeConfig({ ...legacy, fileProcessing: ['xlsx'] }))
})
test('独立授权补齐匿名主体和数据库，不带支付或收银台', () => {
  const { composition: g } = resolve({ storage: { objects: 'r2' }, entitlements: true })
  assert.deepEqual(g.enabled.storage, { objects: 'r2', database: 'd1', enabled: true })
  assert.equal(g.access, 'anonymous')
  assert.equal(g.backend, null)
  assert.deepEqual(g.checks, ['storage', 'auth', 'entitlements', 'seo'])
})
test('组合顺序稳定，声明文件与统计不会引入账户', () => {
  const a = resolve({ files: { export: ['pdf'] }, analytics: true }).composition
  const b = resolve({ analytics: true, files: { export: ['pdf'] } }).composition
  assert.deepEqual(a, b)
  assert.equal(a.backend, null)
  assert.ok(!a.enabled.auth)
})
test('显式关闭不被依赖覆盖，未知字段、冲突与错误格式拒绝', () => {
  for (const options of [
    null,
    [],
    { typo: true },
    { storage: { bucket: 'r2' } },
    { auth: { mode: 'open' } },
    { files: { import: ['pdf'] } },
    { files: { export: ['csv', 'csv'] } },
    { files: { enabled: false, export: ['xlsx'] } },
    { files: {} },
    { seo: { enabled: 'true' } },
    { analytics: { revision: 'bad value' } },
    { auth: false, entitlements: true },
    { commerce: { entitlements: false } },
    { commerce: true, storage: false },
    { auth: true, storage: false },
    { auth: { mode: 'anonymous' }, commerce: { subscriptions: true } },
    { commerce: { identity: 'anonymous' }, auth: { mode: 'account' } },
    { commerce: { providers: ['stripe'], primaryProvider: 'waffo' } },
    { ads: { provider: 'adsense' }, commerce: true },
    { commerce: { secret: 'invalid' } },
    { analytics: { token: 'invalid' } },
    { commerce: true, entitlements: false },
  ])
    assert.throws(() => resolve(options), /capabilities|commerce/i)
  assert.throws(() => resolve({ storage: false }, 'app'), /requires/)
})
test('无支付 SaaS 可省去上游 Commerce，账户模式保留身份模块', () => {
  assert.deepEqual(resolve({ commerce: false }, 'saas').saas.a7sModules, [])
  assert.equal(resolve({ auth: { mode: 'account' } }).composition.backend, 'commerce-server')
  assert.equal(resolve({ commerce: { providers: ['stripe'] } }).commerce.primaryProvider, 'stripe')
  assert.equal(resolve({ seo: false }).noindex, true)
  assert.throws(() => validateAndNormalizeConfig({ preset: 'tool', a7s: { modules: ['media'] } }))
  assert.throws(() => validateAndNormalizeConfig({ preset: 'lite', features: { ads: 'false' } }))
})
test('无效声明在预演和生成阶段均不创建目标', async (t) => {
  const s = site(t, { preset: 'tool', capabilities: { storage: { engine: 'd1' } } })
  for (const plan of [true, false]) await assert.rejects(s.generate(plan), /unknown/)
  assert.ok(!existsSync(s.targetPath))
})
test('按需生成文件模块，单纯 CSV 不带 PDF 或工作簿实现', async (t) => {
  const s = site(t, { preset: 'wiki', capabilities: { files: { import: ['csv'] }, analytics: true } })
  const plan = await s.generate(true)
  assert.ok(!existsSync(s.targetPath))
  const result = await s.generate(false)
  assert.equal(plan.files.length, result.writtenCount)
  for (const name of plan.files) assert.ok(existsSync(join(s.targetPath, name)), name)
  assert.deepEqual(plan.composition, read(join(s.targetPath, 'capabilities.json')))
  const text = readFileSync(join(s.targetPath, 'public/xy-files.LICENSE.txt'), 'utf8')
  assert.match(text, /papaparse/)
  assert.doesNotMatch(text, /pdf-lib|fflate/)
  assert.ok(!existsSync(join(s.targetPath, 'integrations/services.mjs')))
})
test('独立服务实际执行匿名撤权、隔离、R2 合约与统计拒收', async (t) => {
  const s = site(t, {
    preset: 'lite',
    capabilities: { entitlements: true, storage: { objects: 'r2' }, analytics: true },
  })
  await s.generate(false)
  const result = JSON.parse(s.run('scripts/capabilities.mjs'))
  assert.deepEqual(result.verified, ['storage', 'auth', 'entitlements', 'seo', 'analytics'])
  assert.ok(!existsSync(join(s.targetPath, 'commerce-server')))
  assert.ok(!existsSync(join(s.targetPath, 'public/xy-files.mjs')))
  writeFileSync(join(s.targetPath, 'capabilities.json'), '{}')
  assert.throws(() => s.run('scripts/capabilities.mjs'))
})
test('SEO 选题卡核对交付文件、同意图重复路由与覆盖风险', async (t) => {
  const s = site(t, { preset: 'wiki' })
  await s.generate(false)
  const task = (op, id) => s.run('scripts/seo-task.mjs', op, id)
  task('new', 'example')
  assert.throws(() => task('new', 'example'))
  assert.throws(() => task('check', 'example'))
  const path = join(s.targetPath, 'docs/internal/seo/example.json')
  const card = Object.fromEntries(Object.keys(read(path)).map((key) => [key, 'Example']))
  Object.assign(card, { decision: 'edit', route: '/guide', artifact: 'missing.txt' })
  writeFileSync(path, JSON.stringify(card))
  assert.throws(() => task('check', 'example'))
  card.artifact = 'README.md'
  writeFileSync(path, JSON.stringify(card))
  task('check', 'example')
  writeFileSync(
    join(s.targetPath, 'docs/internal/seo/other.json'),
    JSON.stringify({ ...card, route: '/other' }),
  )
  assert.throws(() => task('check', 'example'))
})
test('目标 JSON 展开为七项能力，保留前端与独立账本边界', async (t) => {
  const input = read(new URL('../../examples/composed-tool.json', import.meta.url))
  const s = site(t, input)
  const result = await s.generate(true)
  assert.equal(result.composition.enabled.commerce.identity, 'anonymous')
  assert.deepEqual(result.composition.checks, [
    'storage',
    'auth',
    'entitlements',
    'commerce',
    'files',
    'seo',
    'analytics',
  ])
  assert.ok(result.commerceServer.xiaoyiOverlayFiles.includes('src/commerce/xy-access.ts'))
  assert.ok(
    result.composition.commands.some((c) => c.dir === 'commerce-server' && c.task === 'test:xy-commerce'),
  )
  assert.ok(!existsSync(s.targetPath))
})
test('SaaS 无账本模式不生成支付路由或迁移', async (t) => {
  if (!existsSync(process.env.XIAOYI_A7S_SOURCE || DEFAULT_A7S_CACHE_DIR)) return t.skip('No A7s cache')
  const s = site(t, { preset: 'saas', capabilities: { commerce: false } })
  const result = await s.generate(false)
  assert.deepEqual(result.a7sModules, [])
  assert.equal(existsSync(join(s.targetPath, 'commerce/migrations')), false)
  assert.equal(existsSync(join(s.targetPath, 'src/commerce/entry.ts')), false)
  const changes=await syncOrPlanSite({targetPath:s.targetPath,overlay:true})
  assert.equal(changes.summary.conflict,0)
  assert.ok(changes.manualReview.includes('capabilities.json'))
  assert.ok(!changes.manualReview.includes('tests/e2e-commerce/vite.e2e.config.ts'))
  s.run('scripts/xiaoyi-geo-check.mjs')
  s.run('scripts/capabilities.mjs')
})
