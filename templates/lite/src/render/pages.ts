/**
 * [INPUT]: 目录条目与多语言配置。
 * [OUTPUT]: 列表、专题、分类、相关资源、详情和方法页。
 * [POS]: 渐进增强前保留全部静态条目。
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
import { discoveryLabels, recommendations } from './discovery.ts'
import { cover } from './cover.ts'
import { renderLayout } from './layout.ts'
import { type DirectoryDataset, type DirectoryItem, getCategories } from './types.ts'

function shortCommit(commit: string | null, msg: LiteDictionary): string {
  return commit ? commit.slice(0, 7) : msg['detail.unpinnedShort']
}

function localizeItem(item: DirectoryItem, locale: string, defaultLocale: string) {
  const translation = locale !== defaultLocale ? item.translations?.[locale] : undefined
  return {
    title: translation?.title ?? item.title,
    summary: translation?.summary ?? item.summary,
    check: translation?.check ?? (item.check===item.summary ? translation?.summary : undefined) ?? item.check,
    isTranslated: locale === defaultLocale || Boolean(translation?.title && translation?.summary && (translation?.check || item.check===item.summary)),
  }
}

function renderStatusBadge(item: DirectoryItem, msg: LiteDictionary): string {
  if (item.isSample) {
    return `<span class="badge badge-sample">${escapeHtml(msg['badge.sample'])}</span>`
  }
  return item.tested
    ? `<span class="badge badge-tested">${escapeHtml(msg['badge.tested'])}</span>`
    : `<span class="badge badge-untested">${escapeHtml(msg['badge.untested'])}</span>`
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
    ...(item.tags ?? []),
    item.licenseSignal,
    item.ownerProject ? 'owner project' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  const detailHref = localePath(`/skills/${item.slug}/`, locale, defaultLocale)
  const sourceLink = item.source
    ? `<a class="card-link card-link-muted" href="${escapeHtml(item.source)}" target="_blank" rel="noopener noreferrer" data-source-link="card" data-item-id="${escapeHtml(item.id)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">${escapeHtml(sourceLabel)} ↗</a>`
    : `<span class="card-link card-link-muted">${escapeHtml(msg['card.localSample'])}</span>`
  const ownerBadge = item.ownerProject
    ? `<span class="badge">${escapeHtml(msg['badge.ownerProject'])}</span>`
    : ''

  const hue = [...item.category].reduce((n,c)=>(n*31+c.charCodeAt(0))%360,0)
  return `<article style="--category-hue:${hue}" class="skill-card" data-skill-card data-key="${escapeHtml(item.id)}" data-category="${escapeHtml(item.categorySlug)}" data-owner-project="${item.ownerProject}" data-search="${escapeHtml(searchBlob)}">
        ${cover(item.name,item.id)}
        <div class="card-top">
          <div class="card-badges">
            <span class="badge category-label">${escapeHtml(item.category)}</span>
            ${ownerBadge}
          </div>
          ${renderStatusBadge(item, msg)}
        </div>
        <h2 class="card-title"><a href="${escapeHtml(detailHref)}">${escapeHtml(loc.title)}</a></h2>
        <p class="card-summary">${escapeHtml(loc.summary)}</p>
        ${item.kind === 'resource' ? `<div class="card-meta">${escapeHtml(item.repository)}</div>` : `<div class="card-meta">
          <div class="card-meta-row">
            <span>${escapeHtml(item.repository)}</span>
            <span>${escapeHtml(item.licenseSignal)}</span>
          </div>
          <div class="card-meta-row">
            <span>${escapeHtml(item.name)}</span>
            <span>${escapeHtml(shortCommit(item.commit, msg))}</span>
          </div>
        </div>`}
        <div class="card-footer">
          <a class="card-link" href="${escapeHtml(detailHref)}">${escapeHtml(msg['card.inspectDetails'])}</a>
          ${sourceLink}
        </div>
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
        url: absoluteOrPath(localized(`/skills/${entry.slug}/`)),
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
    const reportIssueLabel = site.directory?.reportIssueLabel ?? discoveryLabels(locale).report

    // 1. Homepage (/ or /<locale>/)
    const homeBase = '/'
    const homeRoute = localized(homeBase)
    const labels = discoveryLabels(locale)
    const byId = new Map(dataset.items.map(item=>[item.id,item]))
    const groups = (dataset.collections ?? []).map(group=>{
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(group.slug)) throw new Error('Invalid collection slug')
      const translated = group.translations?.[locale]
      const title = translated?.title ?? group.title
      const description = translated?.description ?? group.description
      const items = group.itemIds.map(id=>{
        const item = byId.get(id)
        if (!item) throw new Error('Unknown collection member: '+id)
        return item
      })
      const basePath = `/collections/${group.slug}/`
      const route = localized(basePath)
      const bodyHtml = `<section class="directory-hero"><a class="eyebrow" href="${escapeHtml(homeRoute)}">← ${escapeHtml(msg['nav.directory'])}</a>
        <h1 class="page-title">${escapeHtml(title)}</h1><p class="page-lead">${escapeHtml(description)}</p></section>
        <div class="card-grid">${items.map(item=>renderCard(item,dirConfig.sourceLabel,locale,defaultLocale,msg)).join('\n')}</div>`
      pages.push({route,outputFile:outFile(`collections/${group.slug}/index.html`),html:renderLayout({
        site,mode,locale,basePath,title,description,canonicalPath:route,activeNav:'categories',bodyHtml,
        cssHref:assets.cssHref,rssPath:rssRoute,jsonLd:[makeItemListJsonLd(title,items),
          makeBreadcrumbJsonLd([{name:msg['nav.directory'],path:homeRoute},{name:title,path:route}])],
      })})
      sitemapEntries.push({path:route,title,description,lastmod,alternates:alternatesFor(basePath)})
      return {route,title,items}
    })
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
    const sampleBanner = dataset.isSampleDataset
      ? `<div class="notice-bar" role="note"><span>${escapeHtml(interpolate(msg['home.sampleBanner'], { count: dataset.items.length }))}</span></div>`
      : `<div class="notice-bar" role="note"><span>${escapeHtml(dirConfig.sampleNotice)}</span><span class="mono">${escapeHtml(interpolate(msg['home.asOf'], { date: dataset.asOf, count: dataset.items.length }))}</span></div>`

    const homeBody = `<div class="collection">
      <section class="directory-hero">
        <div class="eyebrow">${escapeHtml(dirConfig.heroEyebrow)}</div>
        <h1 class="page-title">${escapeHtml(dirConfig.heroTitle)}</h1>
        <p class="page-lead">${escapeHtml(dirConfig.heroDescription)}</p>
      </section>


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

      </div>
      ${groups.length ? `<section class="related-section" data-collections><h2>${escapeHtml(labels.collections)}</h2>
        <div class="category-index">${groups.map(g=>`<a class="category-tile" href="${escapeHtml(g.route)}"><span>${escapeHtml(g.title)}</span><span class="pill-count">${g.items.length}</span></a>`).join('')}</div></section>` : ''}
      ${sampleBanner}
      <section class="related-section" aria-label="${escapeHtml(msg['home.browseCategoriesAria'])}">
        <h2>${escapeHtml(msg['home.browseCategoriesTitle'])}</h2>
        <div class="category-index">
          ${categories
            .map(
              (cat) =>
                `<a class="category-tile" href="${escapeHtml(localized(`/categories/${cat.slug}/`))}"><span>${escapeHtml(cat.name)}</span><span class="pill-count">${cat.count}</span></a>`,
            )
            .join('\n          ')}
        </div>
      </section>`

    pages.push({
      route: homeRoute,
      outputFile: outFile('index.html'),
      html: renderLayout({
        site,
        mode,
        locale,
        basePath: homeBase,
        title: dirConfig.heroTitle,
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

    // 2. Category pages — ZERO JS
    for (const cat of categories) {
      const items = dataset.items.filter((item) => item.categorySlug === cat.slug)
      const basePath = `/categories/${cat.slug}/`
      const route = localized(basePath)
      const description = interpolate(msg['cat.description'], {
        count: items.length,
        category: cat.name,
      })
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
        <p class="page-lead">${escapeHtml(description)}</p>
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
          description,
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
              description,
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
        description,
        lastmod,
        alternates: alternatesFor(basePath),
      })
    }

    // 3. Detail pages — minimal detail.js
    for (const item of dataset.items) {
      const loc = localizeItem(item, locale, defaultLocale)
      const basePath = `/skills/${item.slug}/`
      const route = localized(basePath)
      const categoryRoute = localized(`/categories/${item.categorySlug}/`)
      const related = recommendations(item,dataset)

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

      const translationBanner =
        !loc.isTranslated && supportedLocales.length > 1
          ? `<div class="notice-bar" role="note"><span>${escapeHtml(interpolate(msg['detail.translationPending'], { locale: getLocaleLabel(locale) }))}</span></div>`
          : ''

      const bodyHtml = `      <nav class="breadcrumb" aria-label="${escapeHtml(msg['nav.breadcrumb'])}">
        <a href="${escapeHtml(homeRoute)}" data-back-to-directory data-home-path="${escapeHtml(homeRoute)}">${escapeHtml(msg['nav.directory'])}</a>
        <span aria-hidden="true">/</span>
        <a href="${escapeHtml(categoryRoute)}">${escapeHtml(item.category)}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(item.kind === 'resource' ? loc.title : item.name)}</span>
      </nav>

      ${translationBanner}

      <div class="detail-layout" data-detail-page data-item-id="${escapeHtml(item.id)}" data-category="${escapeHtml(item.categorySlug)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">
        <article class="panel">
          <div class="detail-badges">
            <a class="badge" href="${escapeHtml(categoryRoute)}" style="text-decoration:none">${escapeHtml(item.category)}</a>
            ${renderStatusBadge(item, msg)}
            ${groups.filter(g=>g.items.includes(item)).map(g=>`<a class="badge" href="${escapeHtml(g.route)}">${escapeHtml(g.title)}</a>`).join(' ')}
            ${(item.tags ?? []).map(tag=>`<span class="badge">#${escapeHtml(tag)}</span>`).join(' ')}
            ${item.ownerProject ? `<span class="badge">${escapeHtml(msg['badge.ownerProject'])}</span>` : ''}
          </div>
          <h1 class="page-title">${escapeHtml(loc.title)}</h1>
          <p class="page-lead">${escapeHtml(loc.summary)}</p>

          <div class="check-box">
            <div class="check-box-title">${escapeHtml(msg['detail.verifyTitle'])}</div>
            <p>${escapeHtml(loc.check)}</p>
          </div>

          <div class="detail-actions">
            ${sourceAction}
            ${licenseAction}
            ${reportAction}
            <a class="btn btn-secondary" href="${escapeHtml(homeRoute)}" data-back-to-directory data-home-path="${escapeHtml(homeRoute)}">${escapeHtml(msg['detail.back'])}</a>
          </div>
        </article>

        <aside class="panel" aria-label="${escapeHtml(msg['detail.provenanceAria'])}">
          <h2>${escapeHtml(msg['detail.provenanceTitle'])}</h2>
          <dl class="meta-list">
            <div>
              <dt>${escapeHtml(msg['detail.uniqueId'])}</dt>
              <dd class="id-copy-row">
                <span class="mono">${escapeHtml(item.id)}</span>
                <button type="button" class="btn btn-secondary btn-compact copy-morph motion-press" data-copy-id="${escapeHtml(item.id)}" data-copied="false" data-copied-msg="${escapeHtml(msg['detail.copyIdSuccess'])}" data-copy-failed-msg="${escapeHtml(msg['detail.copyIdFail'])}" aria-label="${escapeHtml(msg['detail.copyIdAria'])}">
                  <span class="copy-icon-slot" aria-hidden="true">
                    <svg class="copy-icon-default" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                    <svg class="copy-icon-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                  </span>
                  <span class="copy-label-viewport">
                    <span class="copy-label-track">
                      <span class="copy-label-item">${escapeHtml(msg['detail.copyId'])}</span>
                      <span class="copy-label-item copy-label-done">${escapeHtml(msg['detail.copied'])}</span>
                    </span>
                  </span>
                </button>
              </dd>
              <span class="copy-id-note" role="status" aria-live="polite" data-copy-id-status></span>
            </div>
            <div>
              ${item.kind === 'resource' ? `<dt>URL</dt><dd>${escapeHtml(item.source ?? '')}</dd>` : `<dt>${escapeHtml(msg['detail.skillName'])}</dt>
              <dd class="mono">${escapeHtml(item.name)}</dd>
            </div>
            <div>
              <dt>${escapeHtml(msg['detail.repository'])}</dt>
              <dd class="mono">${escapeHtml(item.repository)}</dd>
            </div>
            <div>
              <dt>${escapeHtml(msg['detail.filePath'])}</dt>
              <dd class="mono">${escapeHtml(item.path)}</dd>
            </div>
            <div>
              <dt>${escapeHtml(msg['detail.pinnedCommit'])}</dt>
              <dd class="mono">${escapeHtml(item.commit ?? msg['detail.notPinned'])}</dd>
            </div>
            <div>
              <dt>${escapeHtml(msg['detail.licenseSignal'])}</dt>
              <dd>${escapeHtml(item.licenseSignal)}</dd>`}
            </div>
            <div>
              <dt>${escapeHtml(msg['detail.verificationStatus'])}</dt>
              <dd>${escapeHtml(item.tested ? msg['detail.testedDesc'] : msg['detail.untestedDesc'])}</dd>
            </div>
          </dl>
        </aside>
      </div>

      ${
        related.length > 0
          ? `<section class="related-section" aria-label="${escapeHtml(msg['detail.relatedAria'])}">
        <h2>${escapeHtml(labels.related)}</h2>
        <div class="card-grid">
      ${related.map((other) => renderCard(other, dirConfig.sourceLabel, locale, defaultLocale, msg)).join('\n      ')}
        </div>
      </section>`
          : ''
      }`

      pages.push({
        route,
        outputFile: outFile(`skills/${item.slug}/index.html`),
        html: renderLayout({
          site,
          mode,
          locale,
          basePath,
          title: `${loc.title} (${item.repository})`,
          description: loc.summary,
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
              description: loc.summary,
              identifier: item.id,
              inLanguage: locale,
            },
            makeBreadcrumbJsonLd([
              { name: msg['nav.directory'], path: homeRoute },
              { name: item.category, path: categoryRoute },
              { name: item.name, path: route },
            ]),
          ],
        }),
      })
      sitemapEntries.push({
        path: route,
        title: `${loc.title} (${item.repository})`,
        description: loc.summary,
        lastmod,
        alternates: alternatesFor(basePath),
      })
    }

    // 4. Method / About — ZERO JS
    const aboutBase = '/about/'
    const aboutRoute = localized(aboutBase)
    const aboutDesc = interpolate(msg['about.description'], { brand: site.brand.name })
    const aboutBody = `      <article class="panel prose-card">
        <div class="eyebrow">${escapeHtml(msg['about.eyebrow'])}</div>
        <h1 class="page-title">${escapeHtml(msg['about.h1'])}</h1>
        <section>
          <h2>${escapeHtml(msg['about.s1Title'])}</h2>
          <p>${escapeHtml(interpolate(msg['about.s1Body'], { brand: site.brand.name }))}</p>
        </section>
        <section>
          <h2>${escapeHtml(msg['about.s2Title'])}</h2>
          <p>${escapeHtml(msg['about.s2Body'])}</p>
        </section>
        <section>
          <h2>${escapeHtml(msg['about.s3Title'])}</h2>
          <ul>
            <li>${escapeHtml(msg['about.s3Item1'])}</li>
            <li>${escapeHtml(msg['about.s3Item2'])}</li>
            <li>${escapeHtml(msg['about.s3Item3'])}</li>
          </ul>
        </section>
        <div class="detail-actions">
          <a class="btn btn-primary" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['about.cta'])}</a>
        </div>
      </article>`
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
          <p>${escapeHtml(msg['privacy.contactPrefix'])} <a href="mailto:${escapeHtml(site.brand.contactEmail)}">${escapeHtml(site.brand.contactEmail)}</a>.</p>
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
        const itemPath = localized(`/skills/${item.slug}/`)
        return {
          title: `${loc.title} (${item.repository})`,
          path: itemPath,
          description: loc.summary,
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
