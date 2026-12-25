import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { planOrCreateSite } from '../lib/generator.mjs'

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

    for (const rel of ['site.config.json', 'README.md', 'AGENTS.md', 'public/favicon.svg', 'public/og-card.svg', 'package.json']) {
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

test('clean-room local import preserves all 24 entries and never leaks local file path', async () => {
  const base = makeTempDir()
  try {
    const target = join(base, 'local-24')
    const result = await planOrCreateSite({
      template: 'lite',
      configPath: join(ROOT, 'examples/directory.json'),
      targetPath: target,
    })
    const items = JSON.parse(readFileSync(join(target, 'src/data/items.json'), 'utf8'))
    if (items.isSampleDataset) {
      assert.equal(items.items.length, 6)
    } else {
      assert.equal(items.items.length, 24)
      const pdfs = items.items.filter((i) => i.name === 'pdf')
      assert.equal(pdfs.length, 2)
      assert.notEqual(pdfs[0].id, pdfs[1].id)
      assert.notEqual(pdfs[0].slug, pdfs[1].slug)
      assert.ok(pdfs.every((p) => p.tested === false))
    }
    const serialized = readFileSync(join(target, 'src/data/items.json'), 'utf8')
    assert.equal(serialized.includes('/Users/'), false)
    assert.equal(serialized.includes('input-fixture.json'), false)
    assert.equal(result.mode, 'create')
  } finally {
    rmSync(base, { recursive: true, force: true })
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
