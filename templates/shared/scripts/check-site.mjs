#!/usr/bin/env node
/**
 * Release & build integrity checker (adapted from A7s Builder v1.8.0 first-draft-check.mjs).
 * Validates site.config.json, starter.json, PNG OG / icon binaries, manifest.webmanifest,
 * HTML headings/metadata, security _headers, internal links & hreflang targets,
 * robots/sitemap/rss/llms, privacy parity, and live-mode production guards.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

function getArg(name, fallback) {
  const idx = process.argv.indexOf(name)
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  const eq = process.argv.find((arg) => arg.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  return fallback
}

const mode = getArg('--mode', 'preview')
const outDir = resolve(process.cwd(), getArg('--dir', mode === 'live' ? 'dist-live' : 'dist'))
const sitePath = resolve(process.cwd(), 'site.config.json')
const starterPath = resolve(process.cwd(), 'starter.json')
const publicDir = resolve(process.cwd(), 'public')

const errors = []
const warnings = []

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const PLACEHOLDER_TEXT_PATTERNS = [
  /\[Your Brand\]/i,
  /\[Company Name\]/i,
  /【公司名称】/,
  /\bLaunch Studio\b/,
  /\bFocal Arc\b/,
  /\bREPLACE_ME\b/,
  /\bTODO:\s/,
]

const EXTERNAL_TRACKER_PATTERNS = [
  /googletagmanager\.com/i,
  /google-analytics\.com/i,
  /connect\.facebook\.net/i,
  /cdn\.segment\.com/i,
  /a7s\.ai\/.*a7s\.js/i,
  /plausible\.io\/js/i,
]

function isPlaceholderUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return true
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:') return true
    const host = url.hostname.toLowerCase()
    return (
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

function parsePngDimensions(filePath) {
  const buf = readFileSync(filePath)
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_MAGIC)) {
    return null
  }
  const chunkType = buf.subarray(12, 16).toString('ascii')
  if (chunkType !== 'IHDR') return null
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length,
  }
}

function collectHtmlFiles(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) collectHtmlFiles(full, acc)
    else if (entry.isFile() && entry.name.endsWith('.html')) acc.push(full)
  }
  return acc
}

function internalTargetExists(rawPath) {
  const clean = rawPath.split('?')[0].split('#')[0]
  if (!clean || clean === '/') return existsSync(join(outDir, 'index.html'))
  const stripped = clean.replace(/^\/+/, '')
  if (!stripped) return existsSync(join(outDir, 'index.html'))
  const direct = join(outDir, stripped)
  if (existsSync(direct) && statSync(direct).isFile()) return true
  if (existsSync(join(direct, 'index.html'))) return true
  if (!stripped.endsWith('.html') && existsSync(join(outDir, `${stripped}.html`))) return true
  return false
}

if (!existsSync(sitePath)) {
  console.error('[check-site] Missing site.config.json')
  process.exit(1)
}
if (!existsSync(starterPath)) {
  console.error('[check-site] Missing starter.json')
  process.exit(1)
}
if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
  console.error(`[check-site] Build output directory not found: ${outDir}`)
  process.exit(1)
}

const site = JSON.parse(readFileSync(sitePath, 'utf8'))
const starter = JSON.parse(readFileSync(starterPath, 'utf8'))

if (!starter.upstream?.commit || !starter.template) {
  errors.push('starter.json must preserve template and upstream.commit provenance metadata.')
}

if (mode === 'live') {
  if (isPlaceholderUrl(site.site?.url)) {
    errors.push(
      `Live build rejected placeholder or non-HTTPS domain: "${site.site?.url ?? ''}". Set site.url in site.config.json to your real https:// production domain.`,
    )
  }
  if (site.noindex === true || site.allowIndexingInProduction === false) {
    errors.push(
      'Live build rejected because site.noindex is true or allowIndexingInProduction is false. Disable noindex or use pnpm build for preview.',
    )
  }
  if (typeof site.brand?.contactEmail === 'string' && /example\.(com|org|net)|your-domain\.com/i.test(site.brand.contactEmail)) {
    errors.push(`Live build rejected placeholder contact email: "${site.brand.contactEmail}".`)
  }
  if (typeof site.seo?.ogImage === 'string' && /\.svg(?:$|[?#])/i.test(site.seo.ogImage)) {
    errors.push(
      `Live build rejected SVG og:image "${site.seo.ogImage}". Major social platforms require raster PNG/JPEG (1200x630).`,
    )
  }
  if (site.seo?.indexNow?.enabled) {
    const keys = existsSync(publicDir)
      ? readdirSync(publicDir).filter((file) => /^[0-9a-f]{32}\.txt$/i.test(file))
      : []
    if (keys.length !== 1) {
      errors.push(
        `Live build with IndexNow enabled requires exactly 1 <32-hex>.txt file in public/ (found ${keys.length}). Run pnpm indexnow:init first.`,
      )
    } else {
      const expectedKey = keys[0].replace(/\.txt$/i, '')
      const actualContent = readFileSync(join(publicDir, keys[0]), 'utf8').trim()
      if (actualContent !== expectedKey) {
        errors.push(`IndexNow key file public/${keys[0]} content does not match filename.`)
      }
      if (!existsSync(join(outDir, keys[0]))) {
        errors.push(`Built output missing IndexNow verification file ${keys[0]}.`)
      }
    }
  }
}

const requiredArtifacts = [
  'index.html',
  '404.html',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'favicon.svg',
  'og-card.png',
  'apple-touch-icon.png',
  'manifest.webmanifest',
  '_headers',
]
if (site.template === 'lite') {
  requiredArtifacts.push('rss.xml')
}

for (const required of requiredArtifacts) {
  if (!existsSync(join(outDir, required))) {
    errors.push(`Missing required build artifact: ${required}`)
  }
}

// Validate PNG brand asset integrity & dimensions
const ogPngPath = join(outDir, 'og-card.png')
if (existsSync(ogPngPath)) {
  const ogInfo = parsePngDimensions(ogPngPath)
  if (!ogInfo) {
    errors.push('og-card.png is not a valid PNG binary.')
  } else {
    if (ogInfo.width !== 1200 || ogInfo.height !== 630) {
      errors.push(`og-card.png must be 1200x630 (found ${ogInfo.width}x${ogInfo.height}).`)
    }
    if (ogInfo.bytes > 1024 * 1024) {
      errors.push(`og-card.png exceeds 1 MB limit (${ogInfo.bytes} bytes).`)
    } else if (ogInfo.bytes > 300 * 1024) {
      warnings.push(`og-card.png is larger than 300 KB target (${ogInfo.bytes} bytes).`)
    }
  }
}

const touchIconPath = join(outDir, 'apple-touch-icon.png')
if (existsSync(touchIconPath)) {
  const touchInfo = parsePngDimensions(touchIconPath)
  if (!touchInfo) {
    errors.push('apple-touch-icon.png is not a valid PNG binary.')
  } else if (touchInfo.width !== 180 || touchInfo.height !== 180) {
    errors.push(`apple-touch-icon.png must be 180x180 (found ${touchInfo.width}x${touchInfo.height}).`)
  }
}

const manifestPath = join(outDir, 'manifest.webmanifest')
if (existsSync(manifestPath)) {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (!manifest.name || !Array.isArray(manifest.icons) || manifest.icons.length === 0) {
      errors.push('manifest.webmanifest must define name and non-empty icons array.')
    }
  } catch {
    errors.push('manifest.webmanifest is not valid JSON.')
  }
}

// Validate _headers security & indexing policy in both modes
const headersPath = join(outDir, '_headers')
if (existsSync(headersPath)) {
  const headers = readFileSync(headersPath, 'utf8')
  if (!/X-Content-Type-Options:\s*nosniff/i.test(headers)) {
    errors.push('_headers missing X-Content-Type-Options: nosniff.')
  }
  if (!/Referrer-Policy:/i.test(headers)) {
    errors.push('_headers missing Referrer-Policy header.')
  }
  if (mode === 'preview' && !/X-Robots-Tag:\s*noindex,\s*nofollow/i.test(headers)) {
    errors.push('Preview _headers must include X-Robots-Tag: noindex, nofollow.')
  }
  if (mode === 'live' && /X-Robots-Tag:\s*noindex/i.test(headers)) {
    errors.push('Live _headers must NOT include X-Robots-Tag: noindex.')
  }
}

const robotsPath = join(outDir, 'robots.txt')
if (existsSync(robotsPath)) {
  const robots = readFileSync(robotsPath, 'utf8')
  if (mode === 'preview' && !/Disallow:\s*\//i.test(robots)) {
    errors.push('Preview robots.txt must disallow indexing (Disallow: /).')
  }
  if (mode === 'live' && /Disallow:\s*\/\s*$/m.test(robots)) {
    errors.push('Live robots.txt must not block the entire site.')
  }
  if (mode === 'live' && !/Sitemap:\s*https:\/\//i.test(robots)) {
    errors.push('Live robots.txt must advertise an https:// Sitemap URL.')
  }
}

const sitemapPath = join(outDir, 'sitemap.xml')
if (existsSync(sitemapPath)) {
  const sitemap = readFileSync(sitemapPath, 'utf8')
  if (mode === 'live' && !sitemap.includes('<loc>https://')) {
    errors.push('Live sitemap.xml must contain https:// <loc> entries.')
  }
  if (mode === 'live' && /example\.(com|org|net)|\.example\b|localhost/i.test(sitemap)) {
    errors.push('Live sitemap.xml contains a placeholder or local domain.')
  }
}

let siteOrigin = null
try {
  siteOrigin = new URL(site.site?.url ?? '').origin
} catch {
  siteOrigin = null
}

const htmlFiles = collectHtmlFiles(outDir)
if (htmlFiles.length === 0) {
  errors.push('No HTML files found in build output.')
}

for (const file of htmlFiles) {
  const rel = relative(outDir, file)
  const html = readFileSync(file, 'utf8')
  const h1Count = (html.match(/<h1(?:\s|>)/gi) ?? []).length
  if (h1Count !== 1) {
    errors.push(`${rel}: expected exactly 1 <h1>, found ${h1Count}.`)
  }
  if (!/<title>[^<]+<\/title>/i.test(html)) {
    errors.push(`${rel}: missing non-empty <title>.`)
  }
  if (!/<meta\s+name="description"\s+content="[^"]+"/i.test(html)) {
    errors.push(`${rel}: missing non-empty <meta name="description">.`)
  }
  if (rel === '404.html') {
    if (!/content="noindex,\s*nofollow"/i.test(html)) {
      errors.push('404.html must include noindex, nofollow.')
    }
  } else if (mode === 'preview') {
    if (!/content="noindex,\s*nofollow"/i.test(html)) {
      errors.push(`${rel}: preview build must include <meta name="robots" content="noindex, nofollow">.`)
    }
  } else if (mode === 'live') {
    if (!/content="index,\s*follow"/i.test(html)) {
      errors.push(`${rel}: live build must include <meta name="robots" content="index, follow">.`)
    }
    if (!/<link\s+rel="canonical"\s+href="https:\/\//i.test(html)) {
      errors.push(`${rel}: live build missing https:// canonical link.`)
    }
    const ogImageMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)
    const twitterImageMatch = html.match(/<meta\s+name="twitter:image"\s+content="([^"]+)"/i)
    if (ogImageMatch && /\.svg(?:$|[?#])/i.test(ogImageMatch[1])) {
      errors.push(`${rel}: live og:image must not be SVG (${ogImageMatch[1]}).`)
    }
    if (twitterImageMatch && /\.svg(?:$|[?#])/i.test(twitterImageMatch[1])) {
      errors.push(`${rel}: live twitter:image must not be SVG (${twitterImageMatch[1]}).`)
    }
  }

  for (const pattern of PLACEHOLDER_TEXT_PATTERNS) {
    if (pattern.test(html)) {
      errors.push(`${rel}: contains unreplaced placeholder matching ${pattern}.`)
    }
  }
  if (site.features?.thirdPartyAnalytics === false) {
    for (const pattern of EXTERNAL_TRACKER_PATTERNS) {
      if (pattern.test(html)) {
        errors.push(`${rel}: contains external tracker matching ${pattern} while thirdPartyAnalytics is false.`)
      }
    }
  }
  if (site.features?.login === false && /action="\/api\/auth/i.test(html)) {
    errors.push(`${rel}: contains auth form while login feature is false.`)
  }
  if (site.features?.payments === false && /checkout\.stripe\.com|waffo\.ai\/checkout/i.test(html)) {
    errors.push(`${rel}: contains checkout link while payments feature is false.`)
  }
  if (site.site?.supportedLocales?.length <= 1 && /hreflang=/i.test(html)) {
    errors.push(`${rel}: single-locale site should not emit unused hreflang links.`)
  }

  // Static internal link & asset integrity check (zero network calls)
  for (const attrMatch of html.matchAll(/\b(?:href|src)="(\/(?!\/)[^"]*)"/gi)) {
    const target = attrMatch[1]
    if (!internalTargetExists(target)) {
      errors.push(`${rel}: broken internal reference "${target}".`)
    }
  }

  // Guard against same-origin hreflang links pointing to missing static routes
  for (const hreflangMatch of html.matchAll(/<link\s+[^>]*hreflang="[^"]+"[^>]*href="([^"]+)"/gi)) {
    const href = hreflangMatch[1]
    if (siteOrigin && href.startsWith(siteOrigin)) {
      const targetPath = href.slice(siteOrigin.length) || '/'
      if (!internalTargetExists(targetPath)) {
        errors.push(`${rel}: hreflang points to missing route "${targetPath}".`)
      }
    }
  }
}

for (const warning of warnings) {
  console.warn(`[check-site] WARN: ${warning}`)
}

if (errors.length > 0) {
  console.error(`[check-site] FAILED (${errors.length} issue${errors.length === 1 ? '' : 's'}) in ${mode} mode:`)
  for (const err of errors) {
    console.error(`  - ${err}`)
  }
  process.exit(1)
}

console.log(
  `[check-site] PASSED (${mode}) · ${htmlFiles.length} HTML pages, brand PNGs, security headers & internal links verified in ${relative(process.cwd(), outDir) || '.'}`,
)
