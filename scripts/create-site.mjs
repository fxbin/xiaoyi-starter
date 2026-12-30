#!/usr/bin/env node
/**
 * [INPUT]: 读取建站参数、显式目录数据路径与生成器结果。
 * [OUTPUT]: 输出 JSON 清单，并在终端末尾显示预览与验收步骤。
 * [POS]: App 与其他站型共用 CLI。入口 将广告和支付选项独立传给生成器。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
/**
 * XiaoYi Starter CLI entry.
 * Usage:
 *   pnpm create:site --template lite --config examples/directory.json --target ../demo-directory --plan
 *   pnpm create:site --template lite --config examples/directory.json --design designbookmark --target ../demo-directory
 *   pnpm create:site --template wiki --config examples/wiki.json --design designbookmark --target ../demo-wiki
 *   pnpm create:site --template tool --config examples/text-tool.json --design vercel --target ../demo-tool
 *   pnpm create:site --template saas --config examples/saas-app.json --design vercel --target ../demo-saas
 */
import { parseArgs } from 'node:util'
import { ensureSupportedNodeVersion } from './lib/node-version-guard.mjs'
import { planOrCreateSite } from './lib/generator.mjs'

function printHelp() {
  console.log(
    [
      'XiaoYi Starter — generate a standalone Lite directory, Wiki knowledge base, Tool utility, shareable App, or SaaS web app.',
      '',
      'Usage:',
      '  pnpm create:site [--template <type> | --preset <type>] --config <path> --target <path> [--design <slug>] [--locales <csv>] [--with-ads <adsense|adsterra>] [--with-payments <waffo|dodo|stripe>] [--a7s-modules <csv>] [--a7s-source <path>] [--plan] [--data <path>] [--sample-only]',
      '',
      'Options:',
      '  --preset <lite|wiki|tool|app|saas>    Select a capability preset. Must agree with the site JSON.',
      '  --template <lite|wiki|tool|app|saas>  Template to scaffold (saas delegates to pinned A7s Builder v1.8.0 Commerce)',
      '  --config <path>                   Site JSON with template or preset + capabilities',
      '  --target <path>                   Empty or non-existent directory outside this repo',
      '  --design <slug>                   Optional MIT DESIGN.md slug (11 offline curated incl. designbookmark, vercel, apple, claude, ibm...)',
      '  --locales <csv>                   Optional comma-separated BCP 47 locales (e.g. en,zh-CN,ja)',
      '  --with-ads <provider>             Optional content ads (wiki/lite only): adsense or adsterra',
      '  --with-payments <provider>        Opt-in payment kit for lite/wiki/tool (waffo|dodo) or default guide for saas (waffo|dodo|stripe)',
      '  --a7s-modules <csv>               A7s Builder modules for --template saas (default: commerce)',
      '  --a7s-source <path>               Optional local A7s Builder v1.8.0 checkout (else pinned cache/clone)',
      '  --plan                       Dry-run only (lists files and checks config without writing)',
      '  --data <path>           Lite JSON only. Cannot combine with --sample-only.',
      '  --sample-only           Force built-in 6-entry sample dataset for Lite template',
      '  -h, --help              Show this help message',
    ].join('\n'),
  )
}

async function main() {
  ensureSupportedNodeVersion()
  const rawArgs = process.argv.slice(2).filter((arg, i) => !(i === 0 && arg === '--'))
  const { values } = parseArgs({
    args: rawArgs,
    options: {
      template: { type: 'string' },
      preset: { type: 'string' },
      config: { type: 'string' },
      target: { type: 'string' },
      design: { type: 'string' },
      locales: { type: 'string' },
      'with-ads': { type: 'string' },
      'with-payments': { type: 'string' },
      'a7s-source': { type: 'string' },
      'a7s-modules': { type: 'string' },
      data: { type: 'string' },
      plan: { type: 'boolean', default: false },
      'sample-only': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })

  if (values.help) {
    printHelp()
    return
  }

  const result = await planOrCreateSite({
    template: values.template,
    preset: values.preset,
    configPath: values.config,
    targetPath: values.target,
    plan: Boolean(values.plan),
    dataPath: values.data ?? null,
    sampleOnly: Boolean(values['sample-only']),
    designSlug: values.design ?? null,
    localesOverride: values.locales ?? null,
    withAds: values['with-ads'] ?? null,
    withPayments: values['with-payments'] ?? null,
    a7sSource: values['a7s-source'] ?? null,
    a7sModules: values['a7s-modules'] ?? null,
  })

  if (result.mode === 'plan') {
    const count = result.wouldWriteCount ?? result.wouldWriteOverlayCount ?? 0
    console.error(
      `[plan] ${result.template} · "${result.brand}" → ${result.target} (${count} ${result.backend ? 'overlay ' : ''}files, zero writes performed)`,
    )
    if (result.planScope === 'overlay-only') {
      console.error('[plan] A7s not cached. Overlay only. Supply --a7s-source for full upstream validation.')
    }
    if (result.design) {
      const label = result.design.name ? `${result.design.name} (${result.design.slug}, ` : `${result.design.slug} (`
      const radius = result.design.radius ? `, radius ${result.design.radius}` : ''
      console.error(`[plan] design: ${label}${result.design.source}${radius})`)
    }
    if (result.dataset) {
      console.error(`[plan] dataset: ${result.dataset.originLabel}`)
    }
  } else {
    const count = result.writtenCount ?? result.overlayWrittenCount ?? 0
    console.error(
      `[create] Created ${result.template} site "${result.brand}" at ${result.target} (${count} ${result.backend ? 'overlay ' : ''}files${result.backend ? ` on ${result.backend}` : ''})`,
    )
    if (result.design) {
      console.error(`[create] design: ${result.design.name} (${result.design.slug}, ${result.design.source}, radius ${result.design.radius})`)
    }
    if (result.dataset) {
      console.error(`[create] dataset: ${result.dataset.originLabel}`)
    }
    if (result.installRegistry) {
      console.error(
        `[tip] Faster install in mainland China: pnpm install --registry=${result.installRegistry}`,
      )
    }
  }
  if(result.composition) {
    console.error('[capabilities] '+result.composition.nodes.map(node=>node.id).join(', '))
  }
  if (result.commerceServer) {
    const backend=result.commerceServer
    console.error(`[commerce] ${backend.target} · ${backend.planScope ?? 'generated'} · see ${result.composition?'docs/capabilities.md':'commerce-server/docs/commerce.md'}`)
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  if (values.plan) return
  const launch = result.template === 'saas'
    ? 'pnpm typecheck && pnpm security:scan && pnpm xiaoyi:check && pnpm dev'
    : 'pnpm build && pnpm preview'
  console.error(`[next] cd "${result.target}" && pnpm install --frozen-lockfile && ${launch}`)
  if (result.composition) {
    const install = result.commerceServer ? 'pnpm capabilities:install && ' : ''
    console.error(`[checks] After Ctrl+C: ${install}pnpm verify:capabilities · docs/capabilities.md`)
  } else if (result.template !== 'saas') {
    console.error('[checks] After Ctrl+C: pnpm verify:local')
    if (result.commerceServer) console.error('[commerce] Verify the backend separately: commerce-server/docs/commerce.md')
  }
}

main().catch((error) => {
  console.error(`[create:site] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
