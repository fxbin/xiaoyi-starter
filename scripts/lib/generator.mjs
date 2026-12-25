import { createHash, randomBytes } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  REQUIRED_SITE_SCRIPTS,
  STARTER_NAME,
  STARTER_VERSION,
  UPSTREAM_A7S,
} from './constants.mjs'
import { validateAndNormalizeConfig } from './config-schema.mjs'
import { generateBrandAssets } from './favicon.mjs'
import { suggestInstallRegistry } from './install-source.mjs'
import { loadDirectoryDataset } from './skills-loader.mjs'
import { compileDesignMarkdown } from '../../templates/shared/scripts/design-compiler.mjs'
import { resolveDesignMarkdown } from '../../templates/shared/scripts/design.mjs'
import { isPlaceholderDomain } from '../../templates/shared/src/lib/site-config.ts'

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url))
const SHARED_DIR = join(ROOT_DIR, 'templates', 'shared')
const PAYMENTS_DIR = join(ROOT_DIR, 'templates', 'payments')
const WAFFO_SDK_VERSION = '0.29.0'

async function statIfExists(path) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

function isInsideDir(candidate, parent) {
  const rel = relative(parent, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

const ALLOWED_DOT_DIRS = new Set(['.agents', '.github'])
const UNMANAGED_SHARED_FILES = new Set(['src/styles/design-tokens.css'])

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

async function listTemplateFiles(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true })
  const results = []
  for (const entry of entries) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'dist-live' ||
      entry.name === '.DS_Store' ||
      entry.name === '.git' ||
      (entry.isDirectory() && entry.name.startsWith('.') && !ALLOWED_DOT_DIRS.has(entry.name)) ||
      entry.name.startsWith('.env') ||
      entry.name.startsWith('.dev.vars') ||
      entry.name.endsWith('.secrets.json')
    ) {
      continue
    }
    const rel = prefix ? posix.join(prefix, entry.name) : entry.name
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...(await listTemplateFiles(full, rel)))
    } else if (entry.isFile()) {
      results.push({ rel, full })
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel))
}

function renderSiteReadme({ siteConfig, packageSlug, datasetMeta }) {
  const isLite = siteConfig.template === 'lite'
  const isWiki = siteConfig.template === 'wiki'
  const isSaas = siteConfig.template === 'saas'
  const lines = [
    `# ${siteConfig.brand.name}`,
    '',
    siteConfig.brand.tagline,
    '',
    '> 由 `xiaoyi-starter`（基于 A7s Builder v1.8.0 深度裁剪）生成的独立网站工程。可脱离母工程单独安装、构建、测试与上线。',
    '',
    '## 快速运行',
    '',
    '```sh',
    'pnpm install',
    ...(isSaas
      ? ['pnpm build            # 预览构建（dist/，默认 noindex）', 'pnpm dev:server       # 本地全栈服务（静态站 + /api/* + 非生产模拟支付回调）']
      : ['pnpm dev              # 本地开发预览', 'pnpm build            # 预览构建（dist/，默认 noindex）']),
    'pnpm lint             # Biome 静态检查',
    'pnpm typecheck        # TypeScript 类型检查',
    'pnpm test             # 自动化测试',
    'pnpm security:scan    # A7s 确定性安全与密钥扫描',
    'pnpm budget:check     # 客户端首页闭包 gzip 预算校验',
    'pnpm deploy:check     # 发布前检查（preview 模式）',
    'pnpm preview          # 本地静态预览（端口占用自动顺延）',
    'pnpm brand:assets     # 离线重生成 favicon / 1200×630 PNG OG / Apple 图标 / manifest',
    'pnpm verify:live -- --dry-run  # 生产健康与 IndexNow 校验清单预演',
    'pnpm design:use -- --list --curated  # 查看 11 套离线纯 MIT 设计预设',
    '```',
    '',
    '## 修改品牌与业务的位置',
    '',
    '- 品牌名、域名、主题、SEO、隐私说明、功能开关：`site.config.json`',
    '- 品牌图标与分享图：`public/favicon.svg`、`public/og-card.png`、`public/apple-touch-icon.png`、`public/manifest.webmanifest`（改完配置后跑 `pnpm brand:assets`）',
    '- 样式令牌与主题色：`src/styles/tokens.css`',
  ]

  if (isLite) {
    lines.push(
      '- 目录数据与分类：`src/data/items.json`（字段规范见 `docs/data-schema.md`）',
      '- 死链巡检：`pnpm check:links -- --dry-run`（仅列清单，零外网）；去掉 `--dry-run` 执行真实外链探测',
      '- 可选投稿/纠错入口：在 `site.config.json` 的 `directory.submitUrl` / `directory.reportIssueUrl` 填入 `https://` 或 `mailto:` 地址',
      '- 页面结构与渲染：`src/render/pages.ts`、`src/render/layout.ts`',
      `- 当前数据来源：${datasetMeta.originLabel}`,
    )
  } else if (isWiki) {
    lines.push(
      '- Markdown 知识库文章：`content/articles/*.md`（写作规范见 `docs/content-guide.md`）',
      '- Markdown 编译与双向链接：`src/lib/markdown.ts`、`src/lib/wiki-loader.ts`',
      '- 三栏页面渲染与离线搜索：`src/render/pages.ts`、`src/client/wiki-search.ts`',
    )
  } else if (isSaas) {
    lines.push(
      '- 公开静态页（0 JS）：`src/render/static-pages.ts`（`/`、`/pricing/`、`/privacy/`、`/terms/`）',
      '- 私有工作台与认证界面：`src/components/SaasWorkspaceApp.tsx`（`/login/`、`/app/`，始终 `noindex`）',
      '- API 路由、认证与账本：`src/server/saas-router.ts`、`src/lib/saas/auth.ts`、`src/lib/saas/store.ts`',
      '- 数据库迁移：`migrations/0001_payments.sql`、`migrations/0002_saas_core.sql`（详见 `docs/saas-architecture.md`）',
    )
  } else {
    lines.push(
      '- 文本整理核心逻辑：`src/lib/text-cleaner.ts`',
      '- 工具交互界面：`src/components/TextCleanerApp.tsx`',
      '- 静态首屏与隐私/404 页：`src/render/static-pages.ts`',
    )
  }

  lines.push(
    '',
    '## CI、正式构建、部署与 IndexNow',
    '',
    '已内置 [.github/workflows/ci.yml](.github/workflows/ci.yml)（推送/PR 自动执行静态检查、测试、安全扫描、构建与预算校验）。正式构建、安全头、IndexNow 与回滚见 [docs/deployment.md](docs/deployment.md)。',
    '',
    '## 版本来源与升级',
    '',
    `- 包名：\`${packageSlug}\``,
    `- 生成器：\`${STARTER_NAME}@${STARTER_VERSION}\``,
    `- 上游基线：A7s Builder \`${UPSTREAM_A7S.tag}\`（\`${UPSTREAM_A7S.commit}\`，\`${UPSTREAM_A7S.mode}\`）`,
    '- 共享层增量同步：`starter.json` 已记录 `managedFiles` SHA-256 基线。母工程更新后，可在母工程运行 `pnpm sync:plan --target <本站目录>` 查看可安全快进的共享文件，不会覆盖本站已修改的文件。',
    '',
  )

  return lines.join('\n')
}

function renderSiteAgentsMd({ siteConfig }) {
  const labelMap = {
    lite: 'Lite 内容/目录站',
    wiki: 'Wiki Markdown 知识库站',
    tool: 'Tool 纯浏览器工具站',
    saas: 'SaaS 全栈工作台站',
  }
  const privacyLine =
    siteConfig.template === 'saas'
      ? '- 隐私与计费底线：广告与第三方统计默认关闭；`/login/`、`/app/`、`/api/` 始终禁止收录；四态支付渠道严格隔离，只有 `live_customer` 计入客户收入；密钥仅放 `.dev.vars` 或平台 Secrets。'
      : '- 隐私底线：登录、支付、AI、广告、第三方统计默认关闭；用户文本不上传、不写日志、不进统计事件。'
  return `# AGENTS.md — ${siteConfig.brand.name}

本项目是独立的 **${labelMap[siteConfig.template] ?? siteConfig.template}**，由 \`xiaoyi-starter\` 基于 A7s Builder v1.8.0（\`${UPSTREAM_A7S.commit}\`）深度裁剪生成。

- 集中配置：\`site.config.json\`（修改品牌、域名、主题、SEO、开关优先改这里）。
- 预览与生产隔离：\`pnpm build\` 输出 \`dist/\`（强制 \`noindex\`）；\`pnpm build:live\` 输出 \`dist-live/\` 并拒绝占位域名。
${privacyLine}
- 内部文档隔离：内部调研与运营复盘文档请放在 \`docs/internal/\`（已加入 \`.gitignore\`，不提交进 Git，不进入构建产物）。
- 验证门禁：改动后执行 \`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm deploy:check\`。
- 云端操作边界：未经授权不得部署、绑域名、连接真实支付或提交 IndexNow。
`
}

function renderSitePackageJson({ packageSlug, template, templatePkg, payments }) {
  const dependencies = {
    ...(templatePkg.dependencies ?? {}),
    ...(payments?.provider === 'waffo' ? { '@waffo/pancake-ts': WAFFO_SDK_VERSION } : {}),
  }
  const paymentScripts = payments
    ? {
        'payment:simulate': 'node scripts/simulate-payment.mjs',
        ...(payments.provider === 'waffo' ? { 'waffo:setup': 'node scripts/setup-waffo.mjs' } : {}),
      }
    : {}
  return JSON.stringify(
    {
      name: packageSlug,
      private: true,
      version: '0.1.0',
      license: 'MIT',
      type: 'module',
      engines: {
        node: '>=24.0.0',
      },
      scripts: {
        ...templatePkg.scripts,
        ...REQUIRED_SITE_SCRIPTS,
        ...paymentScripts,
      },
      ...(Object.keys(dependencies).length > 0 ? { dependencies } : {}),
      devDependencies: templatePkg.devDependencies,
      metadata: {
        template,
        generatedBy: `${STARTER_NAME}@${STARTER_VERSION}`,
        ...(payments ? { paymentsProvider: payments.provider } : {}),
      },
    },
    null,
    2,
  ) + '\n'
}

export async function planOrCreateSite({
  template,
  configPath,
  targetPath,
  plan = false,
  dataPath = null,
  sampleOnly = false,
  designSlug = null,
  localesOverride = null,
  withPayments = null,
}) {
  if (!configPath) throw new Error('Missing required flag: --config <path>')
  if (!targetPath) throw new Error('Missing required flag: --target <path>')

  const resolvedConfigPath = resolve(configPath)
  const resolvedTarget = resolve(targetPath)
  const realRoot = await realpath(ROOT_DIR)

  if (isInsideDir(resolvedTarget, realRoot)) {
    throw new Error(
      `Refusing to generate a site inside the starter repository (${resolvedTarget}). Choose an external directory such as ../xiaoyi-starter-verify/my-site.`,
    )
  }

  const targetStat = await statIfExists(resolvedTarget)
  if (targetStat) {
    if (targetStat.isSymbolicLink()) {
      throw new Error(`Refusing symbolic link target: ${resolvedTarget}`)
    }
    if (!targetStat.isDirectory()) {
      throw new Error(`Target path exists and is not a directory: ${resolvedTarget}`)
    }
    const existingEntries = (await readdir(resolvedTarget)).filter((name) => name !== '.DS_Store')
    if (existingEntries.length > 0) {
      throw new Error(
        `Refusing to write into non-empty target directory: ${resolvedTarget} (${existingEntries.length} existing item${existingEntries.length === 1 ? '' : 's'}). Existing files were preserved untouched.`,
      )
    }
  }

  const rawConfig = JSON.parse(await readFile(resolvedConfigPath, 'utf8'))
  const { template: resolvedTemplate, packageSlug, siteConfig, localDataPath } =
    validateAndNormalizeConfig(rawConfig, template, { withPayments, localesOverride })

  const templateDir = join(ROOT_DIR, 'templates', resolvedTemplate)
  const templatePkgPath = join(templateDir, 'template.package.json')
  const templatePkg = JSON.parse(await readFile(templatePkgPath, 'utf8'))

  const outputs = new Map()

  // 1. Copy shared template files first and record baseline SHA-256 hashes for sync:plan
  const managedFiles = {}
  for (const file of await listTemplateFiles(SHARED_DIR)) {
    const content = await readFile(file.full)
    outputs.set(file.rel, content)
    if (!UNMANAGED_SHARED_FILES.has(file.rel)) {
      managedFiles[file.rel] = sha256Hex(content)
    }
  }

  // 1b. For SaaS template, reuse Base UI primitives & cn helper from Tool template (zero duplication)
  if (resolvedTemplate === 'saas') {
    const toolSrcDir = join(ROOT_DIR, 'templates', 'tool', 'src')
    const sharedUiFiles = [
      'lib/cn.ts',
      'components/patterns/EmptyState.tsx',
    ]
    for (const rel of sharedUiFiles) {
      outputs.set(`src/${rel}`, await readFile(join(toolSrcDir, rel)))
    }
    const uiDir = join(toolSrcDir, 'components', 'ui')
    for (const file of await listTemplateFiles(uiDir)) {
      outputs.set(`src/components/ui/${file.rel}`, await readFile(file.full))
    }
  }

  // 2. Overlay template-specific files (skip template.package.json; map template.biome.json -> biome.json)
  for (const file of await listTemplateFiles(templateDir)) {
    if (file.rel === 'template.package.json') continue
    const targetRel = file.rel === 'template.biome.json' ? 'biome.json' : file.rel
    outputs.set(targetRel, await readFile(file.full))
  }

  // 2b. Optional opt-in payment kit (Waffo Pancake default, Dodo Payments alternative)
  if (siteConfig.features.payments && siteConfig.payments) {
    for (const file of await listTemplateFiles(PAYMENTS_DIR)) {
      if (
        siteConfig.payments.provider !== 'waffo' &&
        (file.rel === 'scripts/setup-waffo.mjs' || file.rel === 'src/lib/payments/waffo.ts')
      ) {
        continue
      }
      outputs.set(file.rel, await readFile(file.full))
    }
    // Always preserve .dev.vars.example even though .dev.vars* is skipped in normal template walks
    const devVarsExample = join(PAYMENTS_DIR, '.dev.vars.example')
    outputs.set('.dev.vars.example', await readFile(devVarsExample))
  }

  // 3. Load dataset for Lite template
  let datasetMeta = null
  if (resolvedTemplate === 'lite') {
    const dataset = loadDirectoryDataset({
      explicitDataPath: dataPath ?? localDataPath,
      sampleOnly,
    })
    datasetMeta = {
      count: dataset.count,
      isSampleDataset: dataset.isSampleDataset,
      originLabel: dataset.originLabel,
      asOf: dataset.asOf,
    }
    outputs.set('src/data/items.json', Buffer.from(JSON.stringify(dataset, null, 2) + '\n', 'utf8'))
  }

  // 3b. Optional DESIGN.md compilation (--design <slug> or config theme.designSlug)
  let designSummary = null
  const requestedDesign = (designSlug?.trim() || siteConfig.theme.designSlug || '').trim()
  if (requestedDesign) {
    const resolvedDesign = await resolveDesignMarkdown(requestedDesign, {
      offline: false,
      preferCurated: true,
    })
    const compiledDesign = compileDesignMarkdown(resolvedDesign.markdown, {
      slug: requestedDesign,
      presetId: 'design-md',
    })
    siteConfig.theme = {
      preset: 'design-md',
      designSlug: requestedDesign,
      mode: siteConfig.theme.mode || compiledDesign.defaultMode,
    }
    outputs.set('DESIGN.md', Buffer.from(resolvedDesign.markdown, 'utf8'))
    outputs.set('src/styles/design-tokens.css', Buffer.from(compiledDesign.css, 'utf8'))
    designSummary = {
      slug: requestedDesign,
      name: resolvedDesign.entry.name,
      source: resolvedDesign.source,
      radius: `${compiledDesign.radius}px`,
      mode: siteConfig.theme.mode,
      audit: compiledDesign.audit,
    }
  }

  // 4. Generate clean-room metadata, config, brand assets, README, AGENTS, .gitignore
  const starterMeta = {
    generator: STARTER_NAME,
    xiaoyiStarterVersion: STARTER_VERSION,
    template: resolvedTemplate,
    name: packageSlug,
    upstream: UPSTREAM_A7S,
    createdFromConfigTemplate: resolvedTemplate,
    managedFiles: Object.fromEntries(
      Object.entries(managedFiles).sort(([a], [b]) => a.localeCompare(b)),
    ),
  }

  outputs.set('starter.json', Buffer.from(JSON.stringify(starterMeta, null, 2) + '\n', 'utf8'))
  outputs.set('site.config.json', Buffer.from(JSON.stringify(siteConfig, null, 2) + '\n', 'utf8'))
  outputs.set('package.json', Buffer.from(renderSitePackageJson({ packageSlug, template: resolvedTemplate, templatePkg, payments: siteConfig.payments }), 'utf8'))
  const brandAssets = generateBrandAssets(siteConfig)
  for (const [assetName, content] of Object.entries(brandAssets)) {
    outputs.set(`public/${assetName}`, content)
  }

  // Auto-generate a unique 32-hex IndexNow verification key file strictly for public production sites
  const shouldEmitIndexNowKey =
    siteConfig.environment === 'production' &&
    !siteConfig.noindex &&
    siteConfig.allowIndexingInProduction &&
    !isPlaceholderDomain(siteConfig.site.url) &&
    siteConfig.seo.indexNow.enabled
  let indexNowMeta = { enabled: false, keyFile: null }
  if (shouldEmitIndexNowKey) {
    if (plan) {
      const placeholderRel = 'public/<32-hex-generated-on-create>.txt'
      outputs.set(placeholderRel, Buffer.from('', 'utf8'))
      indexNowMeta = { enabled: true, keyFile: placeholderRel }
    } else {
      const key = randomBytes(16).toString('hex')
      const keyRel = `public/${key}.txt`
      outputs.set(keyRel, Buffer.from(key, 'utf8'))
      indexNowMeta = { enabled: true, keyFile: keyRel }
    }
  }
  outputs.set('README.md', Buffer.from(renderSiteReadme({ siteConfig, packageSlug, datasetMeta }), 'utf8'))
  outputs.set('AGENTS.md', Buffer.from(renderSiteAgentsMd({ siteConfig }), 'utf8'))
  outputs.set(
    '.gitignore',
    Buffer.from(
      'node_modules/\ndist/\ndist-live/\n.cloudflare/\n.dev.vars\n.dev.vars.*\n.env\n.env.*\n*.secrets.json\n.DS_Store\ndocs/internal/\n',
      'utf8',
    ),
  )

  const fileList = [...outputs.keys()].sort()

  const installRegistry = suggestInstallRegistry({ target: resolvedTarget })

  if (plan) {
    return {
      mode: 'plan',
      template: resolvedTemplate,
      brand: siteConfig.brand.name,
      packageName: packageSlug,
      target: resolvedTarget,
      environment: siteConfig.environment,
      noindex: siteConfig.noindex,
      wouldWriteCount: fileList.length,
      files: fileList,
      dataset: datasetMeta,
      indexNow: indexNowMeta,
      ...(designSummary ? { design: designSummary } : {}),
      ...(installRegistry ? { installRegistry } : {}),
      upstream: UPSTREAM_A7S,
    }
  }

  // Real write phase: create directory & write exclusively (flag: 'wx')
  await mkdir(resolvedTarget, { recursive: true })
  const physicalTarget = await realpath(resolvedTarget)
  if (isInsideDir(physicalTarget, realRoot)) {
    throw new Error('Resolved target directory points inside the starter repository.')
  }

  let written = 0
  for (const rel of fileList) {
    const dest = join(physicalTarget, rel)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, outputs.get(rel), { flag: 'wx' })
    written++
  }

  return {
    mode: 'create',
    template: resolvedTemplate,
    brand: siteConfig.brand.name,
    packageName: packageSlug,
    target: physicalTarget,
    environment: siteConfig.environment,
    noindex: siteConfig.noindex,
    writtenCount: written,
    dataset: datasetMeta,
    indexNow: indexNowMeta,
    ...(designSummary ? { design: designSummary } : {}),
    ...(installRegistry ? { installRegistry } : {}),
    upstream: UPSTREAM_A7S,
  }
}
