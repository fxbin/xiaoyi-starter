#!/usr/bin/env node
/**
 * XiaoYi Starter CLI entry.
 * Usage:
 *   pnpm create:site --template lite --config examples/directory.json --target ../demo-directory --plan
 *   pnpm create:site --template lite --config examples/directory.json --target ../demo-directory
 *   pnpm create:site --template tool --config examples/text-tool.json --target ../demo-tool
 */
import { parseArgs } from 'node:util'
import { ensureSupportedNodeVersion } from './lib/node-version-guard.mjs'
import { planOrCreateSite } from './lib/generator.mjs'

function printHelp() {
  console.log(
    [
      'XiaoYi Starter — generate a standalone Lite directory or Tool web app.',
      '',
      'Usage:',
      '  pnpm create:site --template <lite|tool> --config <path> --target <path> [--plan] [--data <path>] [--sample-only]',
      '',
      'Options:',
      '  --template <lite|tool>  Template to scaffold',
      '  --config <path>         Path to site configuration JSON',
      '  --target <path>         Empty or non-existent directory outside this repo',
      '  --plan                  Dry-run only (lists files and checks config without writing)',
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
  })

  if (result.mode === 'plan') {
    console.error(
      `[plan] ${result.template} · "${result.brand}" → ${result.target} (${result.wouldWriteCount} files, zero writes performed)`,
    )
    if (result.dataset) {
      console.error(`[plan] dataset: ${result.dataset.originLabel}`)
    }
  } else {
    console.error(
      `[create] Created ${result.template} site "${result.brand}" at ${result.target} (${result.writtenCount} files)`,
    )
    if (result.dataset) {
      console.error(`[create] dataset: ${result.dataset.originLabel}`)
    }
    console.error(`[next] cd "${result.target}" && pnpm install && pnpm test && pnpm build && pnpm preview`)
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n')
}

main().catch((error) => {
  console.error(`[create:site] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
