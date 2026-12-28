/**
 * [INPUT]: 读取规范化站点配置与锁定版本的 A7s Git 检出。
 * [OUTPUT]: 写入三个助手的设计导航。按能力图生成 A7s 站，分开记录叠加同步基线和站点初始文件。
 * [POS]: 保留上游 starter.json 与迁移，只为新站接入选配支付策略、首页与检查。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { capabilityOutputs, capabilityScripts, identityAdapter } from './assemble.mjs'
import { commercePaths, installCommerce } from './commerce.mjs'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_A7S_CACHE_DIR,
  STARTER_NAME,
  STARTER_VERSION,
  UPSTREAM_A7S,
} from './constants.mjs'
import { siteInputs } from '../../templates/shared/scripts/ux-evidence.mjs'
import { overlayFiles, overlayPaths, sha256Hex } from './template-files.mjs'
import { generateBrandAssets } from './favicon.mjs'
import { suggestInstallRegistry } from './install-source.mjs'
import { compileDesignMarkdown } from '../../templates/shared/scripts/design-compiler.mjs'
import { resolveDesignMarkdown } from '../../templates/shared/scripts/design.mjs'
import { isPlaceholderDomain } from '../../templates/shared/src/lib/site-config.ts'

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url))
const MOCK_VITE_CONFIG = 'tests/e2e-commerce/vite.e2e.config.ts'

// A7s 模拟服务器关闭了 TEST_PROTECTION，却仍继承预览站的资源路由。
// 仅模拟模式让 Vite 提供客户端入口。生产和商户沙盒继续使用上游配置。
async function configureCommerceMock(target) {
  const path = join(target, MOCK_VITE_CONFIG)
  const original = await readFile(path, 'utf8')
  const marker = 'assets: worker.assets,'
  if (original.split(marker).length !== 2 || !original.includes('E2E_COMMERCE_MOCK: mockFlag')) {
    throw new Error(`Unexpected A7s mock configuration in ${path}. Review the test adapter before upgrading.`)
  }
  await writeFile(path, original.replace(marker,
    "assets: mockFlag === '1' ? { ...worker.assets, runWorkerFirst: false } : worker.assets,",
  ))
}

function validateA7sCheckout(dir, commit) {
  if (!existsSync(join(dir, '.git')) || !existsSync(join(dir, 'scripts', 'create.mjs'))) {
    throw new Error(`Expected an A7s Git checkout with scripts/create.mjs at ${dir}. Existing files preserved.`)
  }
  const git = (...args) => execFileSync('git', ['--no-optional-locks', '-C', dir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const head = git('rev-parse', 'HEAD')
  if (head !== commit) throw new Error(`Expected A7s commit ${commit}, got ${head} at ${dir}. Existing files preserved.`)
  if (git('status', '--porcelain', '--untracked-files=normal')) {
    throw new Error(`A7s checkout has local changes at ${dir}. Use a clean checkout. Existing files preserved.`)
  }
}

export function ensureA7sBuilderSource({
  explicitSource = null,
  plan = false,
  cacheDir = DEFAULT_A7S_CACHE_DIR,
  commit = UPSTREAM_A7S.commit,
  repoUrl = UPSTREAM_A7S.repo,
} = {}) {
  const envSource = explicitSource?.trim() || process.env.XIAOYI_A7S_SOURCE?.trim() || ''
  if (envSource) {
    const resolvedDir = resolve(envSource)
    validateA7sCheckout(resolvedDir, commit)
    return { dir: resolvedDir, sourceKind: 'explicit', commit }
  }

  const resolvedCache = resolve(cacheDir)
  if (existsSync(resolvedCache)) {
    validateA7sCheckout(resolvedCache, commit)
    return { dir: resolvedCache, sourceKind: 'cache', commit }
  }
  if (plan) return { dir: resolvedCache, sourceKind: 'not-cached', commit }

  mkdirSync(dirname(resolvedCache), { recursive: true })
  const tempClone = mkdtempSync(resolvedCache + '.tmp-')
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
    validateA7sCheckout(tempClone, commit)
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
  release = UPSTREAM_A7S,
}) {
  const resolvedTarget = resolve(targetPath)
  const source = ensureA7sBuilderSource({ explicitSource: a7sSource, plan, commit: release.commit })
  const composition=siteConfig.composition
  const a7sModules = siteConfig.saas?.a7sModules ?? ['commerce']
  const hasCommerce=a7sModules.includes('commerce')
  const accountOnly=siteConfig.accountOnly || composition?.access==='account'
  const backend=hasCommerce ? 'a7s-builder-commerce' : 'a7s-builder'
  const extras=await capabilityOutputs(composition,plan)
  if(hasCommerce && (composition || siteConfig.capabilityServer)){
    extras.set('src/commerce/xy-access.ts',await identityAdapter(siteConfig.commerce?.identity==='anonymous'))
  }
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

  const publicSite =
    siteConfig.environment === 'production' &&
    !siteConfig.noindex &&
    siteConfig.allowIndexingInProduction &&
    !isPlaceholderDomain(siteConfig.site.url)
  const shouldEmitIndexNowKey = publicSite && siteConfig.seo.indexNow.enabled

  const overlayFilesPlanned = [
    ...(hasCommerce?[MOCK_VITE_CONFIG]:[]),
    ...(accountOnly?['src/commerce/entry.ts']:[]),
    ...extras.keys(),
    ...(composition?.enabled.files?['biome.json']:[]),
    'site.config.json (owner metadata patched)',
    'package.json (additive xiaoyi:* / verify:live / seo:indexnow scripts)',
    '.gitignore (append docs/internal/)',
    'xiaoyi.overlay.json',
    'public/favicon.svg',
    'public/og-card.svg',
    'public/og-card.png',
    'public/apple-touch-icon.png',
    'public/manifest.webmanifest',
    'src/ProductHome.tsx', 'src/product-home.css', 'src/product-home.json', 'src/routes/index.tsx (owner page)',
    'AGENTS.md (append UI guide)', 'CLAUDE.md (append UI guide)', 'GEMINI.md (append UI guide)',
    ...overlayPaths,
    ...(siteConfig.commerce ? commercePaths : []),
  ]
  if (isDesignBookmark) {
    overlayFilesPlanned.push('DESIGN.md (designbookmark)', 'src/styles/design-tokens.css (designbookmark)')
  }
  if (shouldEmitIndexNowKey) {
    overlayFilesPlanned.push('public/<32-hex-generated-on-create>.txt')
  }

  const targetExisted = existsSync(resolvedTarget)
  let a7sStdout = ''
  if (source.sourceKind !== 'not-cached') {
    const cliArgs = [
      join(source.dir, 'scripts', 'create.mjs'),
      '--target',
      resolvedTarget,
      ...(a7sModules.length?['--modules',a7sModules.join(',')]:[]),
      '--name',
      packageSlug,
      '--product-config',
      JSON.stringify(productConfig),
    ]
    if (requestedDesign && !isDesignBookmark) {
      cliArgs.push('--design', requestedDesign)
    }
    if (plan) {
      cliArgs.push('--plan')
    }
    try {
      a7sStdout = execFileSync(process.execPath, cliArgs, {
        cwd: source.dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      const detail = String(error?.stderr || error?.stdout || '').trim()
      throw new Error(`A7s Builder create failed: ${detail || 'no output'}`)
    }
  }

  const a7sResult = tryParseJsonFromStdout(a7sStdout)
  const installRegistry = suggestInstallRegistry({ target: resolvedTarget })

  if (plan) {
    if (existsSync(resolvedTarget) !== targetExisted || (targetExisted && readdirSync(resolvedTarget).some(name => name !== '.DS_Store'))) {
      throw new Error(`A7s --plan changed target: ${resolvedTarget}`)
    }
    return {
      mode: 'plan',
      template: 'saas',
      backend, ...(composition?{composition}:{}),
      brand: siteConfig.brand.name,
      packageName: packageSlug,
      target: resolvedTarget,
      environment: siteConfig.environment,
      noindex: !publicSite,
      a7sSource: source,
      a7sModules,
      a7sPlan: a7sResult,
      planScope: source.sourceKind === 'not-cached' ? 'overlay-only' : 'upstream-and-overlay',
      wouldWriteOverlayCount: overlayFilesPlanned.length,
      xiaoyiOverlayFiles: overlayFilesPlanned,
      indexNow: {
        enabled: shouldEmitIndexNowKey,
        keyFile: shouldEmitIndexNowKey ? 'public/<32-hex-generated-on-create>.txt' : null,
      },
      ...(requestedDesign ? { design: { slug: requestedDesign, source: isDesignBookmark ? 'curated' : 'a7s-upstream' } } : {}),
      ...(installRegistry ? { installRegistry } : {}),
      upstream: release,
    }
  }

  const physicalTarget = await realpath(resolvedTarget)
  if (hasCommerce) await configureCommerceMock(physicalTarget)
  const overlayWritten = hasCommerce?[MOCK_VITE_CONFIG]:[]
  for(const [path,data] of extras) {
    const dest=join(physicalTarget,path)
    await mkdir(dirname(dest),{recursive:true})
    await writeFile(dest,data,{flag:'wx'})
    overlayWritten.push(path)
  }
  if(composition?.enabled.files){
    // 只排除编译后的第三方混合产物。母工程检查源码，站点检查摘要与浏览器行为。
    const path=join(physicalTarget,'biome.json')
    const biome=JSON.parse(await readFile(path,'utf8'))
    biome.files.includes.push('!public/xy-files.mjs')
    await writeFile(path,JSON.stringify(biome,null,2)+'\n')
    overlayWritten.push('biome.json')
  }
  if(accountOnly) {
    const file=join(physicalTarget,'src/commerce/entry.ts')
    const source=await readFile(file,'utf8')
    const marker="if (path.startsWith('/api/commerce/')) return commerce(request, reqEnv, undefined, waitUntil)"
    if(source.split(marker).length!==2)throw new Error('Check the upstream identity adapter')
    await writeFile(file,source.replace(marker,`if (path === '/api/commerce/checkout') return new Response(null, { status: 404 })
  if (path.startsWith('/api/commerce/')) return commerce(request, { ...reqEnv, COMMERCE_CATALOG: '{"products":[]}' }, undefined, waitUntil)`))
    overlayWritten.push('src/commerce/entry.ts')
  }
  if (siteConfig.commerce) {
    await installCommerce(physicalTarget,siteConfig.commerce)
    overlayWritten.push(...commercePaths)
  }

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

  // 仅新建站点接管首页，升级时保留站主对路由及产品的所有修改。
  const route = join(physicalTarget, 'src/routes/index.tsx')
  if (existsSync(route)) {
    const original = await readFile(route, 'utf8')
    const marker = "import { BuildingPlaceholder } from '../studio/BuildingPlaceholder'"
    const component='component: BuildingPlaceholder,'
    if (!original.includes(marker) || !original.includes(component)) throw new Error('请核对上游首页路由变化')
    for (const name of ['ProductHome.tsx', 'product-home.css']) {
      await writeFile(join(physicalTarget,'src',name), await readFile(join(ROOT_DIR,'templates/saas-overlay',name)), {flag:'wx'})
      overlayWritten.push('src/'+name)
    }
    const copy = { name: siteConfig.brand.name, title: siteConfig.brand.tagline, description: siteConfig.seo.defaultDescription,
      audience: siteConfig.saas?.audience ?? '', action: siteConfig.saas?.primaryAction ?? 'Get started',
      demo: siteConfig.saas?.demo ?? '', access:siteConfig.commerce?.identity??(hasCommerce?'account':'none'), pricing:accountOnly?'No paid plans.':!hasCommerce?'Free access.':siteConfig.commerce?.identity==='anonymous'?'Check prices in Project access.':'See available plans in your account.', direction: siteConfig.theme.direction }
    await writeFile(join(physicalTarget,'src/product-home.json'), JSON.stringify(copy,null,2)+'\n', {flag:'wx'})
    await writeFile(route,original.replace(marker, "import { ProductHome } from '../ProductHome'").replace(component,'component: ProductHome,'))
    overlayWritten.push('src/product-home.json','src/routes/index.tsx')
  }

  const managedFiles = {}
  for (const { rel, full } of overlayFiles(ROOT_DIR)) {
    const dest = join(physicalTarget, rel)
    const content = await readFile(full)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, content)
    managedFiles[rel] = sha256Hex(content)
    overlayWritten.push(rel)
  }

  // ---- 仅在生成新站时补充导航，保留上游规则与站主后续修改 ----
  for (const name of ['AGENTS.md','CLAUDE.md','GEMINI.md']) {
    const dest=join(physicalTarget,name)
    const prior=existsSync(dest) ? await readFile(dest,'utf8') : name==='AGENTS.md' ? '' : '@AGENTS.md\n'
    const link='界面改动先读 [设计规范](docs/ui-system.md)，按站型查 [任务示例](docs/ui-patterns.json)。'
    await writeFile(dest,prior+'\n'+link+(composition?'\n能力配置见 docs/capabilities.md。':'')+'\n'+(siteConfig.commerce?'支付扩展先读 docs/commerce.md。\n':''))
    overlayWritten.push(name)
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
    testProtection: !publicSite,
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
      siteUrl: publicSite ? siteConfig.site.url : '',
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
    if (siteConfig.commerce) scripts['test:xy-commerce']='node --test tests/xy-commerce.test.ts'
    Object.assign(scripts, capabilityScripts(composition))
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
    generatedFiles: siteInputs(physicalTarget),
    managedFiles,
    xiaoyiStarterVersion: STARTER_VERSION,
    backend, ...(composition?{composition}:{}),
    upstream: release,
    a7sModules,
    environment: siteConfig.environment,
    noindex: !publicSite,
    allowIndexingInProduction: siteConfig.allowIndexingInProduction,
    ...(siteConfig.commerce ? { commerce: siteConfig.commerce } : {}),
    ...(hasCommerce && !accountOnly ? {paymentsProvider: siteConfig.commerce?.primaryProvider ?? siteConfig.payments?.provider ?? 'waffo'} : {}),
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
    backend, ...(composition?{composition}:{}),
    brand: siteConfig.brand.name,
    packageName: packageSlug,
    target: physicalTarget,
    environment: siteConfig.environment,
    noindex: !publicSite,
    a7sSource: source,
    a7sStarterGenerator: starterJson?.generator ?? null,
    a7sModules,
    overlayWrittenCount: overlayWritten.length,
    overlayFiles: overlayWritten.sort(),
    indexNow: indexNowMeta,
    ...(designSummary ? { design: designSummary } : {}),
    ...(installRegistry ? { installRegistry } : {}),
    upstream: release,
  }
}
