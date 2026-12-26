/**
 * [INPUT]: 本地路由、八语菜单、静态资源与页面正文。
 * [OUTPUT]: 导航、同语言首页链接、展示版本和头部元数据。
 * [POS]: 全站共用 HTML 外框与语言切换。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { languageMenu } from '../lib/language-menu.ts'
import { repo, lang, tag } from './show.ts'
import { localePath } from '../lib/i18n.ts'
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
  const t=lang(locale)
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

  const localeSwitcher = languageMenu(site,locale,basePath,msg['nav.language'])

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
            <a class="nav-link" href="${localized('/')}#templates">${msg['nav.directory']}</a>
            <a class="nav-link" href="${localized('/')}#collections">${t.collections}</a>
            ${navItem('/about/', msg['nav.method'], 'about')}
            ${submitNavLink}
          </nav>${localeSwitcher}<a class="git" href="${repo}">GitHub ↗</a>
        </div>
      </div>
    </header>
    <main id="main" class="shell page-main">
${options.bodyHtml}
    </main>
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div>
          <a href="${escapeHtml(localized('/'))}"><strong>${escapeHtml(site.brand.name)}</strong></a> · ${tag} · MIT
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
