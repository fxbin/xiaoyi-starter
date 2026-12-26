/**
 * [INPUT]: 站点配置、行业组件、页面内容与语言。
 * [OUTPUT]: 静态页面、行业导航与体验方向属性。
 * [POS]: wiki 的预渲染入口。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
/**
 * Static HTML renderer for the Wiki / Knowledge Base template.
 * Emits 3-column editorial layout (left sidebar, center prose, right TOC),
 * bidirectional backlinks, previous/next links, offline search-index.json, and RSS 2.0.
 */
import { wikiProfile } from './profile.ts'
import {
  buildLocaleAlternates,
  getLocaleLabel,
  interpolate,
  localeOutputFile,
  localePath,
  resolveLocalizedSite,
} from '../lib/i18n.ts'
import { getWikiMessages } from '../lib/messages.ts'
import {
  escapeHtml,
  normalizeOrigin,
  renderBrandEntityJsonLd,
  renderHeadHtml,
  renderLlmsTxt,
  renderRobotsTxt,
  renderRssXml,
  renderSecurityHeaders,
  renderSitemapXml,
  type SitemapEntry,
} from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import type { WikiArticle, WikiDataByLocale, WikiSection } from '../lib/wiki-loader.ts'

function renderLocaleSwitcher(site: SiteConfig, activeLocale: string, basePath: string): string {
  if (site.site.supportedLocales.length <= 1) return ''
  const msg = getWikiMessages(activeLocale)
  const links = site.site.supportedLocales
    .map((loc) => {
      const href = localePath(basePath, loc, site.site.defaultLocale)
      const active = loc === activeLocale
      return `<a class="locale-pill" href="${escapeHtml(href)}" hreflang="${escapeHtml(loc)}" lang="${escapeHtml(loc)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(getLocaleLabel(loc))}</a>`
    })
    .join('\n          ')
  return `\n        <nav class="locale-switcher" aria-label="${escapeHtml(msg['nav.language'])}">\n          ${links}\n        </nav>`
}

function renderSidebarNav(
  sections: ReadonlyArray<WikiSection>,
  site: SiteConfig,
  locale: string,
  activeSlug?: string,
  activeSectionSlug?: string,
): string {
  const msg = getWikiMessages(locale)
  const localized = (p: string) => localePath(p, locale, site.site.defaultLocale)

  return `<nav class="wiki-sidebar-nav" aria-label="${escapeHtml(msg['nav.sections'])}">
${sections
  .map((section) => {
    const secHref = localized(`/sections/${section.slug}/`)
    const secActive = activeSectionSlug === section.slug
    const links = section.articles
      .map((article) => {
        const href = localized(`/articles/${article.slug}/`)
        const current = activeSlug === article.slug
        return `<li><a class="sidebar-link" href="${escapeHtml(href)}"${current ? ' aria-current="page"' : ''}>${escapeHtml(article.title)}</a></li>`
      })
      .join('\n')
    return `<div class="sidebar-group">
  <a class="sidebar-heading" href="${escapeHtml(secHref)}"${secActive ? ' aria-current="page"' : ''}>${escapeHtml(section.title)}</a>
  <ul class="sidebar-list">${links}</ul>
</div>`
  })
  .join('\n')}
</nav>`
}

function renderSearchWidget(locale: string, site: SiteConfig, placeholder: string): string {
  const msg = getWikiMessages(locale)
  const indexUrl = localePath('/search-index.json', locale, site.site.defaultLocale)
  return `<div class="wiki-search" data-wiki-search data-search-index="${escapeHtml(indexUrl)}" data-no-results="${escapeHtml(msg['search.noResults'])}" data-count-template="${escapeHtml(msg['search.resultCount'])}">
  <div class="wiki-search-row">
    <label class="sr-only" for="wiki-search-input">${escapeHtml(msg['search.label'])}</label>
    <input id="wiki-search-input" class="wiki-search-input" type="search" placeholder="${escapeHtml(placeholder)}" autocomplete="off" spellcheck="false" />
    <button type="button" class="wiki-search-clear" data-search-clear hidden>${escapeHtml(msg['search.clear'])}</button>
  </div>
  <p class="wiki-search-hint" data-search-hint>${escapeHtml(msg['search.hint'])}</p>
  <div class="wiki-search-results" data-search-results role="region" aria-live="polite" hidden></div>
</div>`
}

function renderDocument(options: {
  site: SiteConfig
  mode: 'preview' | 'live'
  locale: string
  basePath: string
  title: string
  description: string
  canonicalPath?: string
  activeNav: 'home' | 'privacy' | '404'
  forceNoIndex?: boolean
  cssHref: string
  searchScript?: string
  rssPath?: string
  mainHtml: string
  jsonLd?: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>
}): string {
  const { site, mode, locale, basePath, cssHref, searchScript } = options
  const msg = getWikiMessages(locale)
  const localized = (p: string) => localePath(p, locale, site.site.defaultLocale)
  const head = renderHeadHtml({
    site,
    title: options.title,
    description: options.description,
    locale,
    basePath,
    canonicalPath: options.canonicalPath,
    forceNoIndex: options.forceNoIndex,
    mode,
    rssPath: options.rssPath,
    jsonLd: options.jsonLd,
  })
  const styleAttr = `--brand-accent:${escapeHtml(site.brand.accentColor)}`
  const scriptTag = searchScript
    ? `\n    <script type="module" src="${escapeHtml(searchScript)}"></script>`
    : ''
  const switcher = renderLocaleSwitcher(site, locale, basePath)

  return `<!doctype html>
<html${site.wiki?.profile === 'game' ? ' data-game=""' : site.wiki?.profile === 'farm' ? ' data-farm=""' : ''} lang="${escapeHtml(locale)}" data-locale="${escapeHtml(locale)}" data-preset="${escapeHtml(site.theme.preset)}" data-theme="${escapeHtml(site.theme.mode)}" data-direction="${escapeHtml(site.theme.direction ?? '')}" data-env="${mode}" style="${styleAttr}">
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
          <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M1 25 12 7l4 7 5-8 10 19H1Zm5-3h10l-4-8zm13 0h7l-5-10-3 5z" fill="currentColor" fill-rule="evenodd"/></svg></span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <div class="header-right">
          <nav class="header-nav" aria-label="${escapeHtml(msg['nav.primary'])}">
            <a class="nav-link" href="${escapeHtml(localized('/'))}"${options.activeNav === 'home' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.home'])}</a>
            ${site.wiki?.profile==='farm' ? `<a class="nav-link" href="${escapeHtml(localized('/'))}#planting">Planting</a><a class="nav-link" href="${escapeHtml(localized('/'))}#gifts">Gifts</a>` : ''}
            ${site.wiki?.profile==='game' ? `<a class="nav-link" href="${escapeHtml(localized('/'))}#codex">Index</a><a class="nav-link" href="${escapeHtml(localized('/'))}#craft">Crafting</a>` : ''}
            <a class="nav-link" href="${escapeHtml(localized('/privacy/'))}"${options.activeNav === 'privacy' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.privacy'])}</a>
            <a class="nav-link" href="${escapeHtml(localized('/rss.xml'))}">${escapeHtml(msg['nav.rss'])}</a>
          </nav>${switcher}
        </div>
      </div>
    </header>
    <main id="main">
${options.mainHtml}
    </main>
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div><strong>${escapeHtml(site.brand.name)}</strong> · ${escapeHtml(site.brand.tagline)}</div>
        <div class="footer-links">
          <a href="${escapeHtml(localized('/'))}">${escapeHtml(msg['nav.home'])}</a>
          <a href="${escapeHtml(localized('/privacy/'))}">${escapeHtml(msg['nav.privacy'])}</a>
          <a href="${escapeHtml(localized('/rss.xml'))}">${escapeHtml(msg['nav.rss'])}</a>
        </div>
      </div>
    </footer>
  </body>
</html>
`
}

function renderArticleCard(
  article: WikiArticle,
  site: SiteConfig,
  locale: string,
  headingTag: 'h2' | 'h3' = 'h3',
): string {
  const href = localePath(`/articles/${article.slug}/`, locale, site.site.defaultLocale)
  const tagsHtml = article.tags
    .slice(0, 3)
    .map((tag) => `<span class="tag-pill">${escapeHtml(tag)}</span>`)
    .join('')
  return `<article class="wiki-card">
  <div class="wiki-card-meta">
    <span>${escapeHtml(article.section)}</span>
    <time datetime="${escapeHtml(article.updated)}">${escapeHtml(article.updated)}</time>
  </div>
  <${headingTag} class="wiki-card-title"><a href="${escapeHtml(href)}">${escapeHtml(article.title)}</a></${headingTag}>
  <p class="wiki-card-summary">${escapeHtml(article.summary)}</p>
  ${tagsHtml ? `<div class="tag-row">${tagsHtml}</div>` : ''}
</article>`
}

export function buildAllWikiPages(
  baseSite: SiteConfig,
  wikiData: WikiDataByLocale,
  mode: 'preview' | 'live',
  assets: { cssHref: string; searchScript?: string },
) {
  const defaultLocale = baseSite.site.defaultLocale
  const supportedLocales =
    baseSite.site.supportedLocales.length > 0 ? baseSite.site.supportedLocales : [defaultLocale]
  const origin = normalizeOrigin(baseSite.site.url)
  const alternatesFor = (basePath: string) =>
    origin && supportedLocales.length > 1
      ? buildLocaleAlternates(origin, basePath, supportedLocales, defaultLocale)
      : undefined

  const pages: Array<{ route: string; outputFile: string; html: string }> = []
  const sitemapEntries: Array<SitemapEntry & { title: string; description: string }> = []
  const resources: Record<string, string> = {}

  for (const locale of supportedLocales) {
    const site = resolveLocalizedSite(baseSite, locale)
    const msg = getWikiMessages(locale)
    const data = wikiData[locale] ?? wikiData[defaultLocale]
    const localized = (p: string) => localePath(p, locale, defaultLocale)
    const outFile = (f: string) => localeOutputFile(f, locale, defaultLocale)
    const rssPath = localized('/rss.xml')

    const wikiConfig = site.wiki ?? {
      heroEyebrow: 'Structured knowledge base',
      heroTitle: site.brand.name,
      heroDescription: site.brand.tagline,
      searchPlaceholder: 'Search articles, sections, or headings... (/)',
    }

    // Per-locale search index & RSS
    const searchIndexRel = outFile('search-index.json')
    resources[searchIndexRel] = JSON.stringify(data.searchIndex)

    const latestDate = data.articles
      .map((a) => a.updated)
      .sort()
      .at(-1)
    resources[outFile('rss.xml')] = renderRssXml({
      site,
      locale,
      feedPath: rssPath,
      lastBuildDate: latestDate,
      items: data.articles.map((article) => ({
        title: article.title,
        path: localized(`/articles/${article.slug}/`),
        description: article.summary,
        category: article.section,
        guid: `${locale}:${article.slug}`,
        pubDate: article.updated,
      })),
    })

    // Home / Wiki Hub

    const sectionCards = data.sections
      .map((sec,index) => {
        const href = localized(`/sections/${sec.slug}/`)
        const countLabel = interpolate(msg['home.articleCount'], { count: sec.articles.length })
        return `<a class="section-card" href="${escapeHtml(href)}">
  <span class="chapter-number" aria-hidden="true">${String(index+1).padStart(2,'0')} <span>↗</span></span>
  <div class="section-card-head">
    <strong>${escapeHtml(sec.title)}</strong>
    <span class="metric-pill">${escapeHtml(countLabel)}</span>
  </div>
  <p>${escapeHtml(sec.articles.map((a) => a.title).join(' · '))}</p>
</a>`
      })
      .join('\n')

    const articleCards = data.articles
      .map((article) => renderArticleCard(article, site, locale))
      .join('\n')

    const homeRoute = localized('/')
    const profile = wikiProfile(site, data, localized, mode)
    const homeMain = profile?.home(renderSearchWidget(locale,site,wikiConfig.searchPlaceholder)) ?? `<div class="shell field-hub">
        <div class="wiki-content">
          <section class="wiki-hero">
            <div class="atlas-art" aria-hidden="true"></div>
            <div class="eyebrow">${escapeHtml(wikiConfig.heroEyebrow)}</div>
            <h1 class="wiki-title">${escapeHtml(wikiConfig.heroTitle)}</h1>
            <p class="wiki-lead">${escapeHtml(wikiConfig.heroDescription)}</p>
            ${renderSearchWidget(locale, site, wikiConfig.searchPlaceholder)}
          </section>
          <section class="wiki-block">
            <div class="block-head">
              <h2>${escapeHtml(msg['home.sectionsTitle'])}</h2>
              <span class="metric-pill">${data.sections.length}</span>
            </div>
            <div class="section-grid">${sectionCards}</div>
          </section>
          <section class="wiki-block">
            <div class="block-head">
              <h2>${escapeHtml(msg['home.articlesTitle'])}</h2>
              <span class="metric-pill">${data.articles.length}</span>
            </div>
            <div class="wiki-card-grid">${articleCards}</div>
          </section>
        </div>
      </div>`

    pages.push({
      route: homeRoute,
      outputFile: outFile('index.html'),
      html: renderDocument({
        site,
        mode,
        locale,
        basePath: '/',
        title: wikiConfig.heroTitle,
        description: site.seo.defaultDescription,
        canonicalPath: homeRoute,
        activeNav: 'home',
        cssHref: assets.cssHref,
        searchScript: assets.searchScript,
        rssPath,
        mainHtml: homeMain,
        jsonLd: renderBrandEntityJsonLd({ ...site, site: { ...site.site, defaultLocale: locale } }),
      }),
    })
    sitemapEntries.push({
      path: homeRoute,
      lastmod: latestDate,
      title: site.brand.name,
      description: site.seo.defaultDescription,
      alternates: alternatesFor('/'),
    })

    // Section index pages
    for (const sec of data.sections) {
      const secBasePath = `/sections/${sec.slug}/`
      const secRoute = localized(secBasePath)
      const secSidebar = renderSidebarNav(data.sections, site, locale, undefined, sec.slug)
      const secDesc = `${sec.title} — ${interpolate(msg['section.count'], { count: sec.articles.length })}. ${sec.articles.map((a) => a.title).join(', ')}.`
      const secMain = `      <div class="shell wiki-shell wiki-shell-hub">
        <details class="wiki-mobile-nav">
          <summary>${escapeHtml(msg['nav.browseMenu'])}</summary>
          ${secSidebar}
        </details>
        <aside class="wiki-sidebar" aria-label="${escapeHtml(msg['nav.sections'])}">
          ${secSidebar}
        </aside>
        <div class="wiki-content">
          <nav class="breadcrumbs" aria-label="Breadcrumb">
            <a href="${escapeHtml(homeRoute)}">${escapeHtml(msg['nav.home'])}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">${escapeHtml(sec.title)}</span>
          </nav>
          <section class="wiki-hero">
            <div class="eyebrow">${escapeHtml(msg['section.eyebrow'])}</div>
            <h1 class="wiki-title">${escapeHtml(sec.title)}</h1>
            <p class="wiki-lead">${escapeHtml(interpolate(msg['section.count'], { count: sec.articles.length }))}</p>
          </section>
          <div class="wiki-card-grid">${sec.articles.map((a) => renderArticleCard(a, site, locale, 'h2')).join('\n')}</div>
          <div class="section-back"><a class="btn btn-secondary" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['section.backHome'])}</a></div>
        </div>
      </div>`

      pages.push({
        route: secRoute,
        outputFile: outFile(`sections/${sec.slug}/index.html`),
        html: renderDocument({
          site,
          mode,
          locale,
          basePath: secBasePath,
          title: `${sec.title} — ${msg['section.eyebrow']}`,
          description: secDesc.slice(0, 165),
          canonicalPath: secRoute,
          activeNav: 'home',
          cssHref: assets.cssHref,
          searchScript: assets.searchScript,
          rssPath,
          mainHtml: secMain,
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: msg['nav.home'], item: origin ? `${origin}${homeRoute}` : homeRoute },
              { '@type': 'ListItem', position: 2, name: sec.title, item: origin ? `${origin}${secRoute}` : secRoute },
            ],
          },
        }),
      })
      sitemapEntries.push({
        path: secRoute,
        lastmod: sec.articles.map((a) => a.updated).sort().at(-1),
        title: sec.title,
        description: secDesc.slice(0, 165),
        alternates: alternatesFor(secBasePath),
      })
    }

    // Article pages (3-column layout: left sidebar, center prose, right TOC)
    for (const article of data.articles) {
      const artBasePath = `/articles/${article.slug}/`
      const artRoute = localized(artBasePath)
      const secRoute = localized(`/sections/${article.sectionSlug}/`)
      const sidebar = renderSidebarNav(data.sections, site, locale, article.slug, article.sectionSlug)

      const tocHtml =
        article.toc.length > 0
          ? `<nav class="wiki-toc" aria-label="${escapeHtml(msg['article.toc'])}">
  <div class="toc-title">${escapeHtml(msg['article.toc'])}</div>
  <ul class="toc-list">
    ${article.toc
      .map(
        (entry) =>
          `<li class="toc-level-${entry.level}"><a href="#${escapeHtml(entry.id)}" data-toc-link="${escapeHtml(entry.id)}">${escapeHtml(entry.text)}</a></li>`,
      )
      .join('\n    ')}
  </ul>
</nav>`
          : ''

      const backlinksHtml =
        article.backlinks.length > 0
          ? `<ul class="backlinks-list">${article.backlinks
              .map(
                (b) =>
                  `<li><a href="${escapeHtml(localized(`/articles/${b.slug}/`))}"><strong>${escapeHtml(b.title)}</strong><span>${escapeHtml(b.section)}</span></a></li>`,
              )
              .join('')}</ul>`
          : `<p class="muted-note">${escapeHtml(msg['article.noBacklinks'])}</p>`

      const prevNextHtml = `<nav class="article-pager" aria-label="Article navigation">
  ${
    article.prev
      ? `<a class="pager-link" href="${escapeHtml(localized(`/articles/${article.prev.slug}/`))}"><span>${escapeHtml(msg['article.prev'])}</span><strong>${escapeHtml(article.prev.title)}</strong></a>`
      : '<div></div>'
  }
  ${
    article.next
      ? `<a class="pager-link pager-next" href="${escapeHtml(localized(`/articles/${article.next.slug}/`))}"><span>${escapeHtml(msg['article.next'])}</span><strong>${escapeHtml(article.next.title)}</strong></a>`
      : '<div></div>'
  }
</nav>`

      const editLink =
        wikiConfig.editBaseUrl
          ? `<a class="edit-link" href="${escapeHtml(wikiConfig.editBaseUrl.replaceAll('{slug}', article.slug))}" target="_blank" rel="noopener noreferrer">${escapeHtml(wikiConfig.editLabel ?? 'Edit this page')}</a>`
          : ''

      const fallbackBanner = article.isFallbackLocale
        ? `<p class="wiki-callout wiki-callout-note" role="note">${escapeHtml(msg['article.fallbackNote'])}</p>`
        : ''

      const artMain = `      <div class="shell wiki-shell wiki-shell-article">
        <details class="wiki-mobile-nav">
          <summary>${escapeHtml(msg['nav.browseMenu'])}</summary>
          ${sidebar}
        </details>
        <aside class="wiki-sidebar" aria-label="${escapeHtml(msg['nav.sections'])}">
          ${sidebar}
        </aside>
        <article class="wiki-article">
          <nav class="breadcrumbs" aria-label="Breadcrumb">
            <a href="${escapeHtml(homeRoute)}">${escapeHtml(msg['nav.home'])}</a>
            <span aria-hidden="true">/</span>
            <a href="${escapeHtml(secRoute)}">${escapeHtml(article.section)}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">${escapeHtml(article.title)}</span>
          </nav>
          <header class="article-header">
            <div class="eyebrow">${escapeHtml(article.section)}</div>
            <h1 class="wiki-title">${escapeHtml(article.title)}</h1>
            <p class="wiki-lead">${escapeHtml(article.summary)}</p>
            <div class="article-meta">
              <span>${escapeHtml(msg['article.updated'])} <time datetime="${escapeHtml(article.updated)}">${escapeHtml(article.updated)}</time></span>
              ${article.tags.map((t) => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}
              ${editLink}
            </div>
          </header>
          ${fallbackBanner}
          ${profile?.article(article) ?? ''}
          <div data-reading></div>
          ${tocHtml ? `<details class="inline-toc"><summary>${escapeHtml(msg['article.toc'])}</summary>${tocHtml}</details>` : ''}
          <div class="wiki-prose">
            ${article.html}
          </div>
          <div data-helpful></div>
          <section class="backlinks-panel">
            <h2>${escapeHtml(msg['article.backlinks'])}</h2>
            ${backlinksHtml}
          </section>
          ${prevNextHtml}
        </article>
        <aside class="wiki-toc-rail">${tocHtml}</aside>
      </div>`

      pages.push({
        route: artRoute,
        outputFile: outFile(`articles/${article.slug}/index.html`),
        html: renderDocument({
          site,
          mode,
          locale,
          basePath: artBasePath,
          title: article.title,
          description: article.summary,
          canonicalPath: artRoute,
          activeNav: 'home',
          cssHref: assets.cssHref,
          searchScript: assets.searchScript,
          rssPath,
          mainHtml: artMain,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'Article',
              headline: article.title,
              description: article.summary,
              dateModified: article.updated,
              inLanguage: locale,
              isPartOf: { '@type': 'WebSite', name: site.brand.name },
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: msg['nav.home'], item: origin ? `${origin}${homeRoute}` : homeRoute },
                { '@type': 'ListItem', position: 2, name: article.section, item: origin ? `${origin}${secRoute}` : secRoute },
                { '@type': 'ListItem', position: 3, name: article.title, item: origin ? `${origin}${artRoute}` : artRoute },
              ],
            },
          ],
        }),
      })
      sitemapEntries.push({
        path: artRoute,
        lastmod: article.updated,
        title: article.title,
        description: article.summary,
        alternates: alternatesFor(artBasePath),
      })
    }

    // Privacy page
    const privacyRoute = localized('/privacy/')
    const privacyMain = `      <div class="shell prose-page">
        <article class="prose-card">
          <div class="eyebrow">${escapeHtml(msg['privacy.eyebrow'])}</div>
          <h1 class="wiki-title">${escapeHtml(msg['privacy.h1'])}</h1>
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
        activeNav: 'privacy',
        cssHref: assets.cssHref,
        rssPath,
        mainHtml: privacyMain,
      }),
    })
    sitemapEntries.push({
      path: privacyRoute,
      lastmod: latestDate,
      title: msg['privacy.title'],
      description: site.privacy.summary,
      alternates: alternatesFor('/privacy/'),
    })
  }

  // Root 404.html (0 JS, always noindex)
  const defaultMsg = getWikiMessages(defaultLocale)
  const notFoundMain = `      <div class="shell prose-page">
        <section class="prose-card">
          <div class="eyebrow">${escapeHtml(defaultMsg['notFound.eyebrow'])}</div>
          <h1 class="wiki-title">${escapeHtml(defaultMsg['notFound.h1'])}</h1>
          <p class="wiki-lead">${escapeHtml(defaultMsg['notFound.body'])}</p>
          <div><a class="btn btn-primary" href="/">${escapeHtml(defaultMsg['notFound.backHome'])}</a></div>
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
      activeNav: '404',
      forceNoIndex: true,
      cssHref: assets.cssHref,
      mainHtml: notFoundMain,
    }),
  })

  resources['robots.txt'] = renderRobotsTxt(baseSite, mode)
  resources['sitemap.xml'] = renderSitemapXml(baseSite, sitemapEntries, mode)
  resources['llms.txt'] = renderLlmsTxt({ site: baseSite, pages: sitemapEntries })
  resources._headers = renderSecurityHeaders(mode)

  return { pages, resources }
}
