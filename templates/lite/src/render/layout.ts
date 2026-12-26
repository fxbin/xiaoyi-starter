/**
 * [INPUT]: 站点配置、页面内容与语言。
 * [OUTPUT]: 静态页面和体验方向属性。
 * [POS]: lite 的预渲染入口。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { getLocaleLabel, localePath } from '../lib/i18n.ts'
import { getLiteMessages } from '../lib/messages.ts'
import { escapeHtml, renderHeadHtml } from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'

export interface LayoutOptions {
  site: SiteConfig
  mode: 'preview' | 'live'
  locale: string
  basePath: string
  title: string
  description: string
  canonicalPath?: string
  activeNav?: 'directory' | 'categories' | 'about' | 'privacy'
  forceNoIndex?: boolean
  bodyHtml: string
  cssHref: string
  scriptSrc?: string
  rssPath?: string
  jsonLd?: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>
}

export function renderLayout(options: LayoutOptions): string {
  const { site, mode, locale, basePath, activeNav, cssHref, scriptSrc, rssPath } = options
  const msg = getLiteMessages(locale)
  const defaultLocale = site.site.defaultLocale
  const localized = (path: string) => localePath(path, locale, defaultLocale)
  const head = renderHeadHtml({
    site,
    title: options.title,
    description: options.description,
    locale,
    basePath,
    canonicalPath: options.canonicalPath,
    forceNoIndex: options.forceNoIndex,
    mode,
    rssPath,
    jsonLd: options.jsonLd,
  })

  const navItem = (href: string, label: string, key: LayoutOptions['activeNav']) =>
    `<a class="nav-link" href="${escapeHtml(localized(href))}"${activeNav === key ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`

  const submitUrl = site.directory?.submitUrl
  const submitLabel = site.directory?.submitLabel ?? 'Submit resource'
  const submitExternal = submitUrl?.startsWith('https://') ?? false
  const submitNavLink = submitUrl
    ? `\n          <a class="nav-link" href="${escapeHtml(submitUrl)}"${submitExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(submitLabel)}${submitExternal ? ' ↗' : ''}</a>`
    : ''
  const submitFooterLink = submitUrl
    ? `\n          <a href="${escapeHtml(submitUrl)}"${submitExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(submitLabel)}${submitExternal ? ' ↗' : ''}</a>`
    : ''

  const localeSwitcher =
    site.site.supportedLocales.length > 1
      ? `\n        <nav class="locale-switcher" aria-label="${escapeHtml(msg['nav.language'])}">\n          ${site.site.supportedLocales
          .map((loc) => {
            const href = localePath(basePath, loc, defaultLocale)
            const active = loc === locale
            return `<a class="locale-pill" href="${escapeHtml(href)}" hreflang="${escapeHtml(loc)}" lang="${escapeHtml(loc)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(getLocaleLabel(loc))}</a>`
          })
          .join('\n          ')}\n        </nav>`
      : ''

  const styleAttr = `--brand-accent:${escapeHtml(site.brand.accentColor)}`
  const scriptTag = scriptSrc ? `\n    <script type="module" src="${escapeHtml(scriptSrc)}"></script>` : ''

  return `<!doctype html>
<html lang="${escapeHtml(locale)}" data-locale="${escapeHtml(locale)}" data-preset="${escapeHtml(site.theme.preset)}" data-theme="${escapeHtml(site.theme.mode)}" data-direction="${escapeHtml(site.theme.direction ?? '')}" data-env="${mode}" style="${styleAttr}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    ${head}
    <link rel="stylesheet" href="${escapeHtml(cssHref)}" />${scriptTag}
  </head>
  <body>
    <a class="skip-link" href="#main">${escapeHtml(msg['nav.skip'])}</a>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand-link" href="${escapeHtml(localized('/'))}">
          <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M2 10 16 3l14 7-14 7zm0 6 4-2 10 5 10-5 4 2-14 7zm0 6 4-2 10 5 10-5 4 2-14 7z" fill="currentColor"/></svg></span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <div class="header-right">
          <nav class="header-nav" aria-label="${escapeHtml(msg['nav.primary'])}">
            ${navItem('/', msg['nav.directory'], 'directory')}
            ${navItem('/about/', msg['nav.method'], 'about')}
            ${navItem('/privacy/', msg['nav.privacy'], 'privacy')}${submitNavLink}
          </nav>${localeSwitcher}
        </div>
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
          <a href="${escapeHtml(localized('/'))}">${escapeHtml(msg['nav.directory'])}</a>
          <a href="${escapeHtml(localized('/about/'))}">${escapeHtml(msg['about.title'])}</a>
          <a href="${escapeHtml(localized('/privacy/'))}">${escapeHtml(msg['nav.privacy'])}</a>
          <a href="${escapeHtml(localized('/rss.xml'))}">${escapeHtml(msg['nav.rss'])}</a>${submitFooterLink}
        </div>
      </div>
    </footer>
  </body>
</html>
`
}
