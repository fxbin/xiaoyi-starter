#!/usr/bin/env node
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
      'XiaoYi Starter — generate a standalone Lite directory, Wiki knowledge base, Tool utility, or SaaS web app.',
      '',
      'Usage:',
      '  pnpm create:site --template <lite|wiki|tool|saas> --config <path> --target <path> [--design <slug>] [--locales <csv>] [--with-payments <waffo|dodo>] [--plan] [--data <path>] [--sample-only]',
      '',
      'Options:',
      '  --template <lite|wiki|tool|saas>  Template to scaffold',
      '  --config <path>              Path to site configuration JSON',
      '  --target <path>              Empty or non-existent directory outside this repo',
      '  --design <slug>              Optional MIT DESIGN.md slug (11 offline curated incl. designbookmark, vercel, apple, claude, ibm...)',
      '  --locales <csv>              Optional comma-separated BCP 47 locales (e.g. en,zh-CN,ja)',
      '  --with-payments <waffo|dodo> Opt-in payment kit (default Waffo Pancake, alternative Dodo Payments)',
      '  --plan                       Dry-run only (lists files and checks config without writing)',
      '  --data <path>           Optional local JSON dataset path for Lite template',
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
      config: { type: 'string' },
      target: { type: 'string' },
      design: { type: 'string' },
      locales: { type: 'string' },
      'with-payments': { type: 'string' },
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
    configPath: values.config,
    targetPath: values.target,
    plan: Boolean(values.plan),
    dataPath: values.data ?? null,
    sampleOnly: Boolean(values['sample-only']),
    designSlug: values.design ?? null,
    localesOverride: values.locales ?? null,
    withPayments: values['with-payments'] ?? null,
  })

  if (result.mode === 'plan') {
    console.error(
      `[plan] ${result.template} · "${result.brand}" → ${result.target} (${result.wouldWriteCount} files, zero writes performed)`,
    )
    if (result.design) {
      console.error(`[plan] design: ${result.design.name} (${result.design.slug}, ${result.design.source}, radius ${result.design.radius})`)
    }
    if (result.dataset) {
      console.error(`[plan] dataset: ${result.dataset.originLabel}`)
    }
  } else {
    console.error(
      `[create] Created ${result.template} site "${result.brand}" at ${result.target} (${result.writtenCount} files)`,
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
    console.error(
      result.template === 'saas'
        ? `[next] cd "${result.target}" && pnpm install && pnpm test && pnpm security:scan && pnpm build && pnpm budget:check && pnpm dev:server`
        : `[next] cd "${result.target}" && pnpm install && pnpm test && pnpm security:scan && pnpm build && pnpm budget:check && pnpm preview`,
    )
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n')
}

main().catch((error) => {
  console.error(`[create:site] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
