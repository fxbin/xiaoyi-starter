/**
 * [INPUT]: 三类静态模板配置和本机临时站。
 * [OUTPUT]: 校验一次性计费和广告隔离。
 * [POS]: 只检查离线构建约束，商户及广告填充另验。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { syncOrPlanSite } from '../lib/sync.mjs'
import { writeFileSync, readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { validateAndNormalizeConfig } from '../lib/config-schema.mjs'
import { planOrCreateSite } from '../lib/generator.mjs'
import { normalizeAds } from '../../templates/ads/scripts/ads.mjs'

const sample = name => resolve(import.meta.dirname, '../../examples', name + '.json')
test('轻量站拒绝订阅和输入区广告', () => {
  const config = JSON.parse(readFileSync(sample('tool-paid-waffo')))
  config.payments.plans[0].billing = 'subscription'
  assert.throws(() => validateAndNormalizeConfig(config, 'tool'), /one_time/)
  assert.throws(() => normalizeAds({ provider: 'adsense' }, 'tool'))
})
test('未审批、占位参数、非 HTTPS 脚本不能发布广告', () => {
  for (const name of ['wiki-adsense', 'wiki-adsterra']) {
    const { ads } = JSON.parse(readFileSync(sample(name)))
    assert.throws(() => normalizeAds(ads, 'wiki', true))
    assert.throws(() => normalizeAds({ ...ads, approved: true }, 'wiki', true))
  }
  assert.throws(() => normalizeAds({ provider: 'adsterra', scriptUrl: 'javascript:bad' }, 'lite'))
})
test('工具买断、目录广告和免费工具分别生成独立依赖', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'xy-commercial-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['tool-paid-waffo', 'text-tool', 'directory', 'wiki-adsterra']) {
    const targetPath = join(dir, name)
    await planOrCreateSite({ targetPath, configPath: sample(name), sampleOnly: true,
      withAds: name === 'directory' ? 'adsense' : null })
    if (name==='wiki-adsterra') assert.equal(JSON.parse(readFileSync(join(targetPath,'site.config.json'))).theme.direction,'editorial')
    assert.equal(existsSync(join(targetPath, 'scripts/ads.mjs')), ['directory', 'wiki-adsterra'].includes(name))
    assert.equal(existsSync(join(targetPath, 'src/server/pass-worker.ts')), name === 'tool-paid-waffo')
    assert.equal(existsSync(join(targetPath, 'wrangler.example.jsonc')), name === 'tool-paid-waffo')
  }
})

test('买断和广告保留本地定制，旧站无基线只接管相同文件', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xy-kits-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const [name, path] of [['tool-paid-waffo', 'scripts/tool-pass.js'], ['wiki-adsense','scripts/publisher-ad.js']]) {
    const targetPath = join(dir, name)
    await planOrCreateSite({ targetPath, configPath: sample(name) })
    const file = join(targetPath, path)
    const original = readFileSync(file)
    writeFileSync(file, 'custom')
    const report = await syncOrPlanSite({ targetPath })
    assert.ok(report.localModified.some(row => row.path === path))
    const manifest = join(targetPath, 'starter.json')
    const data = JSON.parse(readFileSync(manifest))
    delete data.managedFiles[path]
    writeFileSync(manifest, JSON.stringify(data))
    assert.ok((await syncOrPlanSite({ targetPath, apply: true })).conflict.some(row => row.path === path))
    assert.equal(readFileSync(file, 'utf8'), 'custom')
    writeFileSync(file, original)
    await syncOrPlanSite({ targetPath, apply: true })
    assert.ok(JSON.parse(readFileSync(manifest)).managedFiles[path])
  }
})
