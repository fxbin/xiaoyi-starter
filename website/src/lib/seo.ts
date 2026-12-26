/**
 * Shared SEO, security headers, RSS 2.0, and metadata generator.
 * Derived from A7s Builder v1.8.0 (template/src/seo.ts), enhanced to:
 * - Refuse placeholder domains in production builds
 * - Default og:image to static 1200x630 PNG with explicit dimensions/type/alt
 * - Emit Apple touch icon, web manifest, theme-color, and optional RSS discovery
 * - Support single or multiple JSON-LD blocks (ItemList, BreadcrumbList, WebApplication)
 * - Emit hreflang only when multiple locales genuinely exist
 * - Emit global security headers in both preview and live modes
 */

import { buildLocaleAlternates, localePath } from './i18n.ts'
import { isPlaceholderDomain, type SiteConfig } from './site-config.ts'

export interface RobotsFlags {
  noindex?: boolean
  preview?: boolean
  allowIndexingInProduction?: boolean
}

export type JsonLdBlock = Record<string, unknown>

export const AI_CRAWLER_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'PerplexityBot',
  'ClaudeBot',
  'Google-Extended',
] as const

export function renderBrandEntityJsonLd(site: SiteConfig): ReadonlyArray<JsonLdBlock> {
  const origin = normalizeOrigin(site.site.url)
  const publisher: JsonLdBlock = {
    '@type': 'Organization',
    name: site.brand.name,
  }
  if (origin) {
    publisher.url = `${origin}/`
    publisher.logo = `${origin}/apple-touch-icon.png`
  }
  if (site.brand.sameAs && site.brand.sameAs.length > 0) {
    publisher.sameAs = site.brand.sameAs
  }
  const website: JsonLdBlock = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.brand.name,
    description: site.seo.defaultDescription,
    inLanguage: site.site.defaultLocale,
    publisher,
  }
  if (origin) {
    website.url = `${origin}/`
  }
  return [website]
}

export interface HeadMetaInput {
  site: SiteConfig
  title: string
  description: string
  locale?: string
  basePath?: string
  canonicalPath?: string
  ogType?: 'website' | 'article'
  ogImageAlt?: string
  rssPath?: string
  forceNoIndex?: boolean
  mode: 'preview' | 'live'
  jsonLd?: JsonLdBlock | ReadonlyArray<JsonLdBlock>
}

export interface SitemapEntry {
  path: string
  lastmod?: string
  alternates?: ReadonlyArray<{ hreflang: string; href: string }>
}

export interface RssFeedItem {
  title: string
  path: string
  description: string
  category?: string
  guid?: string
  pubDate?: string
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function normalizeOrigin(raw?: string | null): string | null {
  if (!raw?.trim()) return null
  const value = raw.trim().replace(/\/+$/, '')
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
    if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) return null
    return url.origin
  } catch {
    return null
  }
}

export function shouldNoIndex(site: SiteConfig, mode: 'preview' | 'live', forceNoIndex = false): boolean {
  if (forceNoIndex || mode === 'preview') return true
  if (site.noindex) return true
  if (!site.allowIndexingInProduction) return true
  return false
}

export function robotsDirective(
  site: SiteConfig,
  mode: 'preview' | 'live',
  forceNoIndex = false,
): 'noindex, nofollow' | 'index, follow' {
  return shouldNoIndex(site, mode, forceNoIndex) ? 'noindex, nofollow' : 'index, follow'
}

export function formatTitle(site: SiteConfig, pageTitle?: string): string {
  const clean = pageTitle?.trim()
  if (!clean || clean === site.brand.name) return site.brand.name
  return site.seo.titleTemplate.replace('%s', clean).replace('%brand%', site.brand.name)
}

function detectOgImageMime(imagePath: string): 'image/png' | 'image/jpeg' | null {
  const clean = imagePath.split('?')[0].split('#')[0].toLowerCase()
  if (clean.endsWith('.png')) return 'image/png'
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg'
  return null
}

function toRfc2822Date(raw?: string): string {
  if (raw) {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim()) ? `${raw.trim()}T00:00:00Z` : raw.trim()
    const parsed = new Date(normalized)
    if (!Number.isNaN(parsed.getTime())) return parsed.toUTCString()
  }
  return new Date('2026-01-01T00:00:00Z').toUTCString()
}

export function renderHeadHtml(input: HeadMetaInput): string {
  const { site, description, mode, ogType = 'website', forceNoIndex = false, jsonLd, rssPath } = input
  const activeLocale = input.locale ?? site.site.defaultLocale
  const title = formatTitle(site, input.title)
  const origin = normalizeOrigin(site.site.url)
  const noindex = shouldNoIndex(site, mode, forceNoIndex)
  const basePath = input.basePath
    ? input.basePath.startsWith('/')
      ? input.basePath
      : `/${input.basePath}`
    : undefined
  const rawCanonical =
    input.canonicalPath ??
    (basePath ? localePath(basePath, activeLocale, site.site.defaultLocale) : undefined)
  const canonicalPath = rawCanonical?.startsWith('/')
    ? rawCanonical
    : rawCanonical
      ? `/${rawCanonical}`
      : undefined
  const canonicalUrl = !noindex && origin && canonicalPath ? `${origin}${canonicalPath}` : undefined
  const imagePath = site.seo.ogImage || '/og-card.png'
  const ogImage = imagePath.startsWith('http')
    ? imagePath
    : origin
      ? `${origin}${imagePath.startsWith('/') ? imagePath : `/${imagePath}`}`
      : undefined
  const ogImageAlt = (input.ogImageAlt ?? `${site.brand.name} — ${site.brand.tagline}`).trim()
  const ogImageMime = detectOgImageMime(imagePath)

  const lines: string[] = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description.trim())}" />`,
    `<meta name="robots" content="${robotsDirective(site, mode, forceNoIndex)}" />`,
    `<meta name="theme-color" content="${escapeHtml(site.brand.accentColor)}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:site_name" content="${escapeHtml(site.brand.name)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description.trim())}" />`,
    `<meta property="og:locale" content="${escapeHtml(activeLocale.replace('-', '_'))}" />`,
    ...site.site.supportedLocales
      .filter((loc) => loc !== activeLocale)
      .map(
        (loc) =>
          `<meta property="og:locale:alternate" content="${escapeHtml(loc.replace('-', '_'))}" />`,
      ),
    `<meta name="twitter:card" content="${site.seo.twitterCard}" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description.trim())}" />`,
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
    '<link rel="manifest" href="/manifest.webmanifest" />',
  ]

  if (rssPath) {
    lines.push(
      `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.brand.name)} RSS" href="${escapeHtml(rssPath)}" />`,
    )
  }

  if (canonicalUrl) {
    lines.push(`<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`)
    lines.push(`<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`)
  }
  if (ogImage) {
    lines.push(`<meta property="og:image" content="${escapeHtml(ogImage)}" />`)
    if (ogImageMime) {
      lines.push(`<meta property="og:image:type" content="${ogImageMime}" />`)
      lines.push('<meta property="og:image:width" content="1200" />')
      lines.push('<meta property="og:image:height" content="630" />')
    }
    lines.push(`<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />`)
    lines.push(`<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`)
    lines.push(`<meta name="twitter:image:alt" content="${escapeHtml(ogImageAlt)}" />`)
  }

  // Only emit symmetric hreflang alternates when the site genuinely configures >1 locale.
  if (site.site.supportedLocales.length > 1 && canonicalUrl && origin && (basePath || canonicalPath)) {
    const alternates = buildLocaleAlternates(
      origin,
      basePath ?? canonicalPath ?? '/',
      site.site.supportedLocales,
      site.site.defaultLocale,
    )
    for (const alt of alternates) {
      lines.push(
        `<link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(alt.href)}" />`,
      )
    }
  }

  const blocks = !jsonLd ? [] : Array.isArray(jsonLd) ? jsonLd : [jsonLd]
  for (const block of blocks) {
    const safeJson = JSON.stringify(block).replaceAll('<', '\\u003c')
    lines.push(`<script type="application/ld+json">${safeJson}</script>`)
  }

  return lines.join('\n    ')
}

export function renderSecurityHeaders(mode: 'preview' | 'live'): string {
  const lines = [
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Frame-Options: DENY',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ]
  if (mode === 'preview') {
    lines.push('  X-Robots-Tag: noindex, nofollow')
  }
  lines.push('')
  return lines.join('\n')
}

export function renderRobotsTxt(site: SiteConfig, mode: 'preview' | 'live'): string {
  if (shouldNoIndex(site, mode)) {
    return 'User-agent: *\nDisallow: /\n'
  }
  const origin = normalizeOrigin(site.site.url)
  const lines = ['User-agent: *', 'Allow: /']
  if (site.template === 'saas') {
    lines.push('Disallow: /api/', 'Disallow: /app/', 'Disallow: /login/')
  }
  if (site.seo.aiCrawlers === 'block') {
    for (const agent of AI_CRAWLER_AGENTS) {
      lines.push('', `User-agent: ${agent}`, 'Disallow: /')
    }
  }
  if (origin && !isPlaceholderDomain(origin)) {
    lines.push('', `Sitemap: ${origin}/sitemap.xml`)
  }
  lines.push('')
  return lines.join('\n')
}

export function renderSitemapXml(site: SiteConfig, entries: SitemapEntry[], mode: 'preview' | 'live'): string {
  if (shouldNoIndex(site, mode)) {
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '</urlset>',
      '',
    ].join('\n')
  }
  const origin = normalizeOrigin(site.site.url) ?? 'https://placeholder.invalid'
  const seen = new Set<string>()
  const rows: string[] = []
  for (const entry of entries) {
    const path = entry.path.startsWith('/') ? entry.path : `/${entry.path}`
    if (seen.has(path)) continue
    seen.add(path)
    const loc = `${origin}${path}`
    const parts = [`    <loc>${escapeXml(loc)}</loc>`]
    if (entry.lastmod) parts.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`)
    if (entry.alternates && entry.alternates.length > 1) {
      for (const alt of entry.alternates) {
        parts.push(
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`,
        )
      }
    }
    rows.push(`  <url>\n${parts.join('\n')}\n  </url>`)
  }
  const hasAlternates = entries.some((entry) => (entry.alternates?.length ?? 0) > 1)
  const xmlns = hasAlternates
    ? 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml"'
    : 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
  return ['<?xml version="1.0" encoding="UTF-8"?>', `<urlset ${xmlns}>`, ...rows, '</urlset>', ''].join('\n')
}

export function renderRssXml(input: {
  site: SiteConfig
  items: ReadonlyArray<RssFeedItem>
  locale?: string
  feedPath?: string
  lastBuildDate?: string
}): string {
  const origin = normalizeOrigin(input.site.site.url) ?? 'https://placeholder.invalid'
  const activeLocale = input.locale ?? input.site.site.defaultLocale
  const feedPath = input.feedPath ?? localePath('/rss.xml', activeLocale, input.site.site.defaultLocale)
  const homePath = localePath('/', activeLocale, input.site.site.defaultLocale)
  const feedUrl = `${origin}${feedPath}`
  const buildDate = toRfc2822Date(input.lastBuildDate)
  const itemRows = input.items.map((item) => {
    const path = item.path.startsWith('/') ? item.path : `/${item.path}`
    const link = `${origin}${path}`
    const guid = item.guid ?? link
    const parts = [
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="${guid.startsWith('http') ? 'true' : 'false'}">${escapeXml(guid)}</guid>`,
      `      <description>${escapeXml(item.description)}</description>`,
      `      <pubDate>${escapeXml(toRfc2822Date(item.pubDate ?? input.lastBuildDate))}</pubDate>`,
    ]
    if (item.category) {
      parts.push(`      <category>${escapeXml(item.category)}</category>`)
    }
    return `    <item>\n${parts.join('\n')}\n    </item>`
  })

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(input.site.brand.name)}</title>`,
    `    <link>${escapeXml(origin)}${escapeXml(homePath)}</link>`,
    `    <description>${escapeXml(input.site.seo.defaultDescription)}</description>`,
    `    <language>${escapeXml(activeLocale)}</language>`,
    `    <lastBuildDate>${escapeXml(buildDate)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    ...itemRows,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')
}

export function renderLlmsTxt(input: {
  site: SiteConfig
  pages: ReadonlyArray<{ title: string; path: string; description: string }>
}): string {
  const origin = normalizeOrigin(input.site.site.url) ?? ''
  const lines = [
    `# ${input.site.brand.name}`,
    '',
    `> ${input.site.seo.defaultDescription}`,
    '',
    '## Pages',
    '',
  ]
  const seen = new Set<string>()
  for (const page of input.pages) {
    if (seen.has(page.path)) continue
    seen.add(page.path)
    const target = origin ? `${origin}${page.path}` : page.path
    lines.push(`- [${page.title.replaceAll(']', ')')}](${target}): ${page.description}`)
  }
  lines.push('')
  return lines.join('\n')
}
