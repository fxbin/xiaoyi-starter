/**
 * [INPUT]: 使用临时 Git 检出模拟 A7s 生成器。
 * [OUTPUT]: 验证预演、源码版本、收录策略和 Commerce 叠加文件。
 * [POS]: 只校验桥接契约，真实 Worker 另行验收。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { planOrCreateSite } from '../lib/generator.mjs'
import { syncOrPlanSite } from '../lib/sync.mjs'

import { UPSTREAM_A7S } from '../lib/constants.mjs'
import { ensureA7sBuilderSource } from '../lib/a7s-saas.mjs'

const ROOT = resolve(import.meta.dirname, '..', '..')

function createMockA7sFixture(dir) {
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  const createScript = `
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const args = process.argv.slice(2)
const get = (k) => { const i = args.indexOf(k); return i !== -1 ? args[i + 1] : null }
const target = get('--target')
const isPlan = args.includes('--plan')
const name = get('--name') || 'mock-saas'
const modules = (get('--modules') || '').split(',').filter(Boolean)
if (isPlan) {
  console.log(JSON.stringify({ mode: 'plan', project: name, modules }))
  process.exit(0)
}
mkdirSync(join(target,'src/routes'),{recursive:true})
writeFileSync(join(target,'src/routes/index.tsx'),"import { BuildingPlaceholder } from '../studio/BuildingPlaceholder'\\nconst view={component: BuildingPlaceholder,}")
mkdirSync(join(target, 'tests', 'e2e-commerce'), { recursive: true })
writeFileSync(join(target, 'tests/e2e-commerce/vite.e2e.config.ts'), 'E2E_COMMERCE_MOCK: mockFlag, assets: worker.assets,')
mkdirSync(join(target, 'commerce', 'migrations'), { recursive: true })
mkdirSync(join(target, '.agents', 'skills', 'security-scan', 'scripts'), { recursive: true })
const migrations = [
  '0001_identity.sql', '0002_billing.sql', '0003_dodo_portal.sql', '0004_account_settings.sql',
  '0005_resources.sql', '0006_auth_and_audit.sql', '0007_integrity_and_verification.sql',
  '0008_consistency_and_hardening.sql', '0009_admin_platform.sql', '0010_admin_agent_control_plane.sql',
  '0011_redeem_and_invoices.sql', '0012_disputes_signup_bonus_and_view_as.sql', '0013_read_path_indexes.sql',
  '0014_account_scoped_balance_view.sql', '0015_payment_settlement.sql',
]
for (const m of migrations) writeFileSync(join(target, 'commerce', 'migrations', m), '-- mock\\n', 'utf8')
writeFileSync(join(target, 'starter.json'), JSON.stringify({ generator: 'a7s-builder', version: '1.8.0', name }, null, 2) + '\\n', 'utf8')
writeFileSync(join(target, 'site.config.json'), JSON.stringify({ officialDemo: false, theme: { preset: 'vercel', mode: 'system' }, seo: { siteName: 'Launch Studio', title: 'Launch Studio', description: '', siteUrl: '', ogImage: '', twitterCard: 'summary_large_image' }, supportEmail: '', legal: {} }, null, 2) + '\\n', 'utf8')
writeFileSync(join(target, 'package.json'), JSON.stringify({ name, scripts: { dev: 'node scripts/dev.mjs', typecheck: 'tsc --noEmit' }, dependencies: { react: '19.2.7' } }, null, 2) + '\\n', 'utf8')
writeFileSync(join(target, '.gitignore'), 'node_modules/\\n.dev.vars\\n.env*\\n*.secrets.json\\n', 'utf8')
writeFileSync(join(target, '.agents', 'skills', 'security-scan', 'scripts', 'scan.mjs'), 'export {}', 'utf8')
console.log(JSON.stringify({ mode: 'create', project: name, modules }))
`
  writeFileSync(join(dir, 'scripts', 'create.mjs'), createScript, 'utf8')
}

test('saas template bridges official A7s Builder with upgrade-safe XiaoYi overlay and blocks sync:site', async () => {
  const base = mkdtempSync(join(tmpdir(), 'xiaoyi-saas-test-'))
  const pinned = UPSTREAM_A7S.commit
  try {
    const mockA7s = join(base, 'mock-a7s')
    createMockA7sFixture(mockA7s)
    // 只在临时仓库创建固定样本，不使用开发者的身份或提交钩子。
    const git = (...args) => execFileSync('git', [
      '-c', 'user.name=Fixture', '-c', 'user.email=test@example.org', '-c', 'core.hooksPath=/dev/null',
      '-c', 'commit.gpgSign=false', '-C', mockA7s, ...args,
    ], { encoding: 'utf8' }).trim()
    git('init', '-q')
    git('add', 'scripts/create.mjs')
    git('commit', '-qm', 'fixture')
    assert.throws(() => ensureA7sBuilderSource({ explicitSource: mockA7s }), /Expected A7s commit/)
    UPSTREAM_A7S.commit = git('rev-parse', 'HEAD')

    const plannedTarget = join(base, 'saas-plan')
    const planRes = await planOrCreateSite({
      template: 'saas',
      configPath: join(ROOT, 'examples/saas-app.json'),
      targetPath: plannedTarget,
      plan: true,
      a7sSource: mockA7s,
    })
    assert.equal(planRes.mode, 'plan')
    assert.equal(planRes.backend, 'a7s-builder-commerce')
    assert.deepEqual(planRes.a7sModules, ['commerce'])
    assert.equal(existsSync(plannedTarget), false)

    mkdirSync(plannedTarget)
    const extra = await planOrCreateSite({
      template: 'saas', configPath: join(ROOT, 'examples/saas-app.json'),
      targetPath: plannedTarget, plan: true, a7sSource: mockA7s, a7sModules: 'marketing',
    })
    assert.deepEqual(extra.a7sPlan.modules, ['commerce', 'marketing'])
    assert.equal(extra.planScope, 'upstream-and-overlay')

    const saasTarget = join(base, 'saas-created')
    const createRes = await planOrCreateSite({
      template: 'saas',
      configPath: join(ROOT, 'examples/saas-app.json'),
      designSlug: 'designbookmark',
      targetPath: saasTarget,
      a7sSource: mockA7s,
    })
    assert.equal(createRes.backend, 'a7s-builder-commerce')
    assert.equal(createRes.a7sStarterGenerator, 'a7s-builder')

    // Upstream starter.json stays untouched
    const upstreamStarter = JSON.parse(readFileSync(join(saasTarget, 'starter.json'), 'utf8'))
    assert.equal(upstreamStarter.generator, 'a7s-builder')
    assert.equal(upstreamStarter.version, '1.8.0')

    // Overlay files & additive scripts present without removing upstream scripts/deps
    const pkg = JSON.parse(readFileSync(join(saasTarget, 'package.json'), 'utf8'))
    assert.equal(pkg.scripts.dev, 'node scripts/dev.mjs')
    assert.equal(pkg.dependencies.react, '19.2.7')
    assert.equal(pkg.scripts['xiaoyi:check'], 'node scripts/xiaoyi-geo-check.mjs')
    assert.equal(pkg.scripts['verify:live'], 'node scripts/xiaoyi-verify-live.mjs')
    assert.equal(pkg.scripts['seo:indexnow'], 'node scripts/xiaoyi-indexnow.mjs')
    for(const name of ['AGENTS.md','GEMINI.md','CLAUDE.md']) {
      assert.match(readFileSync(join(saasTarget,name),'utf8'),/docs\/ui-system.md/)
    }
    assert.ok(JSON.parse(readFileSync(join(saasTarget,'docs/ui-patterns.json'))).patterns.some(x=>x.id==='quote'))
    assert.equal(existsSync(join(saasTarget, 'DESIGN.md')), true)
    assert.equal(existsSync(join(saasTarget, 'src/styles/design-tokens.css')), true)
    assert.equal(existsSync(join(saasTarget, 'src/styles/motion.css')), true)
    assert.equal(existsSync(join(saasTarget, 'xiaoyi.overlay.json')), true)
    assert.match(readFileSync(join(saasTarget, '.gitignore'), 'utf8'), /^docs\/internal\/$/m)

    // Preview geo check passes cleanly
    execFileSync(process.execPath, [join(saasTarget, 'scripts/xiaoyi-geo-check.mjs')], { cwd: saasTarget })

    const configFile = join(saasTarget, 'site.config.json')
    const config = JSON.parse(readFileSync(configFile))
    assert.equal(config.testProtection, true)
    const mockConfig = 'tests/e2e-commerce/vite.e2e.config.ts'
    assert.ok(planRes.xiaoyiOverlayFiles.includes(mockConfig))
    assert.ok(createRes.overlayFiles.includes(mockConfig))
    assert.match(readFileSync(join(saasTarget, mockConfig), 'utf8'), /mockFlag === '1' .*runWorkerFirst: false.*: worker.assets/)
    writeFileSync(configFile, JSON.stringify({ ...config, testProtection: false }))
    assert.throws(() => execFileSync(process.execPath, [join(saasTarget, 'scripts/xiaoyi-geo-check.mjs')], {
      cwd: saasTarget, stdio: 'pipe',
    }), /testProtection/)

    // sync:site explicitly rejects A7s-backed SaaS targets
    await assert.rejects(
      () => syncOrPlanSite({ targetPath: saasTarget, apply: false }),
      /a7s-builder/i,
    )

    // Public production SaaS emits unique IndexNow key and passes dry-run checks
    const liveTarget = join(base, 'saas-live')
    const liveRes = await planOrCreateSite({
      template: 'saas',
      configPath: join(ROOT, 'examples/saas-app-live.json'),
      targetPath: liveTarget,
      a7sSource: mockA7s,
    })
    assert.equal(liveRes.indexNow.enabled, true)
    assert.equal(JSON.parse(readFileSync(join(liveTarget, 'site.config.json'))).testProtection, false)
    writeFileSync(join(mockA7s, 'changed'), 'keep')
    assert.throws(() => ensureA7sBuilderSource({ cacheDir: mockA7s, plan: true }), /local changes/)
    assert.equal(readFileSync(join(mockA7s, 'changed'), 'utf8'), 'keep')
    const homeFile = join(liveTarget, 'src/product-home.json')
    assert.match(readFileSync(join(liveTarget, 'src/routes/index.tsx'),'utf8'), /component: ProductHome/)
    assert.throws(() => execFileSync(process.execPath, [join(liveTarget,'scripts/xiaoyi-geo-check.mjs')], {cwd:liveTarget,stdio:'pipe'}), /pricing/)
    writeFileSync(homeFile, JSON.stringify({ ...JSON.parse(readFileSync(homeFile)), pricing: 'Free preview' }))
    execFileSync(process.execPath, [join(liveTarget, 'scripts/xiaoyi-geo-check.mjs')], { cwd: liveTarget })
    execFileSync(process.execPath, [join(liveTarget, 'scripts/xiaoyi-verify-live.mjs'), '--dry-run'], { cwd: liveTarget })
    execFileSync(process.execPath, [join(liveTarget, 'scripts/xiaoyi-indexnow.mjs'), '--dry-run'], { cwd: liveTarget })
  } finally {
    UPSTREAM_A7S.commit = pinned
    rmSync(base, { recursive: true, force: true })
  }
})
