/**
 * [INPUT]: 使用临时输出与静态站配置。
 * [OUTPUT]: 验证精选标记、数据隔离、授权声明、行业隔离、静态模板、同步、资源和预演约定。
 * [POS]: 母工程回归测试，SaaS 用例另见 saas.test.mjs。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { execFileSync, spawnSync } from 'node:child_process'
import { planOrCreateSite } from '../lib/generator.mjs'
import { syncOrPlanSite } from '../lib/sync.mjs'

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function readPngSize(filePath) {
  const buf = readFileSync(filePath)
  assert.ok(buf.length >= 24 && buf.subarray(0, 8).equals(PNG_MAGIC), `${filePath} must be valid PNG`)
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR')
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length }
}

const ROOT = resolve(import.meta.dirname, '..', '..')
const CREATE_CLI = join(ROOT, 'scripts', 'create-site.mjs')

function makeTempDir() {
  return mkdtempSync(join(tmpdir(), 'xiaoyi-starter-test-'))
}

test('--plan performs zero writes and leaves target directory non-existent', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'planned-site')
    const result = await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      targetPath: target,
      plan: true,
      sampleOnly: true,
    })
    assert.equal(result.mode, 'plan')
    assert.ok(result.wouldWriteCount > 20)
    assert.equal(existsSync(target), false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('CLI --plan outputs clean JSON and writes nothing', () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'cli-planned-tool')
    const stdout = execFileSync(
      process.execPath,
      [CREATE_CLI, '--template', 'tool', '--config', join(ROOT, 'examples/text-tool.json'), '--target', target, '--plan'],
      { encoding: 'utf8' },
    )
    const parsed = JSON.parse(stdout)
    assert.equal(parsed.mode, 'plan')
    assert.equal(parsed.template, 'tool')
    assert.equal(existsSync(target), false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('refuses non-empty target directory and preserves existing file byte-for-byte', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'occupied')
    mkdirSync(target, { recursive: true })
    const sentinel = join(target, 'keep-me.txt')
    writeFileSync(sentinel, 'ORIGINAL_CONTENT_DO_NOT_TOUCH', 'utf8')

    await assert.rejects(
      () =>
        planOrCreateSite({
          template: 'tool',
          configPath: join(ROOT, 'examples/text-tool.json'),
          targetPath: target,
        }),
      /non-empty target directory/i,
    )
    assert.equal(readFileSync(sentinel, 'utf8'), 'ORIGINAL_CONTENT_DO_NOT_TOUCH')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('refuses generating inside the starter repository itself', async () => {
  await assert.rejects(
    () =>
      planOrCreateSite({
        template: 'lite',
        configPath: join(ROOT, 'examples/directory.json'),
        targetPath: join(ROOT, 'nested-forbidden-site'),
        plan: true,
      }),
    /inside the starter repository/i,
  )
})

test('rejects invalid config and forbidden SaaS feature flags clearly', async () => {
  const base = makeTempDir()
  try {
    const badConfig = join(base, 'bad.json')
    writeFileSync(
      badConfig,
      JSON.stringify({
        template: 'tool',
        brand: { name: 'BadSite', tagline: 'Test' },
        site: { url: 'not-a-url' },
        seo: { defaultDescription: 'Desc' },
        features: { payments: true },
      }),
      'utf8',
    )
    await assert.rejects(
      () =>
        planOrCreateSite({
          template: 'tool',
          configPath: badConfig,
          targetPath: join(base, 'out'),
          plan: true,
        }),
      /Invalid site configuration/i,
    )
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('lite sample fallback creates 6 honest entries with duplicate-name slug isolation', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'sample-lite')
    await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      targetPath: target,
      sampleOnly: true,
    })
    const items = JSON.parse(readFileSync(join(target, 'src/data/items.json'), 'utf8'))
    assert.equal(items.isSampleDataset, true)
    assert.equal(items.items.length, 6)
    const checklistItems = items.items.filter((item) => item.name === 'checklist')
    assert.equal(checklistItems.length, 2)
    assert.notEqual(checklistItems[0].id, checklistItems[1].id)
    assert.notEqual(checklistItems[0].slug, checklistItems[1].slug)
    for (const item of items.items) {
      assert.equal(item.tested, false)
      assert.equal(item.source, null)
    }
    assert.equal(existsSync(join(target, '.git')), false)
    assert.equal(readFileSync(join(target, 'site.config.json'), 'utf8').includes('/Users/'), false)
    assert.equal(readFileSync(join(target, 'starter.json'), 'utf8').includes('88de6702858e4d7497622851ee4fbb059d715b75'), true)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('rebranded lite and tool sites carry zero old brand or domain residue and keep no .git', async () => {
  const base = makeTempDir()
  try {
    const dirTarget = join(base, 'benchcraft')
    const toolTarget = join(base, 'rowpulse')
    await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory-rebrand.json'),
      targetPath: dirTarget,
      sampleOnly: true,
    })
    await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/text-tool-rebrand.json'),
      targetPath: toolTarget,
    })

    for (const rel of ['site.config.json', 'README.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'docs/ui-system.md', 'docs/ui-patterns.json', 'public/favicon.svg', 'public/og-card.svg', 'package.json']) {
      const dirContent = readFileSync(join(dirTarget, rel), 'utf8')
      assert.doesNotMatch(dirContent, /Field Index|fieldindex\.example|ListTidy|listtidy\.example|Launch Studio/i, `Lite rebrand ${rel} leaked old brand`)
      assert.doesNotMatch(dirContent, /\/Users\//, `Lite rebrand ${rel} leaked local path`)

      const toolContent = readFileSync(join(toolTarget, rel), 'utf8')
      assert.doesNotMatch(toolContent, /ListTidy|listtidy\.example|Field Index|fieldindex\.example|Launch Studio/i, `Tool rebrand ${rel} leaked old brand`)
      assert.doesNotMatch(toolContent, /\/Users\//, `Tool rebrand ${rel} leaked local path`)
    }
    assert.equal(existsSync(join(dirTarget, '.git')), false)
    assert.equal(existsSync(join(toolTarget, '.git')), false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('目录站默认只读内置示例，仅显式导入 JSON，不写入来源路径', async (t) => {
  const base = makeTempDir()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const configPath = join(ROOT, 'examples/directory.json')
  const dataPath = join(base, 'private-input.json')
  const items = ['one', 'two'].map((id) => ({
    id, name: 'pdf', repository: 'demo/documents', path: id, title: id,
    category: 'Files', summary: 'Document guide', check: 'Review the license',
  }))
  writeFileSync(dataPath, JSON.stringify({ items }))
  const custom = join(base, 'custom.json')
  writeFileSync(custom, JSON.stringify({
    ...JSON.parse(readFileSync(configPath, 'utf8')), dataSource: { localPath: dataPath },
  }))
  for (const [name, options, count] of [
    ['default', {}, 6], ['cli', { dataPath }, 2],
    ['config', { configPath: custom }, 2], ['sample', { configPath: custom, sampleOnly: true }, 6],
  ]) {
    const targetPath = join(base, name)
    const result = await planOrCreateSite({ template: 'lite', configPath, targetPath, ...options })
    assert.equal(result.dataset.count, count)
    assert.equal(result.dataset.isSampleDataset, count === 6)
    const data = JSON.parse(readFileSync(join(targetPath, 'src/data/items.json'), 'utf8'))
    assert.equal(data.items.length, count)
    if (count === 2) {
      assert.notEqual(data.items[0].slug, data.items[1].slug)
      assert.ok(data.items.every((item) => item.tested === false))
    }
    for (const file of ['src/data/items.json', 'site.config.json', 'README.md', 'starter.json']) {
      assert.ok(!readFileSync(join(targetPath, file), 'utf8').includes('private-input.json'), file)
    }
  }
  await assert.rejects(planOrCreateSite({
    configPath, dataPath: join(base, 'missing.json'), targetPath: join(base, 'missing'),
  }), /data file not found/)
})

test('静态站分发 MIT 声明和字体许可', async (t) => {
  const base = makeTempDir()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const license = readFileSync(join(ROOT, 'LICENSE'), 'utf8')
  for (const author of ['A7s AI', 'VoltAgent', 'XiaoYi Starter contributors']) assert.ok(license.includes(author))
  for (const sample of ['directory', 'text-tool', 'wiki']) {
    const targetPath = join(base, sample)
    await planOrCreateSite({ configPath: join(ROOT, 'examples', sample + '.json'), targetPath })
    assert.equal(readFileSync(join(targetPath, 'LICENSE'), 'utf8'), license)
    for (const font of ['Inter', 'IBM-Plex-Mono', 'IBM-Plex-Sans', 'Geist', 'Geist-Mono', 'Newsreader', 'Plus-Jakarta-Sans', 'JetBrains-Mono']) {
      const path = 'src/assets/fonts/LICENSES/' + font + '-OFL.txt'
      assert.deepEqual(readFileSync(join(targetPath, path)), readFileSync(join(ROOT, 'templates/shared', path)))
    }
  }
})

test('--design designbookmark previews with zero writes and compiles DESIGN.md + skills on create', async () => {
  const base = makeTempDir()
  try {
    const plannedTarget = join(base, 'plan-dbm')
    const planResult = await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      designSlug: 'designbookmark',
      targetPath: plannedTarget,
      plan: true,
      sampleOnly: true,
    })
    assert.equal(planResult.mode, 'plan')
    assert.equal(planResult.design?.slug, 'designbookmark')
    assert.equal(planResult.design?.source, 'curated')
    assert.equal(existsSync(plannedTarget), false)

    const target = join(base, 'real-dbm')
    await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      designSlug: 'designbookmark',
      targetPath: target,
      sampleOnly: true,
    })
    assert.equal(existsSync(join(target, 'DESIGN.md')), true)
    assert.match(readFileSync(join(target, 'src/styles/design-tokens.css'), 'utf8'), /:root\[data-preset="design-md"\]/)
    assert.equal(existsSync(join(target, '.agents/skills/design-theme/SKILL.md')), true)
    assert.equal(existsSync(join(target, '.agents/skills/security-scan/scripts/scan.mjs')), true)
    assert.equal(existsSync(join(target, '.agents/skills/launch-audit/SKILL.md')), true)
    assert.equal(existsSync(join(target, 'scripts/design.mjs')), true)
    assert.equal(existsSync(join(target, 'scripts/bundle-budget.mjs')), true)
    assert.equal(existsSync(join(target, 'scripts/asset-headers.ts')), true)
    assert.equal(existsSync(join(target, 'scripts/dev-ports.mjs')), true)
    assert.equal(existsSync(join(target, 'src/styles/motion.css')), true)
    assert.match(readFileSync(join(target, 'src/styles/motion.css'), 'utf8'), /prefers-reduced-motion:\s*reduce/)
    assert.match(readFileSync(join(target, '.agents/skills/design-theme/references/design-craft.md'), 'utf8'), /motion\.css/)
    const siteCfg = JSON.parse(readFileSync(join(target, 'site.config.json'), 'utf8'))
    assert.equal(siteCfg.theme.preset, 'design-md')
    assert.equal(siteCfg.theme.designSlug, 'designbookmark')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('--design apple compiles offline curated Apple tokens into Tool site', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'apple-tool')
    const result = await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/text-tool-rebrand.json'),
      designSlug: 'apple',
      targetPath: target,
    })
    assert.equal(result.design?.slug, 'apple')
    assert.equal(result.design?.source, 'curated')
    const css = readFileSync(join(target, 'src/styles/design-tokens.css'), 'utf8')
    assert.match(css, /:root\[data-preset="design-md"\]/)
    const siteCfg = JSON.parse(readFileSync(join(target, 'site.config.json'), 'utf8'))
    assert.equal(siteCfg.theme.preset, 'design-md')
    assert.equal(siteCfg.theme.designSlug, 'apple')
    assert.equal(existsSync(join(target, 'src/components/ui/button.tsx')), true)
    assert.equal(existsSync(join(target, 'src/components/patterns/EmptyState.tsx')), true)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('generates valid raster PNG OG/touch icons, manifest, CI workflow, and managedFiles hashes', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'assets-and-ci')
    await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      targetPath: target,
      sampleOnly: true,
    })

    const ogSize = readPngSize(join(target, 'public/og-card.png'))
    assert.equal(ogSize.width, 1200)
    assert.equal(ogSize.height, 630)
    assert.ok(ogSize.bytes < 300 * 1024, `og-card.png should stay under 300 KB (got ${ogSize.bytes})`)

    const touchSize = readPngSize(join(target, 'public/apple-touch-icon.png'))
    assert.equal(touchSize.width, 180)
    assert.equal(touchSize.height, 180)

    const manifest = JSON.parse(readFileSync(join(target, 'public/manifest.webmanifest'), 'utf8'))
    assert.equal(manifest.name, 'Field Index')
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2)

    assert.equal(existsSync(join(target, '.github/workflows/ci.yml')), true)
    assert.equal(existsSync(join(target, 'scripts/generate-brand-assets.mjs')), true)
    assert.equal(existsSync(join(target, 'scripts/check-links.mjs')), true)
    assert.match(readFileSync(join(target, '.gitignore'), 'utf8'), /^docs\/internal\/$/m)

    const siteCfg = JSON.parse(readFileSync(join(target, 'site.config.json'), 'utf8'))
    assert.equal(siteCfg.seo.ogImage, '/og-card.png')

    const starter = JSON.parse(readFileSync(join(target, 'starter.json'), 'utf8'))
    assert.equal(starter.xiaoyiStarterVersion, '0.17.1')
    assert.ok(starter.managedFiles['src/lib/seo.ts'])
    assert.ok(starter.managedFiles['scripts/verify-live.mjs'])
    assert.equal('src/styles/design-tokens.css' in starter.managedFiles, false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('rejects unsafe javascript: scheme in directory submitUrl/reportIssueUrl and accepts https/mailto', async () => {
  const base = makeTempDir()
  try {
    const badCfg = join(base, 'bad-submit.json')
    const baseCfg = JSON.parse(readFileSync(join(ROOT, 'examples/directory.json'), 'utf8'))
    writeFileSync(
      badCfg,
      JSON.stringify({
        ...baseCfg,
        directory: { ...baseCfg.directory, submitUrl: 'javascript:alert(1)' },
      }),
      'utf8',
    )
    await assert.rejects(
      () => planOrCreateSite({ template: 'lite', configPath: badCfg, targetPath: join(base, 'out'), plan: true }),
      /https:\/\/ or mailto:/i,
    )

    const goodCfg = join(base, 'good-submit.json')
    writeFileSync(
      goodCfg,
      JSON.stringify({
        ...baseCfg,
        directory: {
          ...baseCfg.directory,
          submitUrl: 'https://github.com/example-org/dir/issues/new',
          reportIssueUrl: 'mailto:hello@fieldindex.example?subject=Broken%20{id}',
        },
      }),
      'utf8',
    )
    const target = join(base, 'good-out')
    await planOrCreateSite({ template: 'lite', configPath: goodCfg, targetPath: target, sampleOnly: true })
    const saved = JSON.parse(readFileSync(join(target, 'site.config.json'), 'utf8'))
    assert.equal(saved.directory.submitUrl, 'https://github.com/example-org/dir/issues/new')
    assert.equal(saved.directory.reportIssueUrl, 'mailto:hello@fieldindex.example?subject=Broken%20{id}')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync:plan and sync:site fast-forward untouched updates and never overwrite conflicts', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'sync-target')
    await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/text-tool.json'),
      targetPath: target,
    })

    const initialPlan = await syncOrPlanSite({ targetPath: target, apply: false })
    assert.equal(initialPlan.summary.fastForward, 0)
    assert.equal(initialPlan.summary.conflict, 0)
    assert.equal(initialPlan.summary.localModified, 0)
    assert.ok(initialPlan.summary.unchanged > 10)

    // Simulate 1 fast-forward file (untouched relative to older baseline) + 1 conflict file (both changed)
    const starterPath = join(target, 'starter.json')
    const starter = JSON.parse(readFileSync(starterPath, 'utf8'))
    const ffRel = 'scripts/dev-ports.mjs'
    const conflictRel = 'src/lib/analytics.ts'
    const oldContent = '// simulated old version\n'
    const crypto = await import('node:crypto')
    const oldHash = crypto.createHash('sha256').update(oldContent).digest('hex')

    writeFileSync(join(target, ffRel), oldContent, 'utf8')
    starter.managedFiles[ffRel] = oldHash
    writeFileSync(join(target, conflictRel), '// local custom edit\n', 'utf8')
    starter.managedFiles[conflictRel] = oldHash
    writeFileSync(starterPath, `${JSON.stringify(starter, null, 2)}\n`, 'utf8')

    const planReport = await syncOrPlanSite({ targetPath: target, apply: false })
    assert.equal(planReport.summary.fastForward, 1)
    assert.equal(planReport.fastForward[0].path, ffRel)
    assert.equal(planReport.summary.conflict, 1)
    assert.equal(planReport.conflict[0].path, conflictRel)
    assert.equal(readFileSync(join(target, ffRel), 'utf8'), oldContent)

    const applyReport = await syncOrPlanSite({ targetPath: target, apply: true })
    assert.equal(applyReport.summary.applied, 1)
    assert.deepEqual(applyReport.applied, [ffRel])
    assert.notEqual(readFileSync(join(target, ffRel), 'utf8'), oldContent)
    assert.equal(readFileSync(join(target, conflictRel), 'utf8'), '// local custom edit\n')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('auto-generates unique per-site IndexNow keys strictly for public production sites', async () => {
  const base = makeTempDir()
  try {
    const prodA = join(base, 'prod-a')
    const prodB = join(base, 'prod-b')
    const preview = join(base, 'preview-site')
    const { readdirSync } = await import('node:fs')

    const resA = await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory-rebrand.json'),
      targetPath: prodA,
      sampleOnly: true,
    })
    const resB = await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory-rebrand.json'),
      targetPath: prodB,
      sampleOnly: true,
    })
    const resPreview = await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/text-tool.json'),
      targetPath: preview,
    })

    const keysA = readdirSync(join(prodA, 'public')).filter((f) => /^[0-9a-f]{32}\.txt$/i.test(f))
    const keysB = readdirSync(join(prodB, 'public')).filter((f) => /^[0-9a-f]{32}\.txt$/i.test(f))
    const keysPreview = readdirSync(join(preview, 'public')).filter((f) => /^[0-9a-f]{32}\.txt$/i.test(f))

    assert.equal(resA.indexNow.enabled, true)
    assert.equal(resB.indexNow.enabled, true)
    assert.equal(keysA.length, 1)
    assert.equal(keysB.length, 1)
    assert.notEqual(keysA[0], keysB[0], 'Each generated public site must get its own unique IndexNow key')
    assert.equal(readFileSync(join(prodA, 'public', keysA[0]), 'utf8'), keysA[0].replace(/\.txt$/i, ''))
    assert.equal(resPreview.indexNow.enabled, false)
    assert.equal(keysPreview.length, 0)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('validates brand.sameAs, seo.aiCrawlers, and blocks indexNow on preview/noindex configs', async () => {
  const base = makeTempDir()
  try {
    const baseDirCfg = JSON.parse(readFileSync(join(ROOT, 'examples/directory.json'), 'utf8'))

    const badIndexNow = join(base, 'bad-indexnow.json')
    writeFileSync(
      badIndexNow,
      JSON.stringify({ ...baseDirCfg, seo: { ...baseDirCfg.seo, indexNow: { enabled: true } } }),
      'utf8',
    )
    await assert.rejects(
      () => planOrCreateSite({ template: 'lite', configPath: badIndexNow, targetPath: join(base, 'o1'), plan: true }),
      /seo\.indexNow\.enabled/i,
    )

    const badSameAs = join(base, 'bad-sameas.json')
    writeFileSync(
      badSameAs,
      JSON.stringify({ ...baseDirCfg, brand: { ...baseDirCfg.brand, sameAs: ['http://insecure.example'] } }),
      'utf8',
    )
    await assert.rejects(
      () => planOrCreateSite({ template: 'lite', configPath: badSameAs, targetPath: join(base, 'o2'), plan: true }),
      /brand\.sameAs/i,
    )

    const badAi = join(base, 'bad-ai.json')
    writeFileSync(
      badAi,
      JSON.stringify({ ...baseDirCfg, seo: { ...baseDirCfg.seo, aiCrawlers: 'deny' } }),
      'utf8',
    )
    await assert.rejects(
      () => planOrCreateSite({ template: 'lite', configPath: badAi, targetPath: join(base, 'o3'), plan: true }),
      /seo\.aiCrawlers/i,
    )

    const goodCfg = join(base, 'good-geo.json')
    writeFileSync(
      goodCfg,
      JSON.stringify({
        ...baseDirCfg,
        brand: { ...baseDirCfg.brand, sameAs: ['https://github.com/example-org', 'https://github.com/example-org'] },
        seo: { ...baseDirCfg.seo, aiCrawlers: 'block' },
      }),
      'utf8',
    )
    const out = join(base, 'good-geo-out')
    await planOrCreateSite({ template: 'lite', configPath: goodCfg, targetPath: out, sampleOnly: true })
    const saved = JSON.parse(readFileSync(join(out, 'site.config.json'), 'utf8'))
    assert.deepEqual(saved.brand.sameAs, ['https://github.com/example-org'])
    assert.equal(saved.seo.aiCrawlers, 'block')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('opt-in payments kit stays excluded by default and scaffolds Waffo/Dodo cleanly when requested', async () => {
  const base = makeTempDir()
  try {
    const defaultTool = join(base, 'default-tool')
    await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/text-tool.json'),
      targetPath: defaultTool,
    })
    const defaultPkg = JSON.parse(readFileSync(join(defaultTool, 'package.json'), 'utf8'))
    assert.equal('@waffo/pancake-ts' in (defaultPkg.dependencies ?? {}), false)
    assert.equal(existsSync(join(defaultTool, 'src/lib/payments/waffo.ts')), false)

    const waffoTool = join(base, 'waffo-tool')
    await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/tool-paid-waffo.json'),
      targetPath: waffoTool,
    })
    const waffoPkg = JSON.parse(readFileSync(join(waffoTool, 'package.json'), 'utf8'))
    assert.equal(waffoPkg.dependencies['@waffo/pancake-ts'], '0.29.0')
    assert.equal(waffoPkg.scripts['payment:simulate'], 'node scripts/simulate-payment.mjs')
    assert.equal(waffoPkg.scripts['waffo:setup'], 'node scripts/setup-waffo.mjs')
    assert.equal(existsSync(join(waffoTool, 'src/lib/payments/waffo.ts')), true)
    assert.equal(existsSync(join(waffoTool, 'src/server/payment-routes.ts')), true)
    assert.equal(existsSync(join(waffoTool, 'migrations/0001_payments.sql')), true)
    assert.equal(existsSync(join(waffoTool, '.dev.vars.example')), true)

    const dodoTool = join(base, 'dodo-tool')
    await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/text-tool.json'),
      withPayments: 'dodo',
      targetPath: dodoTool,
    })
    const dodoCfg = JSON.parse(readFileSync(join(dodoTool, 'site.config.json'), 'utf8'))
    const dodoPkg = JSON.parse(readFileSync(join(dodoTool, 'package.json'), 'utf8'))
    assert.equal(dodoCfg.features.payments, true)
    assert.equal(dodoCfg.payments.provider, 'dodo')
    assert.equal('@waffo/pancake-ts' in (dodoPkg.dependencies ?? {}), false)
    assert.equal(existsSync(join(dodoTool, 'src/lib/payments/dodo.ts')), true)
    assert.equal(existsSync(join(dodoTool, 'scripts/setup-waffo.mjs')), false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('--locales flag validates BCP 47 codes and preserves localized site overrides', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'i18n-tool')
    await planOrCreateSite({
      template: 'tool',
      configPath: join(ROOT, 'examples/tool-i18n.json'),
      targetPath: target,
    })
    const cfg = JSON.parse(readFileSync(join(target, 'site.config.json'), 'utf8'))
    assert.deepEqual(cfg.site.supportedLocales, ['en', 'zh-CN', 'ja'])
    assert.ok(cfg.locales['zh-CN'])
    assert.ok(cfg.locales.ja)

    const cliTarget = join(base, 'cli-locales')
    await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      localesOverride: 'en,zh-CN',
      sampleOnly: true,
      targetPath: cliTarget,
    })
    const cliCfg = JSON.parse(readFileSync(join(cliTarget, 'site.config.json'), 'utf8'))
    assert.deepEqual(cliCfg.site.supportedLocales, ['en', 'zh-CN'])

    await assert.rejects(
      () =>
        planOrCreateSite({
          template: 'lite',
          configPath: join(ROOT, 'examples/directory.json'),
          localesOverride: 'en,bad locale!',
          sampleOnly: true,
          targetPath: join(base, 'bad-loc'),
          plan: true,
        }),
      /invalid BCP 47 locale/i,
    )
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('lite generated site surfaces ownerProject badges on cards, download MIME types, and event dedupe helpers', async () => {
  const base = makeTempDir()
  try {
    const out = join(base, 'lite-regression')
    await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      targetPath: out,
    })
    const previewScript = readFileSync(join(out, 'scripts/preview.mjs'), 'utf8')
    assert.match(previewScript, /'\.webmanifest':\s*'application\/manifest\+json/)
    assert.match(previewScript, /'\.pptx':\s*'application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation'/)

    const pagesTs = readFileSync(join(out, 'src/render/pages.ts'), 'utf8')
    assert.match(pagesTs, /data-owner-project="\$\{item\.ownerProject\}"/)

    const dirClient = readFileSync(join(out, 'src/client/directory.ts'), 'utf8')
    assert.match(dirClient, /shouldDedupeClick/)
    assert.match(dirClient, /download_initiated/)
    assert.match(dirClient, /active\.scrollIntoView/ )
    assert.match(dirClient, /pill\.setAttribute\('aria-current', 'true'\)/)
    assert.doesNotMatch(pagesTs, /data-pill-indicator/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('wiki template plans/creates 6 cross-linked articles, supports multi-locale & rebrand cleanly', async () => {
  const base = makeTempDir()
  try {
    const planned = join(base, 'plan-wiki')
    const planRes = await planOrCreateSite({
      template: 'wiki',
      configPath: join(ROOT, 'examples/wiki.json'),
      designSlug: 'designbookmark',
      targetPath: planned,
      plan: true,
    })
    assert.equal(planRes.mode, 'plan')
    assert.equal(planRes.template, 'wiki')
    assert.equal(existsSync(planned), false)

    const wikiTarget = join(base, 'atlas-wiki')
    await planOrCreateSite({
      template: 'wiki',
      configPath: join(ROOT, 'examples/wiki.json'),
      designSlug: 'designbookmark',
      localesOverride: 'en,zh-CN,ja',
      targetPath: wikiTarget,
    })
    assert.equal(existsSync(join(wikiTarget, 'content/articles/01-overview.md')), true)
    assert.equal(existsSync(join(wikiTarget, 'src/lib/markdown.ts')), true)
    assert.equal(existsSync(join(wikiTarget, 'src/client/wiki-search.ts')), true)
    assert.equal(existsSync(join(wikiTarget, 'public/og-card.png')), true)
    const wikiCfg = JSON.parse(readFileSync(join(wikiTarget, 'site.config.json'), 'utf8'))
    assert.deepEqual(wikiCfg.site.supportedLocales, ['en', 'zh-CN', 'ja'])
    const syncWiki = await syncOrPlanSite({ targetPath: wikiTarget, apply: false })
    assert.equal(syncWiki.summary.conflict, 0)
    assert.equal(syncWiki.summary.fastForward, 0)

    const liveWiki = join(base, 'northstar-wiki')
    const liveRes = await planOrCreateSite({
      template: 'wiki',
      configPath: join(ROOT, 'examples/wiki-rebrand.json'),
      targetPath: liveWiki,
    })
    assert.equal(liveRes.indexNow.enabled, true)
    for (const rel of ['site.config.json', 'README.md', 'public/og-card.svg']) {
      assert.doesNotMatch(readFileSync(join(liveWiki, rel), 'utf8'), /Atlas Field Wiki|atlaswiki\.example/i)
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('按需生成图鉴和农场站，三种 Wiki 不混入其他行业的内容或场景图',async t=>{
  const base=mkdtempSync(join(tmpdir(),'xy-game-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  for(const profile of ['wiki-game','wiki-farm','wiki']){
    const targetPath=join(base,profile)
    const args={template:'wiki',targetPath,configPath:join(ROOT,'examples',profile+'.json')}
    await planOrCreateSite({...args,plan:true})
    assert.equal(existsSync(targetPath),false)
    await planOrCreateSite(args)
    const game=profile==='wiki-game'
    const farm=profile==='wiki-farm'
    const site=JSON.parse(readFileSync(join(targetPath,'site.config.json'),'utf8'))
    assert.equal(site.wiki.profile,game?'game':farm?'farm':undefined)
    for(const entry of ['public/honeybrook.webp','public/almanac.webp','content/farm.json','src/lib/harvest.ts','docs/farm-wiki.md']) {
      assert.equal(existsSync(join(targetPath,entry)),farm)
    }
    for(const entry of ['public/vale.webp','content/game.json','src/render/relics.ts','content/articles/04-ore.md']) {
      assert.equal(existsSync(join(targetPath,entry)),game)
    }
    assert.equal(existsSync(join(targetPath,'content/articles/02-information-architecture.md')),!game && !farm)
  }
})

test('目录 CLI 保留精选标记，且拒绝把字符串当作布尔值', t => {
  const base = makeTempDir()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const cli=join(ROOT,'scripts/create-site.mjs')
  const input=join(base,'items.json')
  const config=join(base,'config.json')
  const items=[true,false,undefined].map((featured,i)=>({id:'item-'+i,name:'pdf',repository:'demo/files',
    path:'src',title:'PDF',category:'Files',summary:'Check',check:'Open it',featured}))
  writeFileSync(input,JSON.stringify({items}))
  function run(name,inConfig,flag) {
    const target=join(base,name)
    writeFileSync(config,JSON.stringify({preset:'lite',...(inConfig?{dataSource:{localPath:input}}:{})}))
    const args=[cli,'--config',config,'--target',target,...(flag?['--data',input]:[])]
    const result=spawnSync(process.execPath,args,{encoding:'utf8'})
    return {target,...result}
  }
  for(const [name,a,b] of [['cli',false,true],['config',true,false],['both',true,true]]){
    const r=run(name,a,b)
    assert.equal(r.status,0,r.stderr)
    assert.deepEqual(JSON.parse(r.stdout).dataset,{count:3,isSampleDataset:false,originLabel:'Local JSON import (3 entries)',asOf:'local-import'})
    const data=JSON.parse(readFileSync(join(r.target,'src/data/items.json'),'utf8'))
    assert.deepEqual(data.items.map(i=>[i.featured,i.tested]),[[true,false],[false,false],[undefined,false]])
  }
  writeFileSync(input,JSON.stringify({items:[{...items[0],featured:'false'}]}))
  const r=run('invalid',true,true)
  assert.equal(r.status,1)
  assert.equal(r.stdout,'')
  assert.equal(r.stderr,'[create:site] Directory item at index 0 requires a boolean featured flag.\n')
  assert.equal(existsSync(r.target),false)
})
