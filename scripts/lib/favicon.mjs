function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function getLuminance(hex) {
  const clean = hex.replace('#', '')
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function renderFaviconSvg({ name, shortName, accentColor }) {
  const label = escapeXml((shortName || name.slice(0, 2) || 'XY').slice(0, 2).toUpperCase())
  const fg = getLuminance(accentColor) > 0.58 ? '#171717' : '#ffffff'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeXml(name)}">
  <title>${escapeXml(name)}</title>
  <rect width="64" height="64" rx="16" fill="${accentColor}" />
  <text x="32" y="40" text-anchor="middle" font-family="Inter, Geist, -apple-system, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.04em" fill="${fg}">${label}</text>
</svg>
`
}

export function renderOgCardSvg({ name, shortName, tagline, accentColor, template }) {
  const fg = getLuminance(accentColor) > 0.58 ? '#171717' : '#ffffff'
  const safeName = escapeXml(name.slice(0, 42))
  const safeShort = escapeXml((shortName || name.slice(0, 2)).slice(0, 2).toUpperCase())
  const safeTagline = escapeXml(tagline.slice(0, 96))
  const badgeText = template === 'lite' ? 'TASK DIRECTORY' : 'LOCAL BROWSER TOOL'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${safeName}">
  <title>${safeName}</title>
  <rect width="1200" height="630" fill="#f7f7f8" />
  <rect x="56" y="56" width="1088" height="518" rx="28" fill="#ffffff" stroke="#e4e4e7" stroke-width="2" />
  <rect x="112" y="128" width="68" height="68" rx="18" fill="${accentColor}" />
  <text x="146" y="172" text-anchor="middle" font-family="Inter, Geist, -apple-system, sans-serif" font-size="26" font-weight="700" fill="${fg}">${safeShort}</text>
  <text x="204" y="154" font-family="Geist Mono, ui-monospace, monospace" font-size="18" font-weight="500" letter-spacing="0.08em" fill="#52525b">${badgeText}</text>
  <text x="204" y="184" font-family="Inter, Geist, -apple-system, sans-serif" font-size="22" font-weight="500" fill="#18181b">${safeName}</text>
  <text x="112" y="308" font-family="Inter, Geist, -apple-system, sans-serif" font-size="60" font-weight="700" letter-spacing="-0.03em" fill="#111113">${safeName}</text>
  <text x="112" y="372" font-family="Inter, Geist, -apple-system, sans-serif" font-size="28" font-weight="400" fill="#52525b">${safeTagline}</text>
  <line x1="112" y1="472" x2="1088" y2="472" stroke="#e4e4e7" stroke-width="2" />
  <text x="112" y="518" font-family="Geist Mono, ui-monospace, monospace" font-size="18" fill="#71717a">Fast static HTML · Zero trackers by default</text>
</svg>
`
}
