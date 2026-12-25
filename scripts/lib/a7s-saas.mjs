/**
 * Official A7s Builder v1.8.0 (`modules/commerce`) SaaS orchestrator + upgrade-safe XiaoYi Overlay.
 * - Never modifies upstream `starter.json`, `commerce/migrations/0001..0015`, or `src/commerce/*`.
 * - Never deletes or overrides any upstream A7s package.json script or dependency.
 * - Keeps generated SaaS sites 100% compatible with official A7s `scripts/upgrade.mjs`.
 */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_A7S_CACHE_DIR,
  STARTER_NAME,
  STARTER_VERSION,
  UPSTREAM_A7S,
} from './constants.mjs'
import { generateBrandAssets } from './favicon.mjs'
import { suggestInstallRegistry } from './install-source.mjs'
import { compileDesignMarkdown } from '../../templates/shared/scripts/design-compiler.mjs'
import { resolveDesignMarkdown } from '../../templates/shared/scripts/design.mjs'
import { isPlaceholderDomain } from '../../templates/shared/src/lib/site-config.ts'

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url))
const SHARED_DIR = join(ROOT_DIR, 'templates', 'shared')
const OVERLAY_DIR = join(ROOT_DIR, 'templates', 'saas-overlay')

function validateA7sCheckout(dir) {
  const createScript = join(dir, 'scripts', 'create.mjs')
  if (!existsSync(createScript)) {
    throw new Error(
      `Invalid A7s Builder checkout at "${dir}": missing scripts/create.mjs.`,
    )
  }
}

export function ensureA7sBuilderSource({
  explicitSource = null,
  cacheDir = DEFAULT_A7S_CACHE_DIR,
  commit = UPSTREAM_A7S.commit,
  repoUrl = UPSTREAM_A7S.repo,
} = {}) {
  const envSource = explicitSource?.trim() || process.env.XIAOYI_A7S_SOURCE?.trim() || ''
  if (envSource) {
    const resolvedDir = resolve(envSource)
    validateA7sCheckout(resolvedDir)
    return { dir: resolvedDir, sourceKind: 'explicit', commit }
  }

  const resolvedCache = resolve(cacheDir)
  if (existsSync(join(resolvedCache, 'scripts', 'create.mjs'))) {
    try {
      const head = execFileSync('git', ['-C', resolvedCache, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      if (head === commit) {
        return { dir: resolvedCache, sourceKind: 'cache', commit }
      }
      rmSync(resolvedCache, { recursive: true, force: true })
    } catch {
      rmSync(resolvedCache, { recursive: true, force: true })
    }
  }

  mkdirSync(dirname(resolvedCache), { recursive: true })
  const tempClone = `${resolvedCache}.tmp-${process.pid}-${Date.now()}`
  rmSync(tempClone, { recursive: true, force: true })

  try {
    console.error(`[saas] Fetching pinned A7s Builder ${UPSTREAM_A7S.tag} (${commit.slice(0, 12)}) into cache...`)
    execFileSync(
      'git',
      ['clone', '--no-tags', '--filter=blob:none', repoUrl, tempClone],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    execFileSync(
      'git',
      ['-C', tempClone, 'checkout', '--detach', commit],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    const actualHead = execFileSync('git', ['-C', tempClone, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (actualHead !== commit) {
      throw new Error(`Expected A7s commit ${commit}, got ${actualHead}.`)
    }
    validateA7sCheckout(tempClone)
    renameSync(tempClone, resolvedCache)
    return { dir: resolvedCache, sourceKind: 'cloned-cache', commit }
  } catch (error) {
    rmSync(tempClone, { recursive: true, force: true })
    throw new Error(
      `Failed to prepare pinned A7s Builder (${repoUrl} @ ${commit}). Check network access or pass --a7s-source <local-checkout>.\nDetails: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

function tryParseJsonFromStdout(stdout) {
  const trimmed = String(stdout ?? '').trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed)
  } catch {
    const firstBrace = trimmed.indexOf('{')
    const lastBrace = trimmed.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1))
      } catch {
        return null
      }
    }
    return null
  }
}

export async function planOrCreateA7sSaasSite({
  siteConfig,
  packageSlug,
  targetPath,
  plan = false,
  designSlug = null,
  a7sSource = null,
}) {
  const resolvedTarget = resolve(targetPath)
  const source = ensureA7sBuilderSource({ explicitSource: a7sSource })
  const a7sModules = siteConfig.saas?.a7sModules?.length ? siteConfig.saas.a7sModules : ['commerce']
  const requestedDesign = (designSlug?.trim() || siteConfig.theme.designSlug || '').trim()
  const isDesignBookmark = requestedDesign === 'designbookmark'
  const upstreamPreset =
    siteConfig.theme.preset && siteConfig.theme.preset !== 'design-md' && siteConfig.theme.preset !== 'designbookmark'
      ? siteConfig.theme.preset
      : 'vercel'

  const productConfig = {
    name: siteConfig.brand.name,
    tagline: siteConfig.brand.tagline,
    audience: siteConfig.saas?.audience ?? 'Indie makers and overseas customers',
    primaryAction: siteConfig.saas?.primaryAction ?? 'Get started',
    layout: siteConfig.saas?.layout ?? 'studio',
    theme: {
      preset: upstreamPreset,
      colorMode: siteConfig.theme.mode,
    },
  }

  const shouldEmitIndexNowKey =
    siteConfig.environment === 'production' &&
    !siteConfig.noindex &&
    siteConfig.allowIndexingInProduction &&
    !isPlaceholderDomain(siteConfig.site.url) &&
    siteConfig.seo.indexNow.enabled

  const overlayFilesPlanned = [
    'site.config.json (owner metadata patched)',
    'package.json (additive xiaoyi:* / verify:live / seo:indexnow scripts)',
    '.gitignore (append docs/internal/)',
    'xiaoyi.overlay.json',
    'public/favicon.svg',
    'public/og-card.svg',
    'public/og-card.png',
    'public/apple-touch-icon.png',
    'public/manifest.webmanifest',
    'src/styles/motion.css',
    'scripts/submit-indexnow-core.mjs',
    'scripts/xiaoyi-indexnow.mjs',
    'scripts/xiaoyi-verify-live.mjs',
    'scripts/xiaoyi-geo-check.mjs',
    'docs/xiaoyi-saas-guide.md',
    'docs/new-site-intake.md',
  ]
  if (isDesignBookmark) {
    overlayFilesPlanned.push('DESIGN.md (designbookmark)', 'src/styles/design-tokens.css (designbookmark)')
  }
  if (shouldEmitIndexNowKey) {
    overlayFilesPlanned.push('public/<32-hex-generated-on-create>.txt')
  }

  const tempDir = mkdtempSync(join(tmpdir(), 'xiaoyi-a7s-product-'))
  const productConfigPath = join(tempDir, 'product.config.json')
  writeFileSync(productConfigPath, `${JSON.stringify(productConfig, null, 2)}\n`, 'utf8')

  let a7sStdout = ''
  try {
    const cliArgs = [
      join(source.dir, 'scripts', 'create.mjs'),
      '--target',
      resolvedTarget,
      '--modules',
      a7sModules.join(','),
      '--name',
      packageSlug,
      '--product-config',
      productConfigPath,
    ]
    if (requestedDesign && !isDesignBookmark) {
      cliArgs.push('--design', requestedDesign)
    }
    if (plan) {
      cliArgs.push('--plan')
    }
    a7sStdout = execFileSync(process.execPath, cliArgs, {
      cwd: source.dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    const stderr = error?.stderr ? String(error.stderr).trim() : ''
    const stdout = error?.stdout ? String(error.stdout).trim() : ''
    throw new Error(
      `A7s Builder create failed: ${stderr || stdout || (error instanceof Error ? error.message : String(error))}`,
    )
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }

  const a7sResult = tryParseJsonFromStdout(a7sStdout)
  const installRegistry = suggestInstallRegistry({ target: resolvedTarget })

  if (plan) {
    if (existsSync(resolvedTarget)) {
      throw new Error(`Expected --plan to perform zero writes, but target exists: ${resolvedTarget}`)
    }
    return {
      mode: 'plan',
      template: 'saas',
      backend: 'a7s-builder-commerce',
      brand: siteConfig.brand.name,
      packageName: packageSlug,
      target: resolvedTarget,
      environment: siteConfig.environment,
      noindex: siteConfig.noindex,
      a7sSource: source,
      a7sModules,
      a7sPlan: a7sResult,
      wouldWriteOverlayCount: overlayFilesPlanned.length,
      xiaoyiOverlayFiles: overlayFilesPlanned,
      indexNow: {
        enabled: shouldEmitIndexNowKey,
        keyFile: shouldEmitIndexNowKey ? 'public/<32-hex-generated-on-create>.txt' : null,
      },
      ...(requestedDesign ? { design: { slug: requestedDesign, source: isDesignBookmark ? 'curated' : 'a7s-upstream' } } : {}),
      ...(installRegistry ? { installRegistry } : {}),
      upstream: UPSTREAM_A7S,
    }
  }

  const physicalTarget = await realpath(resolvedTarget)
  const overlayWritten = []

  // 1. Generate deterministic raster PNG OG/touch brand assets & manifest
  const brandAssets = generateBrandAssets(siteConfig)
  for (const [assetName, content] of Object.entries(brandAssets)) {
    const dest = join(physicalTarget, 'public', assetName)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, content)
    overlayWritten.push(`public/${assetName}`)
  }

  // 2. Compile designbookmark preset if requested (non-designbookmark presets are handled natively by A7s --design)
  let designSummary = null
  if (isDesignBookmark) {
    const resolvedDesign = await resolveDesignMarkdown('designbookmark', {
      offline: true,
      preferCurated: true,
    })
    const compiledDesign = compileDesignMarkdown(resolvedDesign.markdown, {
      slug: 'designbookmark',
      presetId: 'design-md',
    })
    await writeFile(join(physicalTarget, 'DESIGN.md'), resolvedDesign.markdown, 'utf8')
    await mkdir(join(physicalTarget, 'src', 'styles'), { recursive: true })
    await writeFile(join(physicalTarget, 'src', 'styles', 'design-tokens.css'), compiledDesign.css, 'utf8')
    overlayWritten.push('DESIGN.md', 'src/styles/design-tokens.css')
    designSummary = {
      slug: 'designbookmark',
      name: resolvedDesign.entry.name,
      source: resolvedDesign.source,
      radius: `${compiledDesign.radius}px`,
      mode: siteConfig.theme.mode,
    }
  } else if (requestedDesign) {
    designSummary = { slug: requestedDesign, source: 'a7s-upstream' }
  }

  // 3. Add restrained motion CSS layer
  const motionDest = join(physicalTarget, 'src', 'styles', 'motion.css')
  await mkdir(dirname(motionDest), { recursive: true })
  await copyFile(join(SHARED_DIR, 'src', 'styles', 'motion.css'), motionDest)
  overlayWritten.push('src/styles/motion.css')

  // 4. Add XiaoYi IndexNow, verify-live, GEO check scripts & docs
  const scriptsToCopy = [
    [join(SHARED_DIR, 'scripts', 'submit-indexnow-core.mjs'), 'scripts/submit-indexnow-core.mjs'],
    [join(OVERLAY_DIR, 'scripts', 'xiaoyi-indexnow.mjs'), 'scripts/xiaoyi-indexnow.mjs'],
    [join(OVERLAY_DIR, 'scripts', 'xiaoyi-verify-live.mjs'), 'scripts/xiaoyi-verify-live.mjs'],
    [join(OVERLAY_DIR, 'scripts', 'xiaoyi-geo-check.mjs'), 'scripts/xiaoyi-geo-check.mjs'],
    [join(OVERLAY_DIR, 'docs', 'xiaoyi-saas-guide.md'), 'docs/xiaoyi-saas-guide.md'],
    [join(ROOT_DIR, 'docs', 'new-site-intake.md'), 'docs/new-site-intake.md'],
  ]
  for (const [src, relDest] of scriptsToCopy) {
    const dest = join(physicalTarget, relDest)
    await mkdir(dirname(dest), { recursive: true })
    await copyFile(src, dest)
    overlayWritten.push(relDest)
  }

  // 5. Auto-generate unique IndexNow verification file strictly for public production sites
  let indexNowMeta = { enabled: false, keyFile: null }
  if (shouldEmitIndexNowKey) {
    const key = randomBytes(16).toString('hex')
    const keyRel = `public/${key}.txt`
    await writeFile(join(physicalTarget, keyRel), key, 'utf8')
    overlayWritten.push(keyRel)
    indexNowMeta = { enabled: true, keyFile: keyRel }
  }

  // 6. Patch owner-owned site.config.json (preserving all A7s keys)
  const siteJsonPath = join(physicalTarget, 'site.config.json')
  const a7sSiteConfig = existsSync(siteJsonPath)
    ? JSON.parse(await readFile(siteJsonPath, 'utf8'))
    : {}
  const patchedSiteConfig = {
    ...a7sSiteConfig,
    theme: {
      ...(a7sSiteConfig.theme ?? {}),
      preset: isDesignBookmark ? 'design-md' : (a7sSiteConfig.theme?.preset ?? upstreamPreset),
      mode: siteConfig.theme.mode,
    },
    seo: {
      ...(a7sSiteConfig.seo ?? {}),
      siteName: siteConfig.brand.name,
      title: siteConfig.brand.name,
      description: siteConfig.seo.defaultDescription,
      siteUrl:
        siteConfig.environment === 'production' && !siteConfig.noindex && !isPlaceholderDomain(siteConfig.site.url)
          ? siteConfig.site.url
          : (a7sSiteConfig.seo?.siteUrl ?? ''),
      ogImage: '/og-card.png',
      twitterCard: siteConfig.seo.twitterCard,
    },
    supportEmail:
      siteConfig.brand.contactEmail && !siteConfig.brand.contactEmail.endsWith('.example')
        ? siteConfig.brand.contactEmail
        : (a7sSiteConfig.supportEmail ?? ''),
  }
  await writeFile(siteJsonPath, `${JSON.stringify(patchedSiteConfig, null, 2)}\n`, 'utf8')
  overlayWritten.push('site.config.json')

  // 7. Add additive package.json scripts WITHOUT removing or modifying any upstream script/dep
  const pkgPath = join(physicalTarget, 'package.json')
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(await readFile(pkgPath, 'utf8'))
    const scripts = { ...(pkg.scripts ?? {}) }
    if (!scripts['security:scan'] && existsSync(join(physicalTarget, '.agents/skills/security-scan/scripts/scan.mjs'))) {
      scripts['security:scan'] = 'node .agents/skills/security-scan/scripts/scan.mjs'
    }
    scripts['xiaoyi:check'] = 'node scripts/xiaoyi-geo-check.mjs'
    scripts['verify:live'] = 'node scripts/xiaoyi-verify-live.mjs'
    scripts['seo:indexnow'] = 'node scripts/xiaoyi-indexnow.mjs'
    pkg.scripts = scripts
    await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8')
    overlayWritten.push('package.json (additive scripts)')
  }

  // 8. Ensure docs/internal/ is ignored in .gitignore (preserving all A7s ignore rules)
  const gitignorePath = join(physicalTarget, '.gitignore')
  const existingIgnore = existsSync(gitignorePath) ? await readFile(gitignorePath, 'utf8') : ''
  if (!/^docs\/internal\/$/m.test(existingIgnore)) {
    const nextIgnore = `${existingIgnore.replace(/\n*$/, '\n')}docs/internal/\n`
    await writeFile(gitignorePath, nextIgnore, 'utf8')
    overlayWritten.push('.gitignore')
  }

  // 9. Write xiaoyi.overlay.json (separate from A7s starter.json — NEVER touch starter.json!)
  const overlayMeta = {
    overlay: STARTER_NAME,
    xiaoyiStarterVersion: STARTER_VERSION,
    backend: 'a7s-builder-commerce',
    upstream: UPSTREAM_A7S,
    a7sModules,
    environment: siteConfig.environment,
    noindex: siteConfig.noindex,
    allowIndexingInProduction: siteConfig.allowIndexingInProduction,
    paymentsProvider: siteConfig.payments?.provider ?? 'waffo',
    aiCrawlers: siteConfig.seo.aiCrawlers ?? 'allow',
    sameAs: siteConfig.brand.sameAs ?? [],
    indexNow: {
      enabled: shouldEmitIndexNowKey,
    },
    brand: {
      name: siteConfig.brand.name,
      shortName: siteConfig.brand.shortName,
      accentColor: siteConfig.brand.accentColor,
    },
    overlayFiles: overlayWritten.sort(),
    note: 'A7s starter.json and commerce/migrations/0001..0015 are intentionally unmodified for upstream upgrade.mjs compatibility.',
  }
  await writeFile(
    join(physicalTarget, 'xiaoyi.overlay.json'),
    `${JSON.stringify(overlayMeta, null, 2)}\n`,
    'utf8',
  )
  overlayWritten.push('xiaoyi.overlay.json')

  // Verify A7s starter.json stayed intact
  const starterJsonPath = join(physicalTarget, 'starter.json')
  const starterJson = existsSync(starterJsonPath)
    ? JSON.parse(readFileSync(starterJsonPath, 'utf8'))
    : null

  return {
    mode: 'create',
    template: 'saas',
    backend: 'a7s-builder-commerce',
    brand: siteConfig.brand.name,
    packageName: packageSlug,
    target: physicalTarget,
    environment: siteConfig.environment,
    noindex: siteConfig.noindex,
    a7sSource: source,
    a7sStarterGenerator: starterJson?.generator ?? null,
    a7sModules,
    overlayWrittenCount: overlayWritten.length,
    overlayFiles: overlayWritten.sort(),
    indexNow: indexNowMeta,
    ...(designSummary ? { design: designSummary } : {}),
    ...(installRegistry ? { installRegistry } : {}),
    upstream: UPSTREAM_A7S,
  }
}
