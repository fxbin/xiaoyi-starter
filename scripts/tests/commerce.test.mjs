/**
 * [INPUT]: 四类轻量配置、SaaS 示例与可用的锁定缓存。
 * [OUTPUT]: 核对支付策略、预演、上游不可变文件和独立生成边界。
 * [POS]: 母工程只查装配。生成站自行跑账本和浏览器用例。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { validateAndNormalizeConfig } from '../lib/config-schema.mjs'
import { planOrCreateSite } from '../lib/generator.mjs'
import { DEFAULT_A7S_CACHE_DIR } from '../lib/constants.mjs'
import { siteInputs } from '../../templates/shared/scripts/ux-evidence.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const example = (name) => resolve(import.meta.dirname, '../../examples/' + name + '.json')
const tool = read(example('tool-commerce'))
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'xy-capability-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('能力默认关闭，拒绝冲突、非法开关和混入商户密钥', () => {
  const valid = (commerce) => validateAndNormalizeConfig({ ...tool, commerce }).siteConfig
  assert.equal(valid(undefined).commerce, undefined)
  assert.equal(valid({ enabled: false }).commerce, undefined)
  assert.deepEqual(valid({ enabled: true }).commerce.providers, ['waffo'])
  for (const patch of [
    { providers: [] },
    { providers: ['waffo', 'waffo'] },
    { primaryProvider: 'stripe' },
    { credits: true },
    { subscriptions: true },
    { entitlements: false },
    { enabled: 'true' },
    { oneTime: false },
    { identity: 'user' },
    { merchantKey: 'example' },
    { upgrades: 'false' },
  ]) {
    assert.throws(() => valid({ ...tool.commerce, ...patch }), /commerce/i)
  }
  assert.throws(() => validateAndNormalizeConfig(tool, 'tool', { withPayments: 'dodo' }), /legacy/)
  assert.throws(() => validateAndNormalizeConfig({ ...tool, payments: { provider: 'waffo' } }), /legacy/)
})

test('所有站型零写入预演。重型依赖只装进一个独立后端', async (t) => {
  const dir = temp(t)
  for (const name of ['directory', 'wiki', 'text-tool', 'app-invitation', 'saas-commerce']) {
    const config = read(example(name))
    config.commerce ??= tool.commerce
    const configPath = join(dir, name + '.json')
    writeFileSync(configPath, JSON.stringify(config))
    const targetPath = join(dir, name)
    const plan = await planOrCreateSite({ configPath, targetPath, plan: true, sampleOnly: true })
    const backend = config.template === 'saas' ? plan : plan.commerceServer
    assert.ok(backend.xiaoyiOverlayFiles.includes('app-migrations/0001_xy_commerce.sql'))
    assert.equal(existsSync(targetPath), false)
    assert.ok(!plan.files?.includes('src/server/pass-worker.ts'))
  }
})

test('锁定源可用时核对 Tool 组合输出、默认站隔离和上游迁移', async (t) => {
  const source = process.env.XIAOYI_A7S_SOURCE || DEFAULT_A7S_CACHE_DIR
  if (!existsSync(source)) return t.skip('No local A7s checkout')
  const dir = temp(t)
  const targetPath = join(dir, 'tool')
  const options = { configPath: example('tool-commerce'), targetPath, a7sSource: source }
  const result = await planOrCreateSite(options)
  const server = join(targetPath, 'commerce-server')
  assert.equal(result.commerceServer.backend, 'a7s-builder-commerce')
  assert.ok(!existsSync(join(targetPath, 'src/server/pass-worker.ts')))
  assert.equal(read(join(server, 'starter.json')).generator, 'a7s-builder')
  assert.deepEqual(read(join(server, 'xiaoyi.overlay.json')).commerce, tool.commerce)
  assert.deepEqual(read(join(targetPath, 'starter.json')).generatedFiles, siteInputs(targetPath))
  const immutable = Object.keys(siteInputs(server)).filter((key) =>
    /^commerce\/migrations\/\d+.*\.sql$/.test(key),
  )
  assert.equal(immutable.length, 15)
  for (const path of immutable) {
    assert.deepEqual(readFileSync(join(server, path)), readFileSync(join(source, 'modules/commerce', path)))
  }
  await assert.rejects(planOrCreateSite(options), /non-empty/)
})
