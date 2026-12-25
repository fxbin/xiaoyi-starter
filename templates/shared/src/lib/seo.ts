/**
 * Shared SEO & metadata generator.
 * Derived from A7s Builder v1.8.0 (template/src/seo.ts), enhanced to:
 * - Refuse placeholder domains in production builds
 * - Emit hreflang only when multiple locales genuinely exist
 * - Keep robots.txt aligned with actual routes (no phantom /zh/admin entries)
 */

import { isPlaceholderDomain, type SiteConfig } from './site-config.ts'

export interface RobotsFlags {
  noindex?: boolean
  preview?: boolean
  allowIndexingInProduction?: boolean
}

export interface HeadMetaInput {
  site: SiteConfig
  title: string
  description: string
  canonicalPath?: string
  ogType?: 'website' | 'article'
  forceNoIndex?: boolean
  mode: 'preview' | 'live'
  jsonLd?: Record<string, unknown>
}

export interface SitemapEntry {
  path: string
  lastmod?: string
  alternates?: ReadonlyArray<{ hreflang: string; href: string }>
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

export function renderHeadHtml(input: HeadMetaInput): string {
  const { site, description, mode, ogType = 'website', forceNoIndex = false, jsonLd } = input
  const title = formatTitle(site, input.title)
  const origin = normalizeOrigin(site.site.url)
  const noindex = shouldNoIndex(site, mode, forceNoIndex)
  const canonicalPath = input.canonicalPath?.startsWith('/')
    ? input.canonicalPath
    : input.canonicalPath
      ? `/${input.canonicalPath}`
      : undefined
  const canonicalUrl = !noindex && origin && canonicalPath ? `${origin}${canonicalPath}` : undefined
  const imagePath = site.seo.ogImage || '/og-card.svg'
  const ogImage = imagePath.startsWith('http')
    ? imagePath
    : origin
      ? `${origin}${imagePath.startsWith('/') ? imagePath : `/${imagePath}`}`
      : undefined

  const lines: string[] = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description.trim())}" />`,
    `<meta name="robots" content="${robotsDirective(site, mode, forceNoIndex)}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:site_name" content="${escapeHtml(site.brand.name)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description.trim())}" />`,
    `<meta property="og:locale" content="${escapeHtml(site.site.defaultLocale.replace('-', '_'))}" />`,
    `<meta name="twitter:card" content="${site.seo.twitterCard}" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description.trim())}" />`,
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
  ]

  if (canonicalUrl) {
    lines.push(`<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`)
    lines.push(`<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`)
  }
  if (ogImage) {
    lines.push(`<meta property="og:image" content="${escapeHtml(ogImage)}" />`)
    lines.push(`<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`)
  }

  // Only emit hreflang alternates when the site genuinely configures >1 locale.
  if (site.site.supportedLocales.length > 1 && canonicalUrl && origin && canonicalPath) {
    for (const locale of site.site.supportedLocales) {
      const prefix = locale === site.site.defaultLocale ? '' : `/${locale}`
      lines.push(
        `<link rel="alternate" hreflang="${escapeHtml(locale)}" href="${escapeHtml(`${origin}${prefix}${canonicalPath}`)}" />`,
      )
    }
    lines.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}" />`)
  }

  if (jsonLd) {
    const safeJson = JSON.stringify(jsonLd).replaceAll('<', '\\u003c')
    lines.push(`<script type="application/ld+json">${safeJson}</script>`)
  }

  return lines.join('\n    ')
}

export function renderRobotsTxt(site: SiteConfig, mode: 'preview' | 'live'): string {
  if (shouldNoIndex(site, mode)) {
    return 'User-agent: *\nDisallow: /\n'
  }
  const origin = normalizeOrigin(site.site.url)
  const lines = ['User-agent: *', 'Allow: /']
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
