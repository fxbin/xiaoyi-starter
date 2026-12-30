/**
 * [INPUT]: 读取站点配置、模板文件与依赖锁。
 * [OUTPUT]: 生成本机预览与独立验收说明。提供 planOrCreateSite，生成独立站点和初始文件基线，或仅预演。
 * [POS]: 按能力图生成前端、服务和验收命令，注入创作工具、轻量应用、游戏图鉴、农场日历、内容广告、一次性工具交付或 SaaS 编排。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { isSiteInput, siteInputs } from '../../templates/shared/scripts/ux-evidence.mjs'
import { commercialFiles, isInsideDir, listTemplateFiles, sha256Hex, UNMANAGED_SHARED_FILES } from './template-files.mjs'
import { randomBytes } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { capabilityOutputs, capabilityScripts } from './assemble.mjs'
import { planOrCreateA7sSaasSite } from './a7s-saas.mjs'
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

// 在创建目录前解析已有祖先，避免经父目录别名写回母工程。
async function physicalDestination(target) {
  let parent = target
  const missing = []
  while (!(await statIfExists(parent))) {
    missing.unshift(basename(parent))
    parent = dirname(parent)
  }
  return join(await realpath(parent), ...missing)
}

function renderSiteReadme({ siteConfig, packageSlug, datasetMeta }) {
  const isLite = siteConfig.template === 'lite'
  const isWiki = siteConfig.template === 'wiki'
  const lines = [
    `# ${siteConfig.brand.name}`,
    '',
    siteConfig.brand.tagline,
    '',
    '> 由 `xiaoyi-starter`（基于 A7s Builder v1.8.0 深度裁剪）生成的独立网站工程。可脱离母工程单独安装、构建、测试与上线。',
    '',
    '## Local preview · 本机预览',
    '',
    'Use Node.js 24+ and pnpm 10+. Run these commands in this directory. Open the local URL printed by the last command.',
    '准备 Node.js 24+ 和 pnpm 10+。在本站根目录执行以下命令，打开终端打印的本地网址。',
    '',
    '```sh',
    'pnpm install --frozen-lockfile',
    'pnpm build',
    'pnpm preview',
    '```',
    '',
    'Stop the server with Ctrl+C before running checks. Preview uses noindex. It does not deploy your site.',
    '按 Ctrl+C 停止预览再运行检查。预览使用 noindex，不会部署站点。',
    '',
    '## Checks · 本机检查',
    '',
    'Install Chrome for browser checks. Run the following before release. 浏览器检查需要 Chrome。',
    '',
    '```sh',
    ...(siteConfig.composition?.backend === 'commerce-server' ? ['pnpm capabilities:install'] : []),
    siteConfig.composition ? 'pnpm verify:capabilities' : 'pnpm verify:local',
    '```',
    '',
    ...(siteConfig.composition ? ['See [capabilities](docs/capabilities.md) for backend dependencies and browser setup.', ''] : []),
    ...(siteConfig.commerce ? ['The static preview cannot process payments. Check the [separate Commerce server](commerce-server/docs/commerce.md) before configuring routes.', ''] : []),
    '## 常用命令（按需单独运行）',
    '',
    '```sh',
    'pnpm dev              # 开发预览，用 Ctrl+C 停止',
    'pnpm build            # 预览构建（dist/，默认 noindex）',
    'pnpm lint             # Biome 静态检查',
    'pnpm typecheck        # TypeScript 类型检查',
    'pnpm test             # 自动化测试',
    'pnpm security:scan    # A7s 确定性安全与密钥扫描',
    'pnpm budget:check     # 客户端首页闭包 gzip 预算校验',
    'pnpm launch:check     # 本机构建、付款交付、广告位置与统计检查',
    'pnpm ux:check         # Chrome 六档视口和任务检查。创作站使用 tests/primary.mjs',
    '# 也可用 pnpm verify:local 串行执行静态检查、测试、构建、体积、安全及浏览器验收',
    '# 设计方向和上线边界见 docs/experience.md',
    ...(siteConfig.template === 'tool' && siteConfig.payments?.provider === 'waffo'
      ? ['pnpm payment:preview  # 构建后本机模拟一次性购买，见 docs/one-time.md'] : []),
    ...(siteConfig.ads ? ['# 广告接入和同意信号见 docs/ads.md'] : []),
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
      '- 本机审核：在母工程运行 `pnpm directory:studio --target <本站目录>`。草稿不进入静态站。',
      '- 目录数据与分类：`src/data/items.json`（字段规范见 `docs/data-schema.md`）',
      '- 死链巡检：`pnpm check:links -- --dry-run`（仅列清单，零外网）；去掉 `--dry-run` 执行真实外链探测',
      '- 可选投稿/纠错入口：在 `site.config.json` 的 `directory.submitUrl` / `directory.reportIssueUrl` 填入 `https://` 或 `mailto:` 地址',
      '- 页面结构与渲染：`src/render/pages.ts`、`src/render/layout.ts`',
      `- 当前数据来源：${datasetMeta.originLabel}`,
    )
  } else if (isWiki) {
    if(siteConfig.wiki?.profile) lines.push(`- 行业样稿和数据校验见 [维护指南](docs/${siteConfig.wiki.profile}-wiki.md)。`)
    lines.push(
      '- Markdown 知识库文章：`content/articles/*.md`（写作规范见 `docs/content-guide.md`）',
      '- Markdown 编译与双向链接：`src/lib/markdown.ts`、`src/lib/wiki-loader.ts`',
      '- 三栏页面渲染与离线搜索：`src/render/pages.ts`、`src/client/wiki-search.ts`',
    )
  } else if (siteConfig.studio) {
    lines.push('- 作品配置在 `site.config.json` 的 `studio`。入口在 `src/main.tsx`。任务验收在 `tests/primary.mjs`。')
    if(siteConfig.template==='app') lines.push('- 使用 `pnpm dev` 启动本机 SQLite。部署前阅读 `docs/app.md`。静态资源不能单独完成分享。')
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
    '正式交付时先运行 `pnpm release:prepare` 和 `pnpm release:check`。只读核对远端，不推送。部署后运行 `pnpm verify:live` 核对版本。',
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
    app: 'App 匿名创作与分享站',
  }
  const privacyLine = siteConfig.template==='app' ? '- 点击建链才保存。禁止记录正文、收件凭证或管理密钥。见 docs/app.md。' : siteConfig.features.payments || siteConfig.features.ads
    ? '- 仅开启本站配置的变现能力。广告须取得许可，支付密钥只放受限配置。'
    : '- 登录、支付、AI、广告和第三方统计默认关闭。用户文本不上传、不写日志、不进统计事件。'
  return `# AGENTS.md — ${siteConfig.brand.name}

本项目是独立的 **${labelMap[siteConfig.template] ?? siteConfig.template}**，由 \`xiaoyi-starter\` 基于 A7s Builder v1.8.0（\`${UPSTREAM_A7S.commit}\`）深度裁剪生成。

- 界面改动先读 [设计规范](docs/ui-system.md)，按站型查 [任务示例](docs/ui-patterns.json)。
${siteConfig.wiki?.profile ? `- 游戏资料按 docs/${siteConfig.wiki.profile}-wiki.md 更换样稿，核对版本、来源和计算规则。` : ''}
- 集中配置：\`site.config.json\`（修改品牌、域名、主题、SEO、开关优先改这里）。
- 预览与生产隔离：\`pnpm build\` 输出 \`dist/\`（强制 \`noindex\`）；\`pnpm build:live\` 输出 \`dist-live/\` 并拒绝占位域名。
${privacyLine}
- 内部文档隔离：内部调研与运营复盘文档请放在 \`docs/internal/\`（已加入 \`.gitignore\`，不提交进 Git，不进入构建产物）。
- 验证门禁：改动后执行 \`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm deploy:check\`。
- 云端操作边界：未经授权不得部署、绑域名、连接真实支付或提交 IndexNow。
`
}

function renderSitePackageJson({ packageSlug, template, templatePkg, payments, ads, composition }) {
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
  const oneTime = template === 'tool' && payments?.provider === 'waffo'
  const scripts = { ...templatePkg.scripts, ...REQUIRED_SITE_SCRIPTS, ...paymentScripts }
  if (template==='app'){
    scripts.dev='pnpm build && pnpm preview'
    scripts.lint+=' server'
    scripts.preview='node scripts/preview.mjs --dir dist --app'
    scripts['preview:live']='node scripts/preview.mjs --dir dist-live --mode live --app'
  }
  if (oneTime || ads) {
    const hook = oneTime ? 'one-time' : 'ads'
    scripts.build += ' && node scripts/' + hook + '.mjs'
    scripts['build:live'] += ' && node scripts/' + hook + '.mjs --live'
    if (oneTime) scripts['payment:preview'] = 'node scripts/preview.mjs --dir dist --local-payments'
  }
  Object.assign(scripts, capabilityScripts(composition))
  scripts.build += ' && node scripts/operations.mjs build'
  scripts['build:live'] += ' && node scripts/operations.mjs build --live'
  scripts['deploy:check:live'] += ' && node scripts/operations.mjs launch --live'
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
      scripts,
      ...(Object.keys(dependencies).length > 0 ? { dependencies } : {}),
      devDependencies: { ...templatePkg.devDependencies, playwright: '1.62.0' },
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
  preset=null,
  template,
  configPath,
  targetPath,
  plan = false,
  dataPath = null,
  sampleOnly = false,
  designSlug = null,
  localesOverride = null,
  withPayments = null,
  withAds = null,
  a7sSource = null,
  a7sModules = null,
}) {
  if (!configPath) throw new Error('Missing required flag: --config <path>')
  if (!targetPath) throw new Error('Missing required flag: --target <path>')

  const resolvedConfigPath = resolve(configPath)
  const resolvedTarget = resolve(targetPath)
  const realRoot = await realpath(ROOT_DIR)

  if (isInsideDir(resolvedTarget, realRoot) || isInsideDir(await physicalDestination(resolvedTarget), realRoot)) {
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
    validateAndNormalizeConfig(rawConfig, template, {
      preset,
      withPayments,
      withAds,
      localesOverride,
      a7sModulesOverride: a7sModules,
    })

  if (dataPath !== null) {
    if (sampleOnly) throw new Error('Choose either --data or --sample-only.')
    if (resolvedTemplate !== 'lite') throw new Error('--data is only supported by the lite template.')
    if (!dataPath.trim()) throw new Error('Expected a JSON file path after --data.')
  }

  // Scheme A: Delegate full-stack SaaS directly to pinned official A7s Builder v1.8.0 (modules/commerce)
  // and apply only an additive, upgrade-safe XiaoYi Overlay.
  if (resolvedTemplate === 'saas') {
    return planOrCreateA7sSaasSite({
      siteConfig,
      packageSlug,
      targetPath: resolvedTarget,
      plan,
      designSlug,
      a7sSource,
    })
  }

  // 轻量站保留原有前端构建。完整账本随站交付，独立冻结安装。
  const composition=siteConfig.composition
  const server = siteConfig.commerce || composition?.backend==='commerce-server' ? {
    siteConfig: { ...siteConfig, composition:undefined, capabilityServer:Boolean(composition), accountOnly:composition?.access==='account', template:'saas', seo:{ ...siteConfig.seo,indexNow:{enabled:false} },
      theme:{ ...siteConfig.theme, preset:'vercel', designSlug:null } },
    packageSlug: 'commerce-server', targetPath: join(resolvedTarget,'commerce-server'), a7sSource,
  } : null
  const backendPlan = server ? await planOrCreateA7sSaasSite({...server,plan:true}) : null
  const templateDir = join(ROOT_DIR, 'templates', siteConfig.studio ? 'tool' : resolvedTemplate)
  const templatePkgPath = join(templateDir, 'template.package.json')
  const templatePkg = JSON.parse(await readFile(templatePkgPath, 'utf8'))

  const outputs = await capabilityOutputs(composition,plan)

  // 1. Copy shared template files first and record baseline SHA-256 hashes for sync:plan
  const managedFiles = {}
  for (const file of await listTemplateFiles(SHARED_DIR)) {
    const content = await readFile(file.full)
    outputs.set(file.rel, content)
    if (!UNMANAGED_SHARED_FILES.has(file.rel)) {
      managedFiles[file.rel] = sha256Hex(content)
    }
  }

  const wikiProfile = siteConfig.template === 'wiki' && siteConfig.wiki?.profile
  // 2. Overlay template-specific files (skip template.package.json; map template.biome.json -> biome.json)
  for (const file of await listTemplateFiles(templateDir)) {
    if (file.rel === 'template.package.json') continue
    if (siteConfig.studio && !['template.biome.json','tsconfig.json','vite.config.ts','scripts/build-site.mjs'].includes(file.rel)) continue
    if (wikiProfile && file.rel.startsWith('content/articles/')) continue
    const targetRel = file.rel === 'template.biome.json' ? 'biome.json' : file.rel
    outputs.set(targetRel, await readFile(file.full))
  }

  if(siteConfig.studio){
    for(const layer of ['studio',resolvedTemplate==='app'?'app':'tool-image']){
      for(const file of await listTemplateFiles(join(ROOT_DIR,'templates',layer))) outputs.set(file.rel,await readFile(file.full))
    }
  }

  // ---- 只有游戏站使用行业样稿与行业组件。内容归站主维护 ----
  if (wikiProfile) {
    for (const file of await listTemplateFiles(join(ROOT_DIR,'templates','wiki-'+wikiProfile))) {
      outputs.set(file.rel,await readFile(file.full))
    }
  }

  const { modules: extras, files } = await commercialFiles(ROOT_DIR, siteConfig)
  for (const file of files) {
    const content = await readFile(file.full)
    outputs.set(file.rel, content)
    if (!file.manual) managedFiles[file.rel] = sha256Hex(content)
  }
  if (extras.includes('payments')) {
    outputs.set('.dev.vars.example', await readFile(join(PAYMENTS_DIR, '.dev.vars.example')))
  }

  if(resolvedTemplate==='app'){
    const worker={name:packageSlug,main:'server/worker.mjs',compatibility_date:'2026-01-01',workers_dev:false,
      assets:{directory:'./dist-live',binding:'ASSETS',run_worker_first:['/api/works','/api/works/*']},
      d1_databases:[{binding:'DB',database_name:packageSlug+'-test',database_id:'REPLACE_WITH_TEST_DATABASE_ID',migrations_dir:'migrations'}],
      vars:{APP_ORIGIN:''}}
    outputs.set('wrangler.example.jsonc',Buffer.from(JSON.stringify(worker,null,2)+'\n'))
  }

  if (extras.includes('one-time')) {
    const worker = {
      name: packageSlug, main: 'src/server/pass-worker.ts', compatibility_date: '2026-12-01',
      compatibility_flags: ['nodejs_compat'], workers_dev: false,
      assets: { directory: './dist', binding: 'ASSETS', run_worker_first: ['/api/*'] },
      d1_databases: [{ binding: 'DB', database_name: packageSlug + '-test', database_id: 'REPLACE_WITH_TEST_DATABASE_ID', migrations_dir: 'migrations' }],
      vars: { WAFFO_ENV: 'test', PAYMENT_CHANNEL: 'sandbox', PAYMENT_ORIGIN: '' },
    }
    outputs.set('wrangler.example.jsonc', Buffer.from(JSON.stringify(worker, null, 2) + '\n'))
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
      ...siteConfig.theme,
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
    moduleVersions: Object.fromEntries(extras.map(name => [name, STARTER_VERSION])),
    managedFiles: Object.fromEntries(
      Object.entries(managedFiles).sort(([a], [b]) => a.localeCompare(b)),
    ),
  }

  outputs.set('site.config.json', Buffer.from(JSON.stringify(siteConfig, null, 2) + '\n', 'utf8'))
  outputs.set('package.json', Buffer.from(renderSitePackageJson({ packageSlug, template: resolvedTemplate, templatePkg, composition, payments: siteConfig.payments, ads: siteConfig.ads }), 'utf8'))
  // Lite 与 Wiki 共享依赖。只有 Waffo 启用额外 SDK。
  const family = ['tool','app'].includes(resolvedTemplate) ? 'tool' : 'lite'
  const variant = siteConfig.payments?.provider === 'waffo' ? 'waffo' : 'plain'
  outputs.set('pnpm-lock.yaml', await readFile(join(ROOT_DIR, 'scripts', 'locks', `${family}-${variant}.yaml`)))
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
  for (const name of ['CLAUDE.md','GEMINI.md']) {
    outputs.set(name,Buffer.from('@AGENTS.md\n\n界面改动先读 [设计规范](docs/ui-system.md)。\n'))
  }
  outputs.set(
    '.gitignore',
    Buffer.from(
      'node_modules/\ndist/\ndist-live/\n.cloudflare/\n.dev.vars\n.dev.vars.*\n.env\n.env.*\n*.secrets.json\n.DS_Store\n.local-data/\n.wrangler/\ndocs/internal/\n',
      'utf8',
    ),
  )

  if (server) {
    starterMeta.commerceServer='commerce-server'
    outputs.set('.gitignore',Buffer.from(outputs.get('.gitignore').toString()+'commerce-server/.dev.vars*\n!commerce-server/.dev.vars.example\ncommerce-server/.env*\n'))
    if(siteConfig.commerce) for (const name of ['AGENTS.md','README.md']) {
      outputs.set(name,Buffer.from(outputs.get(name).toString()+'\n完整支付后端见 [Commerce](commerce-server/docs/commerce.md)。须独立安装并配置同源路由。\n'))
    }
  }
  if (composition) {
    starterMeta.composition=composition
    for (const name of ['AGENTS.md','README.md']) {
      outputs.set(name,Buffer.from(outputs.get(name).toString()+'\n能力清单见 capabilities.json。按 [接入指南](docs/capabilities.md) 执行 pnpm verify:capabilities。\n'))
    }
  }
  starterMeta.generatedFiles=Object.fromEntries([...outputs]
    .filter(([key])=>isSiteInput(key))
    .map(([key,content])=>[key,sha256Hex(content)]))
  outputs.set('starter.json', Buffer.from(JSON.stringify(starterMeta, null, 2) + '\n', 'utf8'))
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
      ...(composition ? { composition } : {}),
      ...(server ? {commerceServer: backendPlan} : {}),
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

  const commerceServer = server ? await planOrCreateA7sSaasSite({...server,plan:false}) : null
  if (server) {
    for (const [key,hash] of Object.entries(siteInputs(server.targetPath))) {
      starterMeta.generatedFiles['commerce-server/'+key]=hash
    }
    outputs.set('starter.json',Buffer.from(JSON.stringify(starterMeta,null,2)+'\n'))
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
    ...(composition ? { composition } : {}),
    ...(server ? {commerceServer} : {}),
    writtenCount: written,
    dataset: datasetMeta,
    indexNow: indexNowMeta,
    ...(designSummary ? { design: designSummary } : {}),
    ...(installRegistry ? { installRegistry } : {}),
    upstream: UPSTREAM_A7S,
  }
}
