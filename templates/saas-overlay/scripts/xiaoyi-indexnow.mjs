#!/usr/bin/env node
/**
 * Upgrade-safe XiaoYi IndexNow wrapper for A7s Builder v1.8.0 Commerce sites.
 * Reads A7s site.config.json (seo.siteUrl) + xiaoyi.overlay.json (environment / noindex / indexNow).
 * Skips automatically for preview, private, noindex, empty, or placeholder domains.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const sitePath = resolve(process.cwd(), 'site.config.json')
const overlayPath = resolve(process.cwd(), 'xiaoyi.overlay.json')
const coreScript = join(scriptDir, 'submit-indexnow-core.mjs')

if (!existsSync(sitePath) || !existsSync(overlayPath)) {
  console.error('[xiaoyi-indexnow] Missing site.config.json or xiaoyi.overlay.json.')
  process.exit(1)
}

const site = JSON.parse(readFileSync(sitePath, 'utf8'))
const overlay = JSON.parse(readFileSync(overlayPath, 'utf8'))
const rawArgs = process.argv.slice(2).filter((arg, i) => !(i === 0 && arg === '--'))
const isDryRun = rawArgs.includes('--dry-run')

function isNonPublicUrl(raw) {
  if (!raw || typeof raw !== 'string') return true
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

if (
  overlay.environment !== 'production' ||
  overlay.noindex === true ||
  overlay.allowIndexingInProduction === false
) {
  console.log('[xiaoyi-indexnow] Skipped: site is preview, private, or noindex.')
  process.exit(0)
}

if (overlay.indexNow?.enabled !== true) {
  console.log('[xiaoyi-indexnow] Skipped: indexNow.enabled is false in xiaoyi.overlay.json.')
  process.exit(0)
}

const siteUrl = site.seo?.siteUrl ?? ''
if (isNonPublicUrl(siteUrl)) {
  console.log(`[xiaoyi-indexnow] Skipped: non-public or empty seo.siteUrl "${siteUrl}".`)
  process.exit(0)
}

let sitemapFilePath = null
const passArgs = []
for (let i = 0; i < rawArgs.length; i += 1) {
  const token = rawArgs[i]
  if (token === '--from-dist') {
    sitemapFilePath = resolve(process.cwd(), 'dist', 'client', 'sitemap.xml')
    if (!existsSync(sitemapFilePath)) {
      sitemapFilePath = resolve(process.cwd(), 'dist', 'sitemap.xml')
    }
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
      console.error(`[xiaoyi-indexnow] Local sitemap file not found: ${sitemapFilePath}`)
      process.exit(1)
    }
    const xml = readFileSync(sitemapFilePath, 'utf8')
    const urls = [...xml.matchAll(/<loc>\s*([^<\s][^<]*?)\s*<\/loc>/gi)].map((m) =>
      decodeXmlEntities(m[1].trim()),
    )
    if (urls.length === 0) {
      console.error(`[xiaoyi-indexnow] No <loc> entries found in ${sitemapFilePath}`)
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
  } else if (
    isDryRun &&
    !passArgs.some((arg) => arg.startsWith('--url') || arg.startsWith('--sitemap'))
  ) {
    // Provide a safe single-root preview dry-run URL when no explicit URL/sitemap flag is passed.
    passArgs.push(`--urls=${new URL('/', siteUrl).toString()}`)
  }

  const host = new URL(siteUrl).host
  const hasHostArg = passArgs.some((arg) => arg === '--host' || arg.startsWith('--host='))
  const forwardedArgs = hasHostArg ? passArgs : [`--host=${host}`, ...passArgs]
  execFileSync(process.execPath, [coreScript, ...forwardedArgs], { stdio: 'inherit' })
} catch (error) {
  const status = typeof error?.status === 'number' ? error.status : 1
  if (isDryRun) {
    process.exit(status)
  }
  console.warn(
    '[xiaoyi-indexnow] WARNING: Submission failed (non-blocking). Review output above and retry after verifying production health.',
  )
  process.exit(0)
} finally {
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true })
  }
}
