#!/usr/bin/env node
/**
 * Guarded wrapper around submit-indexnow-core.mjs (from the global indexnow skill).
 * Skips submission automatically for preview, private, noindex, or placeholder-domain sites.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const sitePath = resolve(process.cwd(), 'site.config.json')
const coreScript = join(scriptDir, 'submit-indexnow-core.mjs')

if (!existsSync(sitePath)) {
  console.error('[indexnow] Missing site.config.json')
  process.exit(1)
}

const site = JSON.parse(readFileSync(sitePath, 'utf8'))
const userArgs = process.argv.slice(2)
const isDryRun = userArgs.includes('--dry-run')

function isNonPublicUrl(raw) {
  if (!raw) return true
  try {
    const parsed = new URL(raw)
    const host = parsed.hostname.toLowerCase()
    return (
      parsed.protocol !== 'https:' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'example.com' ||
      host === 'example.org' ||
      host === 'example.net' ||
      host === 'your-domain.com' ||
      host.endsWith('.example') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost')
    )
  } catch {
    return true
  }
}

if (site.environment !== 'production' || site.noindex === true || site.allowIndexingInProduction === false) {
  console.log('[indexnow] Skipped: site is preview, private, or noindex.')
  process.exit(0)
}

if (site.seo?.indexNow?.enabled !== true) {
  console.log('[indexnow] Skipped: seo.indexNow.enabled is false in site.config.json.')
  process.exit(0)
}

if (isNonPublicUrl(site.site?.url)) {
  console.log(`[indexnow] Skipped: non-public or placeholder domain "${site.site?.url ?? ''}".`)
  process.exit(0)
}

const host = new URL(site.site.url).host
const hasHostArg = userArgs.some((arg) => arg === '--host' || arg.startsWith('--host='))
const forwardedArgs = hasHostArg ? userArgs : [`--host=${host}`, ...userArgs]

try {
  execFileSync(process.execPath, [coreScript, ...forwardedArgs], { stdio: 'inherit' })
} catch (error) {
  const status = typeof error?.status === 'number' ? error.status : 1
  if (isDryRun) {
    process.exit(status)
  }
  console.warn('[indexnow] WARNING: Submission failed (non-blocking). Review output above and retry after verifying production health.')
  process.exit(0)
}
