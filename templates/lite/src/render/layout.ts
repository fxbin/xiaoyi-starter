import { escapeHtml, renderHeadHtml } from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'

export interface LayoutOptions {
  site: SiteConfig
  mode: 'preview' | 'live'
  title: string
  description: string
  canonicalPath?: string
  activeNav?: 'directory' | 'categories' | 'about' | 'privacy'
  forceNoIndex?: boolean
  bodyHtml: string
  cssHref: string
  scriptSrc?: string
  jsonLd?: Record<string, unknown>
}

export function renderLayout(options: LayoutOptions): string {
  const { site, mode, activeNav, cssHref, scriptSrc } = options
  const head = renderHeadHtml({
    site,
    title: options.title,
    description: options.description,
    canonicalPath: options.canonicalPath,
    forceNoIndex: options.forceNoIndex,
    mode,
    jsonLd: options.jsonLd,
  })

  const navItem = (href: string, label: string, key: LayoutOptions['activeNav']) =>
    `<a class="nav-link" href="${href}"${activeNav === key ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`

  const styleAttr = `--brand-accent:${escapeHtml(site.brand.accentColor)}`
  const scriptTag = scriptSrc ? `\n    <script type="module" src="${escapeHtml(scriptSrc)}"></script>` : ''

  return `<!doctype html>
<html lang="${escapeHtml(site.site.defaultLocale)}" data-preset="${escapeHtml(site.theme.preset)}" data-theme="${escapeHtml(site.theme.mode)}" data-env="${mode}" style="${styleAttr}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    ${head}
    <link rel="stylesheet" href="${escapeHtml(cssHref)}" />${scriptTag}
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to main content</a>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand-link" href="/">
          <span class="brand-mark" aria-hidden="true">${escapeHtml(site.brand.shortName)}</span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <nav class="header-nav" aria-label="Primary">
          ${navItem('/', 'Directory', 'directory')}
          ${navItem('/about/', 'Method', 'about')}
          ${navItem('/privacy/', 'Privacy', 'privacy')}
        </nav>
      </div>
    </header>
    <main id="main" class="shell page-main">
${options.bodyHtml}
    </main>
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div>
          <strong>${escapeHtml(site.brand.name)}</strong> · ${escapeHtml(site.brand.tagline)}
        </div>
        <div class="footer-links">
          <a href="/">Directory</a>
          <a href="/about/">Method &amp; Status</a>
          <a href="/privacy/">Privacy</a>
        </div>
      </div>
    </footer>
  </body>
</html>
`
}
