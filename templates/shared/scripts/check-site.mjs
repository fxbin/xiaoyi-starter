#!/usr/bin/env node
/**
 * [INPUT]: 站点配置、公开资源、构建目录与入口图。
 * [OUTPUT]: 验证预览隔离、页面可达性和私有路由收录边界。
 * [POS]: 构建后本机检查，线上响应另由 verify-live 验收。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 * Release & build integrity checker (adapted from A7s Builder v1.8.0 first-draft-check.mjs).
 * Validates site.config.json, starter.json, PNG OG / icon binaries, manifest.webmanifest,
 * HTML headings/metadata/alt/readable-text-floor, JSON-LD brand entities,
 * site-wide unique title/description, BFS reachability (0 orphan pages, depth <= 3),
 * security _headers, robots/AI crawlers/IndexNow key parity, internal links, and live guards.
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
const AI_CRAWLERS = ['GPTBot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended', 'ChatGPT-User']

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

const PAYMENT_SECRET_PATTERNS = [
  /\bWAFFO_PRIVATE_KEY\b/,
  /\bMER_prod_[A-Za-z0-9_-]{6,}\b/,
  /\bMER_test_[A-Za-z0-9_-]{6,}\b/,
  /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/,
  /\bDODO_API_KEY\b/,
  /\bDODO_WEBHOOK_SECRET\b/,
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

function normalizeRouteFromRel(rel) {
  if (rel === 'index.html') return '/'
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`
  return `/${rel}`
}

function normalizeInternalHref(rawPath) {
  const clean = rawPath.split('?')[0].split('#')[0]
  if (!clean || clean === '/') return '/'
  if (clean.endsWith('/') || /\.[a-z0-9]+$/i.test(clean)) return clean
  return `${clean}/`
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

function decodeBasicEntities(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
}

function extractBodyText(html) {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  const body = bodyMatch ? bodyMatch[1] : html
  return decodeBasicEntities(
    body
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

function parseRobotsGroups(robotsContent) {
  const groups = []
  let currentAgents = []
  let currentDisallows = []
  let sawRule = false

  const flush = () => {
    if (currentAgents.length > 0) {
      groups.push({ agents: currentAgents, disallows: currentDisallows })
    }
    currentAgents = []
    currentDisallows = []
    sawRule = false
  }

  for (const rawLine of robotsContent.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const directive = line.slice(0, idx).trim().toLowerCase()
    const value = line.slice(idx + 1).trim()
    if (directive === 'user-agent') {
      if (sawRule) flush()
      currentAgents.push(value.toLowerCase())
    } else if (directive === 'disallow') {
      sawRule = true
      if (value) currentDisallows.push(value)
    } else if (directive === 'allow') {
      sawRule = true
    }
  }
  flush()
  return groups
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
let indexNowKey = null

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
      indexNowKey = expectedKey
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
if (site.template === 'lite' || site.template === 'wiki') {
  requiredArtifacts.push('rss.xml')
}
if (site.template === 'wiki') {
  requiredArtifacts.push('search-index.json')
}
if (site.template === 'saas') {
  requiredArtifacts.push(
    'pricing/index.html',
    'privacy/index.html',
    'terms/index.html',
    'login/index.html',
    'app/index.html',
  )
}

for (const required of requiredArtifacts) {
  if (!existsSync(join(outDir, required))) {
    errors.push(`Missing required build artifact: ${required}`)
  }
}

if (site.template === 'wiki' && existsSync(join(outDir, 'search-index.json'))) {
  try {
    const parsedIndex = JSON.parse(readFileSync(join(outDir, 'search-index.json'), 'utf8'))
    if (!Array.isArray(parsedIndex) || parsedIndex.length === 0) {
      errors.push('search-index.json must be a non-empty JSON array.')
    }
  } catch {
    errors.push('search-index.json is not valid JSON.')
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
  if (mode === 'live') {
    if (/Disallow:\s*\/\s*$/m.test(robots) && site.seo?.aiCrawlers !== 'block') {
      errors.push('Live robots.txt must not block the entire site.')
    }
    if (!/Sitemap:\s*https:\/\//i.test(robots)) {
      errors.push('Live robots.txt must advertise an https:// Sitemap URL.')
    }
    const groups = parseRobotsGroups(robots)
    const wildcardBlocksRoot = groups.some((g) => g.agents.includes('*') && g.disallows.includes('/'))
    if (wildcardBlocksRoot) {
      errors.push('Live robots.txt User-agent: * must not disallow /.')
    }
    if (site.template === 'saas') {
      for (const privatePrefix of ['/api/', '/app/', '/login/']) {
        const blocked = groups.some(
          (g) => g.agents.includes('*') && g.disallows.includes(privatePrefix),
        )
        if (!blocked) {
          errors.push(`Live SaaS robots.txt must disallow ${privatePrefix} for User-agent: *.`)
        }
      }
    }
    if (site.seo?.aiCrawlers !== 'block') {
      for (const bot of AI_CRAWLERS) {
        const blocked = groups.some(
          (g) => g.agents.includes(bot.toLowerCase()) && g.disallows.includes('/'),
        )
        if (blocked) {
          errors.push(`Live robots.txt unexpectedly blocks AI crawler "${bot}" while seo.aiCrawlers is not "block".`)
        }
      }
    }
    if (indexNowKey) {
      const keyFilePath = `/${indexNowKey}.txt`
      const keyBlocked = groups.some(
        (g) => g.agents.includes('*') && g.disallows.some((d) => d === keyFilePath || d === '/'),
      )
      if (keyBlocked) {
        errors.push(`Live robots.txt blocks IndexNow verification file ${keyFilePath}.`)
      }
    }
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

const seenTitles = new Map()
const seenDescriptions = new Map()
const routeGraph = new Map()
const allNon404Routes = new Set()
const hreflangByRoute = new Map()
const langByRoute = new Map()
const supportedLocales = Array.isArray(site.site?.supportedLocales) && site.site.supportedLocales.length > 0
  ? site.site.supportedLocales
  : [site.site?.defaultLocale ?? 'en']
const defaultLocale = site.site?.defaultLocale ?? 'en'
const isMultiLocale = supportedLocales.length > 1

function stripLocalePrefix(route) {
  for (const loc of supportedLocales) {
    if (loc === defaultLocale) continue
    const prefix = `/${loc}`
    if (route === prefix || route === `${prefix}/`) return '/'
    if (route.startsWith(`${prefix}/`)) return route.slice(prefix.length) || '/'
  }
  return route
}

function isPrivateAppRoute(route) {
  if (site.template === 'app') return route === '/open/'
  if (site.template !== 'saas') return false
  const stripped = stripLocalePrefix(route)
  return stripped === '/login/' || stripped === '/app/'
}

for (const file of htmlFiles) {
  const rel = relative(outDir, file)
  const route = normalizeRouteFromRel(rel)
  const html = readFileSync(file, 'utf8')
  const langMatch = html.match(/<html\b[^>]*\blang="([^"]+)"/i)
  const pageLang = langMatch ? langMatch[1] : defaultLocale
  langByRoute.set(route, pageLang)

  const h1Count = (html.match(/<h1(?:\s|>)/gi) ?? []).length
  if (h1Count !== 1) {
    errors.push(`${rel}: expected exactly 1 <h1>, found ${h1Count}.`)
  }

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i)
  if (!titleMatch) {
    errors.push(`${rel}: missing non-empty <title>.`)
  }

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i)
  if (!descMatch) {
    errors.push(`${rel}: missing non-empty <meta name="description">.`)
  }

  if (rel === '404.html') {
    if (!/content="noindex,\s*nofollow"/i.test(html)) {
      errors.push('404.html must include noindex, nofollow.')
    }
  } else {
    const privateAppRoute = isPrivateAppRoute(route)
    allNon404Routes.add(route)
    if (titleMatch) {
      const normalizedTitle = decodeBasicEntities(titleMatch[1]).trim()
      const titleKey = `${pageLang.toLowerCase()}::${normalizedTitle}`
      if (seenTitles.has(titleKey)) {
        errors.push(`${rel}: duplicate <title> "${normalizedTitle}" within locale "${pageLang}" (already used on ${seenTitles.get(titleKey)}).`)
      } else {
        seenTitles.set(titleKey, rel)
      }
      if (normalizedTitle.length < 10 || normalizedTitle.length > 70) {
        warnings.push(`${rel}: <title> length is ${normalizedTitle.length} chars (recommended 10–70).`)
      }
    }
    if (descMatch) {
      const normalizedDesc = decodeBasicEntities(descMatch[1]).trim()
      const descKey = `${pageLang.toLowerCase()}::${normalizedDesc}`
      if (seenDescriptions.has(descKey)) {
        errors.push(`${rel}: duplicate <meta name="description"> within locale "${pageLang}" (already used on ${seenDescriptions.get(descKey)}).`)
      } else {
        seenDescriptions.set(descKey, rel)
      }
      if (normalizedDesc.length < 40 || normalizedDesc.length > 170) {
        warnings.push(`${rel}: <meta name="description"> length is ${normalizedDesc.length} chars (recommended 40–170).`)
      }
    }

    // No-JS readable text floor (anti-empty-SPA guardrail)
    const bodyText = extractBodyText(html)
    if (bodyText.length < 120) {
      errors.push(`${rel}: static HTML readable text too short (${bodyText.length} chars, minimum 120).`)
    }

    if (mode === 'preview' || privateAppRoute) {
      if (!/content="noindex,\s*nofollow"/i.test(html)) {
        errors.push(
          `${rel}: ${privateAppRoute ? 'private SaaS app route' : 'preview build'} must include <meta name="robots" content="noindex, nofollow">.`,
        )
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
  }

  // Heading hierarchy check (warn on skipped levels like h1 -> h3)
  let prevHeading = 0
  for (const hMatch of html.matchAll(/<h([1-6])\b/gi)) {
    const level = Number(hMatch[1])
    if (prevHeading > 0 && level > prevHeading + 1) {
      warnings.push(`${rel}: heading level skipped from h${prevHeading} to h${level}.`)
      break
    }
    prevHeading = level
  }

  // Image alt hygiene (skip decorative aria-hidden/presentation images)
  for (const imgMatch of html.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = imgMatch[1]
    const decorative = /aria-hidden\s*=\s*"true"/i.test(attrs) || /role\s*=\s*"presentation"/i.test(attrs)
    if (!decorative && !/\balt\s*=\s*"[^"]*"/i.test(attrs)) {
      errors.push(`${rel}: <img> missing alt attribute.`)
    }
  }

  // Parse JSON-LD blocks & verify WebSite entity on homepage
  let hasWebSiteEntity = false
  for (const ldMatch of html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(ldMatch[1])
      if (parsed && typeof parsed === 'object' && parsed['@type'] === 'WebSite') {
        hasWebSiteEntity = true
      }
    } catch {
      errors.push(`${rel}: invalid JSON-LD <script type="application/ld+json"> block.`)
    }
  }
  if (rel === 'index.html' && !hasWebSiteEntity) {
    errors.push('index.html: missing WebSite JSON-LD brand entity block.')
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
  if (site.features?.payments === true) {
    for (const pattern of PAYMENT_SECRET_PATTERNS) {
      if (pattern.test(html)) {
        errors.push(`${rel}: contains server-only payment secret marker matching ${pattern}.`)
      }
    }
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

  // Collect <a href="/..."> edges for BFS reachability graph
  const edges = new Set()
  for (const linkMatch of html.matchAll(/<a\b[^>]*\bhref="(\/(?!\/)[^"]*)"/gi)) {
    edges.add(normalizeInternalHref(linkMatch[1]))
  }
  routeGraph.set(route, edges)

  // Guard against same-origin hreflang links pointing to missing static routes & collect map for bidirectionality check
  const routeAlternates = new Map()
  for (const hreflangMatch of html.matchAll(/<link\s+[^>]*hreflang="([^"]+)"[^>]*href="([^"]+)"/gi)) {
    const langCode = hreflangMatch[1]
    const href = hreflangMatch[2]
    if (siteOrigin && href.startsWith(siteOrigin)) {
      const targetPath = href.slice(siteOrigin.length) || '/'
      if (!internalTargetExists(targetPath)) {
        errors.push(`${rel}: hreflang "${langCode}" points to missing route "${targetPath}".`)
      }
      routeAlternates.set(langCode, targetPath)
    }
  }
  if (rel !== '404.html' && routeAlternates.size > 0) {
    hreflangByRoute.set(route, routeAlternates)
  }
}

if(site.template==='app'){
  if(!allNon404Routes.has('/open/')) errors.push('Missing private delivery page')
  for(const name of ['sitemap.xml','llms.txt']){
    const file=join(outDir,name)
    if(existsSync(file) && /\/open(?:\/|[?#<])|\/api\/works/.test(readFileSync(file,'utf8'))) errors.push('Private link in '+name)
  }
}
// Ensure SaaS private app routes stay excluded from live sitemap.xml
if (mode === 'live' && site.template === 'saas' && existsSync(sitemapPath)) {
  const sitemapXml = readFileSync(sitemapPath, 'utf8')
  for (const privatePath of ['/login/', '/app/']) {
    if (new RegExp(`<loc>[^<]*${privatePath.replaceAll('/', '\\/')}</loc>`, 'i').test(sitemapXml)) {
      errors.push(`Live SaaS sitemap.xml must exclude private route "${privatePath}".`)
    }
  }
}

// Multi-locale landing parity & symmetric bidirectional hreflang verification
if (isMultiLocale) {
  for (const loc of supportedLocales) {
    const expectedRoute = loc === defaultLocale ? '/' : `/${loc}/`
    if (!allNon404Routes.has(expectedRoute)) {
      errors.push(`Multi-locale site missing landing page for locale "${loc}" at "${expectedRoute}".`)
    } else if ((langByRoute.get(expectedRoute) ?? '').toLowerCase() !== loc.toLowerCase()) {
      errors.push(`Locale landing "${expectedRoute}" has <html lang="${langByRoute.get(expectedRoute) ?? ''}">, expected "${loc}".`)
    }
  }
  if (mode === 'live') {
    if (existsSync(sitemapPath)) {
      const sitemapXml = readFileSync(sitemapPath, 'utf8')
      if (!/xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/i.test(sitemapXml) || !/<xhtml:link\s+rel="alternate"\s+hreflang=/i.test(sitemapXml)) {
        errors.push('Live multi-locale sitemap.xml must declare xmlns:xhtml and emit <xhtml:link rel="alternate" hreflang=...> entries.')
      }
    }
    for (const route of allNon404Routes) {
      if (isPrivateAppRoute(route)) continue
      const alts = hreflangByRoute.get(route)
      if (!alts) {
        errors.push(`Live multi-locale route "${route}" is missing hreflang alternate links.`)
        continue
      }
      for (const expectedLang of [...supportedLocales, 'x-default']) {
        if (!alts.has(expectedLang)) {
          errors.push(`Live multi-locale route "${route}" is missing hreflang="${expectedLang}".`)
        }
      }
      for (const [altLang, targetRoute] of alts.entries()) {
        if (altLang === 'x-default') continue
        const targetAlts = hreflangByRoute.get(targetRoute)
        if (!targetAlts) {
          errors.push(`Symmetric hreflang broken: "${route}" links (${altLang}) to "${targetRoute}", which lacks hreflang backlinks.`)
          continue
        }
        const sourceLang = langByRoute.get(route)
        if (sourceLang && targetAlts.get(sourceLang) !== route) {
          errors.push(`Symmetric hreflang broken: "${targetRoute}" does not link hreflang="${sourceLang}" back to "${route}".`)
        }
      }
    }
  }
}

// BFS reachability from / — zero orphan pages, warn on depth > 3
const depths = new Map([['/', 0]])
const queue = ['/']
while (queue.length > 0) {
  const current = queue.shift()
  const depth = depths.get(current) ?? 0
  const neighbors = routeGraph.get(current)
  if (!neighbors) continue
  for (const next of neighbors) {
    if (!allNon404Routes.has(next) || depths.has(next)) continue
    depths.set(next, depth + 1)
    queue.push(next)
  }
}
for (const route of [...allNon404Routes].sort()) {
  if (site.template==='app' && route==='/open/') continue
  if (!depths.has(route)) {
    errors.push(`Orphan page unreachable from /: "${route}".`)
  } else if ((depths.get(route) ?? 0) > 3) {
    warnings.push(`Page "${route}" click depth from / is ${depths.get(route)} (recommended <= 3).`)
  }
}

// Scan built JS chunks for accidental server-only payment secret leaks
if (site.features?.payments === true) {
  const assetsDir = join(outDir, 'assets')
  if (existsSync(assetsDir)) {
    for (const entry of readdirSync(assetsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.js')) continue
      const content = readFileSync(join(assetsDir, entry.name), 'utf8')
      for (const pattern of PAYMENT_SECRET_PATTERNS) {
        if (pattern.test(content)) {
          errors.push(`assets/${entry.name}: contains server-only payment secret marker matching ${pattern}.`)
        }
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
  `[check-site] PASSED (${mode}) · ${htmlFiles.length} HTML pages, brand PNGs, GEO gates, security headers & internal links verified in ${relative(process.cwd(), outDir) || '.'}`,
)
