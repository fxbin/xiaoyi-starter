/**
 * [INPUT]: 六份配置索引、八语说明和静态资源。
 * [OUTPUT]: 含创作示例链接和官网来源的模板库、专题、教程、隐私和订阅源。
 * [POS]: Lite 生成器按语言预渲染，演示脚本只在详情加载。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {
  buildLocaleAlternates,
  getLocaleLabel,
  interpolate,
  localeOutputFile,
  localePath,
  resolveLocalizedSite,
} from '../lib/i18n.ts'
import { getLiteMessages, type LiteDictionary } from '../lib/messages.ts'
import {
  escapeHtml,
  normalizeOrigin,
  renderBrandEntityJsonLd,
  renderLlmsTxt,
  renderRobotsTxt,
  renderRssXml,
  renderSecurityHeaders,
  renderSitemapXml,
  type SitemapEntry,
} from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import { guide, example, collections, topics, lang, release, tag, repo, decision } from './show.ts'
import { cover } from './cover.ts'
import { renderLayout } from './layout.ts'
import { type DirectoryDataset, type DirectoryItem, getCategories } from './types.ts'

function localizeItem(item: DirectoryItem, locale: string, defaultLocale: string) {
  const translation = locale !== defaultLocale ? item.translations?.[locale] : undefined
  return {
    title: translation?.title ?? item.title,
    summary: translation?.summary ?? item.summary,
    check: translation?.check ?? item.check,
    isTranslated: locale === defaultLocale || Boolean(translation),
  }
}

function renderCard(
  item: DirectoryItem,
  sourceLabel: string,
  locale: string,
  defaultLocale: string,
  msg: LiteDictionary,
): string {
  const loc = localizeItem(item, locale, defaultLocale)
  const searchBlob = [
    loc.title,
    item.title,
    item.name,
    item.id,
    item.repository,
    item.category,
    loc.summary,
    item.summary,
    loc.check,
    item.check,
    item.licenseSignal,
    item.ownerProject ? 'owner project' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  const detailHref = localePath(`/templates/${item.slug}/`, locale, defaultLocale)
  const t=lang(locale)
  return `<article class="skill-card" data-skill-card data-key="${escapeHtml(item.id)}" data-category="${escapeHtml(item.categorySlug)}" data-owner-project="false" data-search="${escapeHtml(searchBlob)}">
    ${cover(item.name,item.id)}
    <div class="card-top"><small>${escapeHtml(item.category)}</small><span>${escapeHtml(item.name)}.json</span></div>
    <h2 class="card-title"><a href="${escapeHtml(detailHref)}">${escapeHtml(loc.title)}</a></h2>
    <p class="card-summary">${escapeHtml(loc.summary)}</p>
    <div class="card-footer"><span>${escapeHtml(msg['card.inspectDetails'])} →</span><a href="/${escapeHtml(item.name)}.json" download title="${escapeHtml(sourceLabel)}">${t.getJSON} ↓</a></div>
  </article>`
}

export interface RenderAssets {
  cssHref: string
  directoryScript?: string
  detailScript?: string
}

export interface BuiltPage {
  route: string
  outputFile: string
  html: string
}

export function buildAllLitePages(
  baseSite: SiteConfig,
  dataset: DirectoryDataset,
  mode: 'preview' | 'live',
  assets: RenderAssets,
): { pages: BuiltPage[]; resources: Record<string, string> } {
  const defaultLocale = baseSite.site.defaultLocale
  const supportedLocales =
    baseSite.site.supportedLocales.length > 0 ? baseSite.site.supportedLocales : [defaultLocale]
  const origin = normalizeOrigin(baseSite.site.url)
  const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(dataset.asOf ?? '') ? dataset.asOf : undefined
  const categories = getCategories(dataset.items)
  const pages: BuiltPage[] = []
  const resources: Record<string, string> = {}
  const sitemapEntries: Array<SitemapEntry & { title: string; description: string }> = []

  const absoluteOrPath = (routePath: string) => (origin ? `${origin}${routePath}` : routePath)
  const alternatesFor = (basePath: string) =>
    origin && supportedLocales.length > 1
      ? buildLocaleAlternates(origin, basePath, supportedLocales, defaultLocale)
      : undefined

  for (const locale of supportedLocales) {
    const site = resolveLocalizedSite(baseSite, locale)
    const msg = getLiteMessages(locale)
    const t=lang(locale)
    const localized = (p: string) => localePath(p, locale, defaultLocale)
    const outFile = (f: string) => localeOutputFile(f, locale, defaultLocale)
    const rssRoute = localized('/rss.xml')
    const rssOutFile = outFile('rss.xml')

    const dirConfig = site.directory ?? {
      heroEyebrow: 'Task directory',
      heroTitle: site.brand.name,
      heroDescription: site.brand.tagline,
      searchPlaceholder: 'Search tasks, names, repositories, or categories...',
      sourceLabel: 'Original source',
      sampleNotice: 'Metadata-only catalog. Untested entries are labeled honestly.',
    }

    const makeItemListJsonLd = (name: string, items: ReadonlyArray<DirectoryItem>) => ({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name,
      numberOfItems: items.length,
      itemListElement: items.map((entry, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: localizeItem(entry, locale, defaultLocale).title,
        url: absoluteOrPath(localized(`/templates/${entry.slug}/`)),
      })),
    })

    const makeBreadcrumbJsonLd = (crumbs: ReadonlyArray<{ name: string; path: string }>) => ({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((crumb, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: crumb.name,
        item: absoluteOrPath(crumb.path),
      })),
    })

    const reportIssueTemplate = site.directory?.reportIssueUrl
    const reportIssueLabel = site.directory?.reportIssueLabel ?? 'Report broken link'

    // 1. Homepage (/ or /<locale>/)
    const homeBase = '/'
    const homeRoute = localized(homeBase)
    const categoryPills = [

      `<a class="pill motion-press is-active" href="${escapeHtml(homeRoute)}" data-category-pill="" aria-current="true">${escapeHtml(msg['home.all'])} <span class="pill-count">${dataset.items.length}</span></a>`,
      ...categories.map(
        (cat) =>
          `<a class="pill motion-press" href="${escapeHtml(localized(`/categories/${cat.slug}/`))}" data-category-pill="${escapeHtml(cat.slug)}">${escapeHtml(cat.name)} <span class="pill-count">${cat.count}</span></a>`,
      ),
    ].join('\n            ')

    const cardsHtml = dataset.items
      .map((item) => renderCard(item, dirConfig.sourceLabel, locale, defaultLocale, msg))
      .join('\n      ')
    const headline=escapeHtml(dirConfig.heroTitle).replace(/([.。]|，)\s*(?=.)/,'$1<br>').replace(/([.。])$/,'<em>$1</em>')
    const homeBody = `<div class="collection">
      <section class="directory-hero">
        <div class="intro">
          <a class="stamp" href="${release}"><i></i> ${tag.toUpperCase()} &nbsp; / &nbsp; ${escapeHtml(dirConfig.heroEyebrow)} ↗</a>
          <h1>${headline}</h1>
          <p class="page-lead">${escapeHtml(dirConfig.heroDescription)}</p>
          <div class="choices"><a class="primary" href="#templates">${t.explore} ↓</a><a class="secondary" href="${localized('/about/')}">${t.quick} →</a></div>
          <p class="built-with studio-examples"><a href="${repo}/blob/${tag}/examples/app-invitation.json">${escapeHtml(t.invitation)} ↗</a> · <a href="${repo}/blob/${tag}/examples/tool-image.json">${escapeHtml(t.imageStudio)} ↗</a></p>
          <p class="built-with">${escapeHtml(t.builtWith)} <a href="${repo}/tree/main/website">${escapeHtml(t.sourceCode)} ↗</a></p>
        </div>
        <div class="blueprint"><img width="540" height="390" src="/layers.svg" alt=""/></div>
      </section>
      <div id="templates" class="titlebar"><h2>${t.library} <sup>0${dataset.items.length}</sup></h2></div>
      <section class="controls-panel" aria-label="${escapeHtml(msg['home.filterAria'])}">
        <form class="search-row" action="${escapeHtml(homeRoute)}" method="get" data-filter-form data-home-path="${escapeHtml(homeRoute)}">
          <div class="search-field">
            <label class="sr-only" for="directory-search">${escapeHtml(msg['home.searchLabel'])}</label>
            <input id="directory-search" name="q" type="search" class="search-input" placeholder="${escapeHtml(dirConfig.searchPlaceholder)}" autocomplete="off" data-search-input />
            <span class="search-kbd" aria-hidden="true" data-search-kbd>/</span>
          </div>
          <button type="submit" class="btn btn-secondary motion-press visually-hidden-search-btn">${escapeHtml(msg['home.searchBtn'])}</button>
          <button type="button" class="btn btn-secondary motion-press" data-clear-filters hidden>${escapeHtml(msg['home.clearFilters'])}</button>
        </form>
        <nav class="category-strip" aria-label="${escapeHtml(msg['home.categoryAria'])}">
            ${categoryPills}
        </nav>
        <div class="result-summary">
          <span data-result-count aria-live="polite" data-showing-template="${escapeHtml(msg['home.showing'])}" data-showing-filtered-template="${escapeHtml(msg['home.showingFiltered'])}">${escapeHtml(interpolate(msg['home.showing'], { visible: dataset.items.length, total: dataset.items.length }))}</span>
          <div data-view-controls></div>
        </div>
      </section>

      <section class="entries" aria-label="${escapeHtml(msg['home.entriesAria'])}">
        <div class="card-grid" data-card-grid>
      ${cardsHtml}
        </div>
        <div class="empty-state" data-empty-state hidden>
          <h2>${escapeHtml(msg['home.emptyTitle'])}</h2>
          <p>${escapeHtml(interpolate(msg['home.emptyBody'], { total: dataset.items.length }))}</p>
          <button type="button" class="btn btn-primary motion-press" data-empty-clear>${escapeHtml(msg['home.clearFilters'])}</button>
        </div>
      </section>

      </div>${collections(locale,homeRoute)}`

    pages.push({
      route: homeRoute,
      outputFile: outFile('index.html'),
      html: renderLayout({
        site,
        mode,
        locale,
        basePath: homeBase,
        title: t.seoTitle,
        description: site.seo.defaultDescription,
        canonicalPath: homeRoute,
        activeNav: 'directory',
        bodyHtml: homeBody,
        cssHref: assets.cssHref,
        scriptSrc: assets.directoryScript,
        rssPath: rssRoute,
        jsonLd: [
          ...renderBrandEntityJsonLd({ ...site, site: { ...site.site, defaultLocale: locale } }),
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: site.brand.name,
            description: site.seo.defaultDescription,
            inLanguage: locale,
          },
          makeItemListJsonLd(site.brand.name, dataset.items),
        ],
      }),
    })
    sitemapEntries.push({
      path: homeRoute,
      title: site.brand.name,
      description: site.seo.defaultDescription,
      lastmod,
      alternates: alternatesFor(homeBase),
    })

    // ---- 按项目目标跨模板组合 ----
    for (const group of topics(locale,homeRoute)){
      const items=dataset.items.filter(item=>group.names.includes(item.name))
      const basePath='/collections/'+group.key+'/'
      const route=localized(basePath)
      const bodyHtml=`<nav class="breadcrumb"><a href="${homeRoute}#collections">← ${t.collections}</a></nav>
         <section class="directory-hero"><h1 class="page-title">${group.title}</h1><p class="page-lead">${decision(group.key,locale)}</p></section>
         <div class="card-grid">${items.map(item=>renderCard(item,dirConfig.sourceLabel,locale,defaultLocale,msg)).join('')}</div>
         ${collections(locale,homeRoute)}`
      pages.push({route,outputFile:outFile('collections/'+group.key+'/index.html'),html:renderLayout({
        site,mode,locale,basePath,title:group.title,description:decision(group.key,locale),canonicalPath:route,
        bodyHtml,cssHref:assets.cssHref,rssPath:rssRoute,jsonLd:[makeItemListJsonLd(group.title,items),
        makeBreadcrumbJsonLd([{name:site.brand.name,path:homeRoute},{name:group.title,path:route}])],
      })})
      sitemapEntries.push({path:route,title:group.title,description:decision(group.key,locale),lastmod,alternates:alternatesFor(basePath)})
    }
    // 2. Category pages — ZERO JS
    for (const cat of categories) {
      const items = dataset.items.filter((item) => item.categorySlug === cat.slug)
      const basePath = `/categories/${cat.slug}/`
      const route = localized(basePath)
      const description = interpolate(msg['cat.description'], {
        count: items.length,
        category: cat.name,
      })
      const categoryIntro=description+' '+localizeItem(items[0],locale,defaultLocale).summary
      const pills = [
        `<a class="pill" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['home.all'])} <span class="pill-count">${dataset.items.length}</span></a>`,
        ...categories.map((c) => {
          const href = localized(`/categories/${c.slug}/`)
          return `<a class="pill${c.slug === cat.slug ? ' is-active' : ''}" href="${escapeHtml(href)}"${c.slug === cat.slug ? ' aria-current="page"' : ''}>${escapeHtml(c.name)} <span class="pill-count">${c.count}</span></a>`
        }),
      ].join('\n          ')

      const bodyHtml = `      <nav class="breadcrumb" aria-label="${escapeHtml(msg['nav.breadcrumb'])}">
        <a href="${escapeHtml(homeRoute)}">${escapeHtml(msg['nav.directory'])}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(cat.name)}</span>
      </nav>
      <section class="directory-hero">
        <div class="eyebrow">${escapeHtml(msg['cat.eyebrow'])}</div>
        <h1 class="page-title">${escapeHtml(cat.name)}</h1>
        <p class="page-lead">${escapeHtml(categoryIntro)}</p>
      </section>
      <nav class="category-strip" aria-label="${escapeHtml(msg['home.categoryAria'])}" style="margin-bottom:1.25rem">
          ${pills}
      </nav>
      <div class="card-grid">
      ${items.map((item) => renderCard(item, dirConfig.sourceLabel, locale, defaultLocale, msg)).join('\n      ')}
      </div>
      <div class="detail-actions">
        <a class="btn btn-secondary" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['cat.back'])}</a>
      </div>`

      pages.push({
        route,
        outputFile: outFile(`categories/${cat.slug}/index.html`),
        html: renderLayout({
          site,
          mode,
          locale,
          basePath,
          title: interpolate(msg['cat.titleSuffix'], { category: cat.name }),
          description: categoryIntro,
          canonicalPath: route,
          activeNav: 'categories',
          bodyHtml,
          cssHref: assets.cssHref,
          rssPath: rssRoute,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: interpolate(msg['cat.titleSuffix'], { category: cat.name }),
              description: categoryIntro,
              inLanguage: locale,
            },
            makeItemListJsonLd(interpolate(msg['cat.titleSuffix'], { category: cat.name }), items),
            makeBreadcrumbJsonLd([
              { name: msg['nav.directory'], path: homeRoute },
              { name: cat.name, path: route },
            ]),
          ],
        }),
      })
      sitemapEntries.push({
        path: route,
        title: cat.name,
        description: categoryIntro,
        lastmod,
        alternates: alternatesFor(basePath),
      })
    }

    // 3. Detail pages — minimal detail.js
    for (const item of dataset.items) {
      const loc = localizeItem(item, locale, defaultLocale)
      const basePath = `/templates/${item.slug}/`
      const route = localized(basePath)
      const categoryRoute = localized(`/categories/${item.categorySlug}/`)
      const group=topics(locale,homeRoute).find(g=>g.names.includes(item.name))
      const related=dataset.items.filter(other=>other.id!==item.id && group?.names.includes(other.name))

      const sourceAction = item.source
        ? `<a class="btn btn-primary motion-press" href="${escapeHtml(item.source)}" target="_blank" rel="noopener noreferrer" data-source-link="detail" data-item-id="${escapeHtml(item.id)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">${escapeHtml(dirConfig.sourceLabel)} ↗</a>`
        : `<span class="badge badge-sample">${escapeHtml(msg['badge.noExternalSource'])}</span>`

      const licenseAction = item.licenseSource
        ? `<a class="btn btn-secondary motion-press" href="${escapeHtml(item.licenseSource)}" target="_blank" rel="noopener noreferrer" data-source-link="license" data-item-id="${escapeHtml(item.id)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">${escapeHtml(msg['detail.inspectLicense'])}</a>`
        : ''

      const reportAction = reportIssueTemplate
        ? (() => {
            const href = reportIssueTemplate
              .replaceAll('{id}', encodeURIComponent(item.id))
              .replaceAll('{title}', encodeURIComponent(loc.title))
            const isExternal = href.startsWith('https://')
            return `<a class="btn btn-secondary motion-press" href="${escapeHtml(href)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(reportIssueLabel)}${isExternal ? ' ↗' : ''}</a>`
          })()
        : ''

      const bodyHtml = `<nav class="breadcrumb" aria-label="${escapeHtml(msg['nav.breadcrumb'])}">
        <a href="${homeRoute}#templates" data-back-to-directory data-home-path="${homeRoute}">${escapeHtml(msg['detail.back'])}</a>
        <span>/</span><a href="${categoryRoute}">${escapeHtml(item.category)}</a>
      </nav>
      <div data-detail-page data-item-id="${escapeHtml(item.id)}" data-category="${escapeHtml(item.categorySlug)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">
       <div class="details-head"><small>${escapeHtml(item.name)}.json &nbsp; / &nbsp; ${tag}</small>
       <h1 class="page-title">${escapeHtml(loc.title)}</h1><p class="page-lead">${escapeHtml(loc.summary)}</p>
       <div class="choices">${sourceAction}${licenseAction}${reportAction}</div>
       </div>
       <div class="pair">${example(item,locale,homeRoute)}</div>
       <p class="scope-note">${t.scope}</p>
      </div>
      ${group ? `<section class="related-section"><h2><a href="${group.href}">${group.title} →</a></h2>
      <div class="card-grid">${related.map(other=>renderCard(other,dirConfig.sourceLabel,locale,defaultLocale,msg)).join('')}</div></section>`:''}`

      pages.push({
        route,
        outputFile: outFile(`templates/${item.slug}/index.html`),
        html: renderLayout({
          site,
          mode,
          locale,
          basePath,
          title: loc.title,
          description: locale===defaultLocale ? loc.summary : loc.summary+loc.check,
          canonicalPath: route,
          activeNav: 'directory',
          bodyHtml,
          cssHref: assets.cssHref,
          scriptSrc: assets.detailScript,
          rssPath: rssRoute,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: loc.title,
              description: locale===defaultLocale ? loc.summary : loc.summary+loc.check,
              identifier: item.id,
              inLanguage: locale,
            },
            makeBreadcrumbJsonLd([
              { name: msg['nav.directory'], path: homeRoute },
              { name: item.category, path: categoryRoute },
              { name: loc.title, path: route },
            ]),
          ],
        }),
      })
      sitemapEntries.push({
        path: route,
        title: loc.title,
        description: locale===defaultLocale ? loc.summary : loc.summary+loc.check,
        lastmod,
        alternates: alternatesFor(basePath),
      })
    }

    // 4. Method / About — ZERO JS
    const aboutBase = '/about/'
    const aboutRoute = localized(aboutBase)
    const aboutDesc = t.guideMeta
    const aboutBody = guide(locale,homeRoute)
    pages.push({
      route: aboutRoute,
      outputFile: outFile('about/index.html'),
      html: renderLayout({
        site,
        mode,
        locale,
        basePath: aboutBase,
        title: msg['about.title'],
        description: aboutDesc,
        canonicalPath: aboutRoute,
        activeNav: 'about',
        bodyHtml: aboutBody,
        cssHref: assets.cssHref,
        rssPath: rssRoute,
      }),
    })
    sitemapEntries.push({
      path: aboutRoute,
      title: msg['about.title'],
      description: aboutDesc,
      lastmod,
      alternates: alternatesFor(aboutBase),
    })

    // 5. Privacy — ZERO JS
    const privacyBase = '/privacy/'
    const privacyRoute = localized(privacyBase)
    const privacyBody = `      <article class="panel prose-card">
        <div class="eyebrow">${escapeHtml(msg['privacy.eyebrow'])}</div>
        <h1 class="page-title">${escapeHtml(msg['privacy.h1'])}</h1>
        <section>
          <h2>${escapeHtml(msg['privacy.s1Title'])}</h2>
          <p>${escapeHtml(site.privacy.summary)}</p>
        </section>
        <section>
          <h2>${escapeHtml(msg['privacy.s2Title'])}</h2>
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
          <h2>${escapeHtml(msg['privacy.s3Title'])}</h2>
          <p><a href="${repo}/blob/${tag}/SECURITY.md">SECURITY.md ↗</a></p>
        </section>
        <div class="detail-actions">
          <a class="btn btn-secondary" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['privacy.back'])}</a>
        </div>
      </article>`
    pages.push({
      route: privacyRoute,
      outputFile: outFile('privacy/index.html'),
      html: renderLayout({
        site,
        mode,
        locale,
        basePath: privacyBase,
        title: msg['privacy.title'],
        description: site.privacy.summary,
        canonicalPath: privacyRoute,
        activeNav: 'privacy',
        bodyHtml: privacyBody,
        cssHref: assets.cssHref,
        rssPath: rssRoute,
      }),
    })
    sitemapEntries.push({
      path: privacyRoute,
      title: msg['privacy.title'],
      description: site.privacy.summary,
      lastmod,
      alternates: alternatesFor(privacyBase),
    })

    resources[rssOutFile] = renderRssXml({
      site,
      locale,
      feedPath: rssRoute,
      lastBuildDate: lastmod,
      items: dataset.items.map((item) => {
        const loc = localizeItem(item, locale, defaultLocale)
        const itemPath = localized(`/templates/${item.slug}/`)
        return {
          title: loc.title,
          path: itemPath,
          description: locale===defaultLocale ? loc.summary : loc.summary+loc.check,
          category: item.category,
          guid: absoluteOrPath(itemPath),
          pubDate: lastmod,
        }
      }),
    })
  }

  // 6. Single root 404 page (404.html) — ZERO JS, always noindex, with static recovery paths
  const defaultMsg = getLiteMessages(defaultLocale)
  const recoveryCategories = categories
    .map(
      (cat) =>
        `<a class="category-tile" href="/categories/${escapeHtml(cat.slug)}/"><span>${escapeHtml(cat.name)}</span><span class="pill-count">${cat.count}</span></a>`,
    )
    .join('\n            ')
  const localeRecoveryLinks =
    supportedLocales.length > 1
      ? supportedLocales
          .filter((loc) => loc !== defaultLocale)
          .map(
            (loc) =>
              `<a class="btn btn-secondary" href="${escapeHtml(localePath('/', loc, defaultLocale))}" hreflang="${escapeHtml(loc)}">${escapeHtml(getLocaleLabel(loc))}</a>`,
          )
          .join('\n          ')
      : ''
  const notFoundBody = `      <section class="panel prose-card">
        <div class="eyebrow">${escapeHtml(defaultMsg['notFound.eyebrow'])}</div>
        <h1 class="page-title">${escapeHtml(defaultMsg['notFound.h1'])}</h1>
        <p class="page-lead">${escapeHtml(defaultMsg['notFound.body'])}</p>
        <div class="detail-actions">
          <a class="btn btn-primary" href="/">${escapeHtml(defaultMsg['notFound.return'])}</a>
          <a class="btn btn-secondary" href="/about/">${escapeHtml(defaultMsg['about.title'])}</a>
          ${localeRecoveryLinks}
        </div>
        ${
          categories.length > 0
            ? `<section class="related-section" aria-label="${escapeHtml(defaultMsg['notFound.browseCategories'])}">
          <h2>${escapeHtml(defaultMsg['notFound.browseCategories'])}</h2>
          <div class="category-index">
            ${recoveryCategories}
          </div>
        </section>`
            : ''
        }
      </section>`
  pages.push({
    route: '/404.html',
    outputFile: '404.html',
    html: renderLayout({
      site: baseSite,
      mode,
      locale: defaultLocale,
      basePath: '/',
      title: defaultMsg['notFound.title'],
      description: defaultMsg['notFound.description'],
      forceNoIndex: true,
      bodyHtml: notFoundBody,
      cssHref: assets.cssHref,
    }),
  })

  resources['robots.txt'] = renderRobotsTxt(baseSite, mode)
  resources['sitemap.xml'] = renderSitemapXml(baseSite, sitemapEntries, mode)
  resources['llms.txt'] = renderLlmsTxt({ site: baseSite, pages: sitemapEntries })
  resources._headers = renderSecurityHeaders(mode)

  return { pages, resources }
}
