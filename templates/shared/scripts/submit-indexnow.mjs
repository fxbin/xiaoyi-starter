#!/usr/bin/env node
/**
 * Guarded wrapper around submit-indexnow-core.mjs (from the global indexnow skill).
 * Skips submission automatically for preview, private, noindex, or placeholder-domain sites.
 * Supports --from-dist (reads dist-live/sitemap.xml) and --sitemap-file=<path> for offline dry-runs.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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
const rawArgs = process.argv.slice(2).filter((arg, i) => !(i === 0 && arg === '--'))
const isDryRun = rawArgs.includes('--dry-run')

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
      host.endsWith('.localhost') ||
      host.endsWith('.invalid')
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

let sitemapFilePath = null
const passArgs = []
for (let i = 0; i < rawArgs.length; i++) {
  const token = rawArgs[i]
  if (token === '--from-dist') {
    sitemapFilePath = resolve(process.cwd(), 'dist-live', 'sitemap.xml')
    continue
  }
  if (token.startsWith('--sitemap-file=')) {
    sitemapFilePath = resolve(process.cwd(), token.slice('--sitemap-file='.length))
    continue
  }
  if (token === '--sitemap-file' && rawArgs[i + 1]) {
    sitemapFilePath = resolve(process.cwd(), rawArgs[++i])
    continue
  }
  passArgs.push(token)
}

function decodeXmlEntities(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
}

let tempDir = null
try {
  if (sitemapFilePath) {
    if (!existsSync(sitemapFilePath)) {
      console.error(`[indexnow] Local sitemap file not found: ${sitemapFilePath}`)
      process.exit(1)
    }
    const xml = readFileSync(sitemapFilePath, 'utf8')
    const urls = [...xml.matchAll(/<loc>\s*([^<\s][^<]*?)\s*<\/loc>/gi)].map((m) =>
      decodeXmlEntities(m[1].trim()),
    )
    if (urls.length === 0) {
      console.error(`[indexnow] No <loc> entries found in ${sitemapFilePath}`)
      process.exit(1)
    }
    if (urls.length <= 200) {
      passArgs.push(`--urls=${urls.join(',')}`)
    } else {
      tempDir = mkdtempSync(join(tmpdir(), 'indexnow-urls-'))
      const urlListPath = join(tempDir, 'urls.txt')
      writeFileSync(urlListPath, `${urls.join('\n')}\n`, 'utf8')
      passArgs.push(`--urls=${urlListPath}`)
    }
  }

  const host = new URL(site.site.url).host
  const hasHostArg = passArgs.some((arg) => arg === '--host' || arg.startsWith('--host='))
  const forwardedArgs = hasHostArg ? passArgs : [`--host=${host}`, ...passArgs]

  execFileSync(process.execPath, [coreScript, ...forwardedArgs], { stdio: 'inherit' })
} catch (error) {
  const status = typeof error?.status === 'number' ? error.status : 1
  if (isDryRun) {
    process.exit(status)
  }
  console.warn(
    '[indexnow] WARNING: Submission failed (non-blocking). Review output above and retry after verifying production health.',
  )
  process.exit(0)
} finally {
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true })
  }
}
