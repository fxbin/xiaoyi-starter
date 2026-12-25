#!/usr/bin/env node
/**
 * Shared brand asset generator (SVG + deterministic raster PNGs via @resvg/resvg-js).
 * Generates:
 * - favicon.svg (vector browser icon)
 * - og-card.svg (vector source for OG card)
 * - og-card.png (1200x630 raster PNG for X/Twitter, LinkedIn, Discord, Slack, Facebook)
 * - apple-touch-icon.png (180x180 full-bleed PNG for iOS home screen)
 * - manifest.webmanifest (basic install/identity metadata)
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const DEFAULT_FONTS_DIR = fileURLToPath(new URL('./og-fonts/', import.meta.url))

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function getLuminance(hex) {
  const clean = String(hex ?? '#171717').replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0.1
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function wrapLines(text, maxCharsPerLine, maxLines = 3) {
  const words = String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return []
  const lines = []
  let current = ''
  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length <= maxCharsPerLine) {
      current = candidate
    } else if (current) {
      lines.push(current)
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i)
        let last = ''
        let truncated = false
        for (const nextWord of rest) {
          const nextCandidate = last ? `${last} ${nextWord}` : nextWord
          if (nextCandidate.length <= maxCharsPerLine - 1) {
            last = nextCandidate
          } else {
            truncated = true
            break
          }
        }
        current = truncated ? `${last || rest[0].slice(0, maxCharsPerLine - 1)}…` : last
        break
      }
      current = word
    } else {
      lines.push(`${word.slice(0, maxCharsPerLine - 1)}…`)
      current = ''
    }
  }
  if (current) lines.push(current)
  return lines.slice(0, maxLines)
}

export function renderFaviconSvg({ name, shortName, accentColor }) {
  const label = escapeXml((shortName || name.slice(0, 2) || 'XY').slice(0, 2).toUpperCase())
  const fg = getLuminance(accentColor) > 0.58 ? '#171717' : '#ffffff'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeXml(name)}">
  <title>${escapeXml(name)}</title>
  <rect width="64" height="64" rx="16" fill="${accentColor}" />
  <text x="32" y="40" text-anchor="middle" font-family="Inter, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.04em" fill="${fg}">${label}</text>
</svg>
`
}

export function renderAppleTouchSvg({ name, shortName, accentColor }) {
  const label = escapeXml((shortName || name.slice(0, 2) || 'XY').slice(0, 2).toUpperCase())
  const fg = getLuminance(accentColor) > 0.58 ? '#171717' : '#ffffff'
  // Full-bleed square canvas: iOS applies its own squircle corner mask.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="${escapeXml(name)}">
  <title>${escapeXml(name)}</title>
  <rect width="180" height="180" fill="${accentColor}" />
  <text x="90" y="114" text-anchor="middle" font-family="Inter" font-size="72" font-weight="700" letter-spacing="-2" fill="${fg}">${label}</text>
</svg>
`
}

export function renderOgCardSvg({ name, shortName, tagline, accentColor, template }) {
  const fg = getLuminance(accentColor) > 0.58 ? '#171717' : '#ffffff'
  const safeName = escapeXml(String(name ?? '').slice(0, 42))
  const safeShort = escapeXml((shortName || String(name ?? '').slice(0, 2) || 'XY').slice(0, 2).toUpperCase())
  const badgeByTemplate = {
    lite: 'TASK DIRECTORY',
    wiki: 'KNOWLEDGE WIKI',
    tool: 'LOCAL BROWSER TOOL',
    saas: 'SAAS WORKSPACE',
  }
  const footerByTemplate = {
    lite: 'Static HTML · Honest provenance · Zero trackers by default',
    wiki: 'Static Markdown · Cross-linked TOC · Offline instant search',
    tool: 'Local browser processing · Zero uploads · Zero trackers by default',
    saas: 'Account workspace · Atomic credit ledger · Verified billing',
  }
  const badgeText = badgeByTemplate[template] ?? 'WEB WORKSPACE'
  const footerNote = footerByTemplate[template] ?? footerByTemplate.tool

  const taglineLines = wrapLines(tagline, 62, 3)
  const lineHeight = 40
  const startY = taglineLines.length >= 3 ? 356 : 374
  const taglineSvg = taglineLines
    .map(
      (line, index) =>
        `<text x="128" y="${startY + index * lineHeight}" font-family="Inter" font-size="27" font-weight="400" fill="#52525b">${escapeXml(line)}</text>`,
    )
    .join('\n  ')

  // Safe zone keeps all text and marks inside the central 1080x600 area.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${safeName}">
  <title>${safeName}</title>
  <rect width="1200" height="630" fill="#f7f7f8" />
  <rect x="60" y="48" width="1080" height="534" rx="28" fill="#ffffff" stroke="#e4e4e7" stroke-width="2" />
  <rect x="128" y="124" width="72" height="72" rx="18" fill="${accentColor}" />
  <text x="164" y="170" text-anchor="middle" font-family="Inter" font-size="28" font-weight="700" fill="${fg}">${safeShort}</text>
  <text x="224" y="152" font-family="IBM Plex Mono" font-size="18" font-weight="400" letter-spacing="1.4" fill="#52525b">${badgeText}</text>
  <text x="224" y="184" font-family="Inter" font-size="22" font-weight="400" fill="#18181b">${safeName}</text>
  <text x="128" y="308" font-family="Inter" font-size="64" font-weight="700" letter-spacing="-1.6" fill="#111113">${safeName}</text>
  ${taglineSvg}
  <line x1="128" y1="484" x2="1072" y2="484" stroke="#e4e4e7" stroke-width="2" />
  <rect x="128" y="514" width="10" height="10" rx="5" fill="${accentColor}" />
  <text x="150" y="525" font-family="IBM Plex Mono" font-size="18" fill="#71717a">${escapeXml(footerNote)}</text>
</svg>
`
}

export function renderWebManifest(siteConfig) {
  const manifest = {
    name: siteConfig.brand.name,
    short_name: siteConfig.brand.shortName || siteConfig.brand.name.slice(0, 12),
    description: siteConfig.seo?.defaultDescription ?? siteConfig.brand.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f7f8',
    theme_color: siteConfig.brand.accentColor || '#171717',
    icons: [
      {
        src: '/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
      {
        src: '/favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  }
  return `${JSON.stringify(manifest, null, 2)}\n`
}

function resolveFontFiles(fontsDir = DEFAULT_FONTS_DIR) {
  const candidates = [
    join(fontsDir, 'Inter-Regular.ttf'),
    join(fontsDir, 'Inter-Bold.ttf'),
    join(fontsDir, 'IBM-Plex-Mono-Regular.ttf'),
  ]
  return candidates.filter((filePath) => existsSync(filePath))
}

export function rasterizeSvgToPng(svgString, { width, fontsDir = DEFAULT_FONTS_DIR }) {
  const fontFiles = resolveFontFiles(fontsDir)
  if (fontFiles.length === 0) {
    throw new Error(`No TTF font files found for rasterization in ${fontsDir}`)
  }
  const resvg = new Resvg(svgString, {
    fitTo: {
      mode: 'width',
      value: width,
    },
    font: {
      fontFiles,
      loadSystemFonts: false,
      defaultFontFamily: 'Inter',
    },
  })
  return resvg.render().asPng()
}

export function generateBrandAssets(siteConfig, { fontsDir = DEFAULT_FONTS_DIR } = {}) {
  const name = siteConfig.brand.name
  const shortName = siteConfig.brand.shortName
  const tagline = siteConfig.brand.tagline
  const accentColor = siteConfig.brand.accentColor
  const template = siteConfig.template

  const faviconSvg = renderFaviconSvg({ name, shortName, accentColor })
  const appleTouchSvg = renderAppleTouchSvg({ name, shortName, accentColor })
  const ogCardSvg = renderOgCardSvg({ name, shortName, tagline, accentColor, template })
  const ogCardPng = rasterizeSvgToPng(ogCardSvg, { width: 1200, fontsDir })
  const appleTouchPng = rasterizeSvgToPng(appleTouchSvg, { width: 180, fontsDir })
  const webManifest = renderWebManifest(siteConfig)

  return {
    'favicon.svg': Buffer.from(faviconSvg, 'utf8'),
    'og-card.svg': Buffer.from(ogCardSvg, 'utf8'),
    'og-card.png': Buffer.from(ogCardPng),
    'apple-touch-icon.png': Buffer.from(appleTouchPng),
    'manifest.webmanifest': Buffer.from(webManifest, 'utf8'),
  }
}
