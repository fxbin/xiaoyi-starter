#!/usr/bin/env node
/**
 * Multi-site shared-layer sync helper (inspired by Copier manifest tracking).
 * Compares starter.json.managedFiles SHA-256 hashes against templates/shared/.
 * Never overwrites local edits or conflicts.
 *
 * Usage:
 *   pnpm sync:plan --target ../my-site
 *   pnpm sync:site --target ../my-site --apply
 */
import { parseArgs } from 'node:util'
import { ensureSupportedNodeVersion } from './lib/node-version-guard.mjs'
import { syncOrPlanSite } from './lib/sync.mjs'

function printHelp() {
  console.log(
    [
      'XiaoYi Starter — inspect or fast-forward shared files in an existing generated site.',
      '',
      'Usage:',
      '  pnpm sync:plan --target <path>',
      '  pnpm sync:site --target <path> [--apply]',
      '',
      'Options:',
      '  --target <path>  Path to standalone generated site containing starter.json',
      '  --plan           Read-only diff report (default unless --apply is passed)',
      '  --apply          Write ONLY fast-forward files (new or untouched since baseline)',
      '  -h, --help       Show this help message',
    ].join('\n'),
  )
}

async function main() {
  ensureSupportedNodeVersion()
  const rawArgs = process.argv.slice(2).filter((arg, i) => !(i === 0 && arg === '--'))
  const { values } = parseArgs({
    args: rawArgs,
    options: {
      target: { type: 'string' },
      plan: { type: 'boolean', default: false },
      apply: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })

  if (values.help) {
    printHelp()
    return
  }
  if (values.plan && values.apply) {
    throw new Error('Cannot pass both --plan and --apply.')
  }

  const report = await syncOrPlanSite({
    targetPath: values.target,
    apply: Boolean(values.apply),
  })

  console.error(
    `[sync:${report.mode}] ${report.target} (${report.fromVersion} → ${report.toVersion}) · unchanged=${report.summary.unchanged} fastForward=${report.summary.fastForward} localModified=${report.summary.localModified} conflict=${report.summary.conflict} applied=${report.summary.applied}`,
  )
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
}

main().catch((error) => {
  console.error(`[sync:site] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
