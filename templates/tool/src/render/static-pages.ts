/**
 * [INPUT]: 站点配置、页面内容与语言。
 * [OUTPUT]: 静态页面和体验方向属性。
 * [POS]: tool 的预渲染入口。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {
  buildLocaleAlternates,
  getLocaleLabel,
  localeOutputFile,
  localePath,
  resolveLocalizedSite,
} from '../lib/i18n.ts'
import { getToolMessages } from '../lib/messages.ts'
import {
  escapeHtml,
  normalizeOrigin,
  renderBrandEntityJsonLd,
  renderHeadHtml,
  renderLlmsTxt,
  renderRobotsTxt,
  renderSecurityHeaders,
  renderSitemapXml,
  type SitemapEntry,
} from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import { cleanTextList, formatVisibleWhitespace, SAMPLE_TEXT } from '../lib/text-cleaner.ts'

function renderLocaleSwitcher(site: SiteConfig, activeLocale: string, basePath: string): string {
  if (site.site.supportedLocales.length <= 1) return ''
  const msg = getToolMessages(activeLocale)
  const links = site.site.supportedLocales
    .map((loc) => {
      const href = localePath(basePath, loc, site.site.defaultLocale)
      const active = loc === activeLocale
      return `<a class="locale-pill" href="${escapeHtml(href)}" hreflang="${escapeHtml(loc)}" lang="${escapeHtml(loc)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(getLocaleLabel(loc))}</a>`
    })
    .join('\n          ')
  return `\n        <nav class="locale-switcher" aria-label="${escapeHtml(msg['nav.language'])}">\n          ${links}\n        </nav>`
}

function renderChrome(
  site: SiteConfig,
  locale: string,
  basePath: string,
  active: 'tool' | 'privacy' | '404',
  mainInner: string,
  wrapInRoot = false,
): string {
  const msg = getToolMessages(locale)
  const localized = (path: string) => localePath(path, locale, site.site.defaultLocale)
  const nav = (href: string, label: string, key: 'tool' | 'privacy') =>
    `<a class="nav-link" href="${escapeHtml(localized(href))}"${active === key ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`

  const content = wrapInRoot ? `      <div id="root">${mainInner}</div>` : mainInner
  const switcher = renderLocaleSwitcher(site, locale, basePath)

  return `    <a class="skip-link" href="#main">${escapeHtml(msg['nav.skip'])}</a>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand-link" href="${escapeHtml(localized('/'))}">
          <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="currentColor"/><path d="M8 10h16M8 16h8M8 22h5M18 21l2 2 5-6" fill="none" stroke="var(--xy-on)" stroke-width="2.4" stroke-linecap="round"/></svg></span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <div class="header-right">
          <nav class="header-nav" aria-label="${escapeHtml(msg['nav.primary'])}">
            ${nav('/', msg['nav.tool'], 'tool')}
            ${nav('/privacy/', msg['nav.privacy'], 'privacy')}
          </nav>${switcher}
        </div>
      </div>
    </header>
    <main id="main">
${content}
    </main>
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div><strong>${escapeHtml(site.brand.name)}</strong> · ${escapeHtml(site.brand.tagline)}</div>
        <div class="footer-links">
          <a href="${escapeHtml(localized('/'))}">${escapeHtml(msg['nav.tool'])}</a>
          <a href="${escapeHtml(localized('/privacy/'))}">${escapeHtml(msg['nav.privacy'])}</a>
        </div>
      </div>
    </footer>`
}

function renderDocument(options: {
  site: SiteConfig
  mode: 'preview' | 'live'
  locale: string
  basePath: string
  title: string
  description: string
  canonicalPath?: string
  active: 'tool' | 'privacy' | '404'
  forceNoIndex?: boolean
  cssHref: string
  scriptSrc?: string
  mainHtml: string
  wrapInRoot?: boolean
  jsonLd?: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>
}): string {
  const { site, mode, locale, basePath, cssHref, scriptSrc, wrapInRoot } = options
  const head = renderHeadHtml({
    site,
    title: options.title,
    description: options.description,
    locale,
    basePath,
    canonicalPath: options.canonicalPath,
    forceNoIndex: options.forceNoIndex,
    mode,
    jsonLd: options.jsonLd,
  })
  const styleAttr = `--brand-accent:${escapeHtml(site.brand.accentColor)}`
  const scriptTag = scriptSrc ? `\n    <script type="module" src="${escapeHtml(scriptSrc)}"></script>` : ''
  const body = renderChrome(site, locale, basePath, options.active, options.mainHtml, wrapInRoot)

  return `<!doctype html>
<html lang="${escapeHtml(locale)}" data-locale="${escapeHtml(locale)}" data-preset="${escapeHtml(site.theme.preset)}" data-theme="${escapeHtml(site.theme.mode)}" data-direction="${escapeHtml(site.theme.direction ?? '')}" data-env="${mode}" style="${styleAttr}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    ${head}
    <link rel="stylesheet" href="${escapeHtml(cssHref)}" />${scriptTag}
  </head>
  <body>
${body}
  </body>
</html>
`
}

export function buildAllToolPages(
  baseSite: SiteConfig,
  mode: 'preview' | 'live',
  assets: { cssHref: string; appScript?: string },
) {
  const defaultLocale = baseSite.site.defaultLocale
  const supportedLocales =
    baseSite.site.supportedLocales.length > 0 ? baseSite.site.supportedLocales : [defaultLocale]
  const origin = normalizeOrigin(baseSite.site.url)
  const sampleResult = cleanTextList(SAMPLE_TEXT)
  const alternatesFor = (basePath: string) =>
    origin && supportedLocales.length > 1
      ? buildLocaleAlternates(origin, basePath, supportedLocales, defaultLocale)
      : undefined

  const pages: Array<{ route: string; outputFile: string; html: string }> = []
  const sitemapEntries: Array<SitemapEntry & { title: string; description: string }> = []

  for (const locale of supportedLocales) {
    const site = resolveLocalizedSite(baseSite, locale)
    const msg = getToolMessages(locale)
    const localized = (p: string) => localePath(p, locale, defaultLocale)
    const outFile = (f: string) => localeOutputFile(f, locale, defaultLocale)

    const toolConfig = site.tool ?? {
      heroEyebrow: 'Local browser utility',
      heroTitle: 'Clean and deduplicate text lists',
      heroDescription: site.brand.tagline,
      privacyBadge: 'Runs locally in your browser · Input text never leaves your device',
      downloadFilename: 'cleaned-list.txt',
    }

    const statusText = (row: (typeof sampleResult.diffRows)[number]) => {
      if (row.status === 'trimmed') return msg['status.trimmed']
      if (row.status === 'removed-empty') return msg['status.removedEmpty']
      if (row.status === 'removed-duplicate') {
        return row.firstSeenLine
          ? msg['status.duplicateOf'].replace('{line}', String(row.firstSeenLine))
          : msg['status.removedDuplicate']
      }
      return msg['status.kept']
    }

    const sampleRowsHtml = sampleResult.diffRows
      .map(
        (row) =>
          `<tr><td class="diff-mono">${row.lineNumber}</td><td class="diff-mono">${escapeHtml(formatVisibleWhitespace(row.raw))}</td><td>${escapeHtml(statusText(row))}</td><td class="diff-mono">${row.processed === null ? '—' : escapeHtml(formatVisibleWhitespace(row.processed))}</td></tr>`,
      )
      .join('')

    const homeFallbackHtml = `<div class="shell tool-main">
        <section class="tool-intro">
          <div>
            <div class="eyebrow">${escapeHtml(toolConfig.heroEyebrow)}</div>
            <h1 class="tool-title">${escapeHtml(toolConfig.heroTitle)}</h1>
            <p class="tool-lead">${escapeHtml(toolConfig.heroDescription)}</p>
          </div>
          <div class="privacy-pill">${escapeHtml(toolConfig.privacyBadge)}</div>
        </section>
        <noscript>
          <p class="noscript-note">${escapeHtml(msg['fallback.noscript'])}</p>
        </noscript>
        <section class="diff-panel">
          <div class="diff-header">
            <h2>${escapeHtml(msg['fallback.exampleTitle'])}</h2>
            <span class="metric-pill">${escapeHtml(msg['fallback.exampleBadge'])}</span>
          </div>
          <div class="table-scroll">
            <table class="diff-table">
              <thead><tr><th scope="col">${escapeHtml(msg['diff.colNum'])}</th><th scope="col">${escapeHtml(msg['diff.colInput'])}</th><th scope="col">${escapeHtml(msg['diff.colStatus'])}</th><th scope="col">${escapeHtml(msg['diff.colResult'])}</th></tr></thead>
              <tbody>${sampleRowsHtml}</tbody>
            </table>
          </div>
        </section>
      </div>`

    const homeRoute = localized('/')
    pages.push({
      route: homeRoute,
      outputFile: outFile('index.html'),
      html: renderDocument({
        site,
        mode,
        locale,
        basePath: '/',
        title: toolConfig.heroTitle,
        description: site.seo.defaultDescription,
        canonicalPath: homeRoute,
        active: 'tool',
        cssHref: assets.cssHref,
        scriptSrc: assets.appScript,
        mainHtml: homeFallbackHtml,
        wrapInRoot: true,
        jsonLd: [
          ...renderBrandEntityJsonLd({ ...site, site: { ...site.site, defaultLocale: locale } }),
          {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: site.brand.name,
            description: site.seo.defaultDescription,
            applicationCategory: 'UtilitiesApplication',
            operatingSystem: 'Web browser',
            inLanguage: locale,
            isAccessibleForFree: true,
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
            },
          },
        ],
      }),
    })
    sitemapEntries.push({
      path: homeRoute,
      title: site.brand.name,
      description: site.seo.defaultDescription,
      alternates: alternatesFor('/'),
    })

    const privacyRoute = localized('/privacy/')
    const privacyMain = `      <div class="shell tool-main">
        <article class="prose-card">
          <div class="eyebrow">${escapeHtml(msg['privacy.eyebrow'])}</div>
          <h1 class="tool-title">${escapeHtml(msg['privacy.h1'])}</h1>
          <section>
            <h2>${escapeHtml(msg['privacy.s1Title'])}</h2>
            <p>${escapeHtml(site.privacy.summary)}</p>
          </section>
          <section>
            <h2>${escapeHtml(msg['privacy.s2Title'])}</h2>
            <p>${escapeHtml(msg['privacy.s2Body'])}</p>
          </section>
          <section>
            <h2>${escapeHtml(msg['privacy.s3Title'])}</h2>
            <p>${escapeHtml(site.privacy.analyticsNote)}</p>
            <ul>
              <li>${escapeHtml(msg['privacy.flagLogin'])}: ${escapeHtml(site.features.login ? msg['privacy.enabled'] : msg['privacy.disabled'])}</li>
              <li>${escapeHtml(msg['privacy.flagPayments'])}: ${escapeHtml(site.features.payments ? msg['privacy.enabled'] : msg['privacy.disabled'])}</li>
              <li>${escapeHtml(msg['privacy.flagAi'])}: ${escapeHtml(site.features.ai ? msg['privacy.enabled'] : msg['privacy.disabled'])}</li>
              <li>${escapeHtml(msg['privacy.flagAds'])}: ${escapeHtml(site.features.ads ? msg['privacy.enabled'] : msg['privacy.disabled'])}</li>
              <li>${escapeHtml(msg['privacy.flagAnalytics'])}: ${escapeHtml(site.features.thirdPartyAnalytics ? msg['privacy.enabled'] : msg['privacy.disabled'])}</li>
            </ul>
          </section>
          <section>
            <h2>${escapeHtml(msg['privacy.s4Title'])}</h2>
            <p>${escapeHtml(msg['privacy.contactPrefix'])} <a href="mailto:${escapeHtml(site.brand.contactEmail)}">${escapeHtml(site.brand.contactEmail)}</a>.</p>
          </section>
          <div><a class="btn btn-secondary" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['privacy.back'])}</a></div>
        </article>
      </div>`

    pages.push({
      route: privacyRoute,
      outputFile: outFile('privacy/index.html'),
      html: renderDocument({
        site,
        mode,
        locale,
        basePath: '/privacy/',
        title: msg['privacy.title'],
        description: site.privacy.summary,
        canonicalPath: privacyRoute,
        active: 'privacy',
        cssHref: assets.cssHref,
        mainHtml: privacyMain,
      }),
    })
    sitemapEntries.push({
      path: privacyRoute,
      title: msg['privacy.title'],
      description: site.privacy.summary,
      alternates: alternatesFor('/privacy/'),
    })
  }

  // Single root 404 page (404.html) — ZERO JS, always noindex
  const defaultMsg = getToolMessages(defaultLocale)
  const extraLocaleLinks =
    supportedLocales.length > 1
      ? supportedLocales
          .filter((loc) => loc !== defaultLocale)
          .map(
            (loc) =>
              `<a class="btn btn-secondary" href="${escapeHtml(localePath('/', loc, defaultLocale))}" hreflang="${escapeHtml(loc)}">${escapeHtml(getLocaleLabel(loc))}</a>`,
          )
          .join('\n            ')
      : ''
  const notFoundMain = `      <div class="shell tool-main">
        <section class="prose-card">
          <div class="eyebrow">${escapeHtml(defaultMsg['notFound.eyebrow'])}</div>
          <h1 class="tool-title">${escapeHtml(defaultMsg['notFound.h1'])}</h1>
          <p class="tool-lead">${escapeHtml(defaultMsg['notFound.body'])}</p>
          <div class="detail-actions">
            <a class="btn btn-primary" href="/">${escapeHtml(defaultMsg['notFound.openTool'])}</a>
            <a class="btn btn-secondary" href="/privacy/">${escapeHtml(defaultMsg['notFound.privacy'])}</a>
            ${extraLocaleLinks}
          </div>
        </section>
      </div>`

  pages.push({
    route: '/404.html',
    outputFile: '404.html',
    html: renderDocument({
      site: baseSite,
      mode,
      locale: defaultLocale,
      basePath: '/',
      title: defaultMsg['notFound.title'],
      description: defaultMsg['notFound.description'],
      active: '404',
      forceNoIndex: true,
      cssHref: assets.cssHref,
      mainHtml: notFoundMain,
    }),
  })

  const resources: Record<string, string> = {
    'robots.txt': renderRobotsTxt(baseSite, mode),
    'sitemap.xml': renderSitemapXml(baseSite, sitemapEntries, mode),
    'llms.txt': renderLlmsTxt({ site: baseSite, pages: sitemapEntries }),
    _headers: renderSecurityHeaders(mode),
  }

  return { pages, resources }
}
