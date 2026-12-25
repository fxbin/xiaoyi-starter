import {
  escapeHtml,
  normalizeOrigin,
  renderBrandEntityJsonLd,
  renderLlmsTxt,
  renderRobotsTxt,
  renderRssXml,
  renderSecurityHeaders,
  renderSitemapXml,
} from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import { renderLayout } from './layout.ts'
import { type DirectoryDataset, type DirectoryItem, getCategories } from './types.ts'

function shortCommit(commit: string | null): string {
  return commit ? commit.slice(0, 7) : 'unpinned'
}

function renderStatusBadge(item: DirectoryItem): string {
  if (item.isSample) {
    return '<span class="badge badge-sample">Sample · Not tested</span>'
  }
  return item.tested
    ? '<span class="badge badge-tested">Tested</span>'
    : '<span class="badge badge-untested">Not yet tested</span>'
}

function renderCard(item: DirectoryItem, sourceLabel: string): string {
  const searchBlob = [
    item.title,
    item.name,
    item.id,
    item.repository,
    item.category,
    item.summary,
    item.check,
    item.licenseSignal,
    item.ownerProject ? 'owner project' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  const sourceLink = item.source
    ? `<a class="card-link card-link-muted" href="${escapeHtml(item.source)}" target="_blank" rel="noopener noreferrer" data-source-link="card" data-item-id="${escapeHtml(item.id)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">${escapeHtml(sourceLabel)} ↗</a>`
    : '<span class="card-link card-link-muted">Local sample</span>'

  const ownerBadge = item.ownerProject ? '<span class="badge">Owner project</span>' : ''

  return `<article class="skill-card" data-skill-card data-category="${escapeHtml(item.categorySlug)}" data-owner-project="${item.ownerProject}" data-search="${escapeHtml(searchBlob)}">
        <div class="card-top">
          <div class="card-badges">
            <span class="badge">${escapeHtml(item.category)}</span>
            ${ownerBadge}
          </div>
          ${renderStatusBadge(item)}
        </div>
        <h2 class="card-title"><a href="/skills/${escapeHtml(item.slug)}/">${escapeHtml(item.title)}</a></h2>
        <p class="card-summary">${escapeHtml(item.summary)}</p>
        <div class="card-meta">
          <div class="card-meta-row">
            <span>${escapeHtml(item.repository)}</span>
            <span>${escapeHtml(item.licenseSignal)}</span>
          </div>
          <div class="card-meta-row">
            <span>${escapeHtml(item.name)}</span>
            <span>${escapeHtml(shortCommit(item.commit))}</span>
          </div>
        </div>
        <div class="card-footer">
          <a class="card-link" href="/skills/${escapeHtml(item.slug)}/">Inspect details →</a>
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
  site: SiteConfig,
  dataset: DirectoryDataset,
  mode: 'preview' | 'live',
  assets: RenderAssets,
): { pages: BuiltPage[]; resources: Record<string, string> } {
  const dirConfig = site.directory ?? {
    heroEyebrow: 'Task directory',
    heroTitle: site.brand.name,
    heroDescription: site.brand.tagline,
    searchPlaceholder: 'Search tasks, names, repositories, or categories...',
    sourceLabel: 'Original source',
    sampleNotice: 'Metadata-only catalog. Untested entries are labeled honestly.',
  }
  const categories = getCategories(dataset.items)
  const origin = normalizeOrigin(site.site.url)
  const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(dataset.asOf ?? '') ? dataset.asOf : undefined
  const pages: BuiltPage[] = []
  const sitemapEntries: Array<{ path: string; title: string; description: string; lastmod?: string }> = []

  const absoluteOrPath = (routePath: string) => (origin ? `${origin}${routePath}` : routePath)
  const makeItemListJsonLd = (name: string, items: ReadonlyArray<DirectoryItem>) => ({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.title,
      url: absoluteOrPath(`/skills/${entry.slug}/`),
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

  // 1. Homepage (/) — interactive filtering enhanced by lightweight directory.js
  const categoryPills = [
    `<span class="pill-indicator" aria-hidden="true" data-pill-indicator></span>`,
    `<a class="pill motion-press is-active" href="/" data-category-pill="" aria-current="true">All <span class="pill-count">${dataset.items.length}</span></a>`,
    ...categories.map(
      (cat) =>
        `<a class="pill motion-press" href="/categories/${escapeHtml(cat.slug)}/" data-category-pill="${escapeHtml(cat.slug)}">${escapeHtml(cat.name)} <span class="pill-count">${cat.count}</span></a>`,
    ),
  ].join('\n            ')

  const cardsHtml = dataset.items.map((item) => renderCard(item, dirConfig.sourceLabel)).join('\n      ')
  const sampleBanner = dataset.isSampleDataset
    ? `<div class="notice-bar" role="note"><span><strong>Sample dataset active:</strong> Showing ${dataset.items.length} clearly labeled placeholder entries (no external data file found). Zero fabricated authors, links, or metrics.</span></div>`
    : `<div class="notice-bar" role="note"><span>${escapeHtml(dirConfig.sampleNotice)}</span><span class="mono">As of ${escapeHtml(dataset.asOf)} · ${dataset.items.length} entries</span></div>`

  const homeBody = `      <section class="directory-hero">
        <div class="eyebrow">${escapeHtml(dirConfig.heroEyebrow)}</div>
        <h1 class="page-title">${escapeHtml(dirConfig.heroTitle)}</h1>
        <p class="page-lead">${escapeHtml(dirConfig.heroDescription)}</p>
      </section>

      ${sampleBanner}

      <section class="controls-panel" aria-label="Search and filter entries">
        <form class="search-row" action="/" method="get" data-filter-form>
          <div class="search-field">
            <label class="sr-only" for="directory-search">Search directory</label>
            <input id="directory-search" name="q" type="search" class="search-input" placeholder="${escapeHtml(dirConfig.searchPlaceholder)}" autocomplete="off" data-search-input />
            <span class="search-kbd" aria-hidden="true" data-search-kbd>/</span>
          </div>
          <button type="submit" class="btn btn-secondary motion-press visually-hidden-search-btn">Search</button>
          <button type="button" class="btn btn-secondary motion-press" data-clear-filters hidden>Clear filters</button>
        </form>
        <nav class="category-strip pill-rail" aria-label="Filter by category" data-pill-rail>
            ${categoryPills}
        </nav>
        <div class="result-summary">
          <span data-result-count aria-live="polite">Showing ${dataset.items.length} of ${dataset.items.length} entries</span>
          <span>Unique by ID · Untested items stay marked honestly</span>
        </div>
      </section>

      <section aria-label="Directory entries">
        <div class="card-grid" data-card-grid>
      ${cardsHtml}
        </div>
        <div class="empty-state" data-empty-state hidden>
          <h2>No matching entries found</h2>
          <p>Try a broader task keyword, a repository name, or clear the active filters to inspect all ${dataset.items.length} entries.</p>
          <button type="button" class="btn btn-primary motion-press" data-empty-clear>Clear filters</button>
        </div>
      </section>

      <section class="related-section" aria-label="Browse by category">
        <h2>Browse static category pages</h2>
        <div class="category-index">
          ${categories
            .map(
              (cat) =>
                `<a class="category-tile" href="/categories/${escapeHtml(cat.slug)}/"><span>${escapeHtml(cat.name)}</span><span class="pill-count">${cat.count}</span></a>`,
            )
            .join('\n          ')}
        </div>
      </section>`

  pages.push({
    route: '/',
    outputFile: 'index.html',
    html: renderLayout({
      site,
      mode,
      title: dirConfig.heroTitle,
      description: site.seo.defaultDescription,
      canonicalPath: '/',
      activeNav: 'directory',
      bodyHtml: homeBody,
      cssHref: assets.cssHref,
      scriptSrc: assets.directoryScript,
      rssPath: '/rss.xml',
      jsonLd: [
        ...renderBrandEntityJsonLd(site),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: site.brand.name,
          description: site.seo.defaultDescription,
          inLanguage: site.site.defaultLocale,
        },
        makeItemListJsonLd(site.brand.name, dataset.items),
      ],
    }),
  })
  sitemapEntries.push({
    path: '/',
    title: site.brand.name,
    description: site.seo.defaultDescription,
    lastmod,
  })

  // 2. Category pages (/categories/<slug>/index.html) — ZERO JS
  for (const cat of categories) {
    const items = dataset.items.filter((item) => item.categorySlug === cat.slug)
    const route = `/categories/${cat.slug}/`
    const description = `Browse ${items.length} catalogued ${cat.name} entries with repository provenance, license signals, and honest testing status.`
    const pills = [
      `<a class="pill" href="/">All <span class="pill-count">${dataset.items.length}</span></a>`,
      ...categories.map(
        (c) =>
          `<a class="pill${c.slug === cat.slug ? ' is-active' : ''}" href="/categories/${escapeHtml(c.slug)}/"${c.slug === cat.slug ? ' aria-current="page"' : ''}>${escapeHtml(c.name)} <span class="pill-count">${c.count}</span></a>`,
      ),
    ].join('\n          ')

    const bodyHtml = `      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">Directory</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(cat.name)}</span>
      </nav>
      <section class="directory-hero">
        <div class="eyebrow">Category</div>
        <h1 class="page-title">${escapeHtml(cat.name)}</h1>
        <p class="page-lead">${escapeHtml(description)}</p>
      </section>
      <nav class="category-strip" aria-label="Categories" style="margin-bottom:1.25rem">
          ${pills}
      </nav>
      <div class="card-grid">
      ${items.map((item) => renderCard(item, dirConfig.sourceLabel)).join('\n      ')}
      </div>
      <div class="detail-actions">
        <a class="btn btn-secondary" href="/">← Back to full directory</a>
      </div>`

    pages.push({
      route,
      outputFile: `categories/${cat.slug}/index.html`,
      html: renderLayout({
        site,
        mode,
        title: `${cat.name} entries`,
        description,
        canonicalPath: route,
        activeNav: 'categories',
        bodyHtml,
        cssHref: assets.cssHref,
        rssPath: '/rss.xml',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: `${cat.name} entries`,
            description,
            inLanguage: site.site.defaultLocale,
          },
          makeItemListJsonLd(`${cat.name} entries`, items),
          makeBreadcrumbJsonLd([
            { name: 'Directory', path: '/' },
            { name: cat.name, path: route },
          ]),
        ],
      }),
    })
    sitemapEntries.push({ path: route, title: cat.name, description, lastmod })
  }

  // 3. Detail pages (/skills/<unique-slug>/index.html) — minimal detail.js for back-state + event tracking
  for (const item of dataset.items) {
    const route = `/skills/${item.slug}/`
    const related = dataset.items
      .filter((other) => other.categorySlug === item.categorySlug && other.id !== item.id)
      .slice(0, 3)

    const sourceAction = item.source
      ? `<a class="btn btn-primary motion-press" href="${escapeHtml(item.source)}" target="_blank" rel="noopener noreferrer" data-source-link="detail" data-item-id="${escapeHtml(item.id)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">${escapeHtml(dirConfig.sourceLabel)} ↗</a>`
      : '<span class="badge badge-sample">Sample entry — no external source URL</span>'

    const licenseAction = item.licenseSource
      ? `<a class="btn btn-secondary motion-press" href="${escapeHtml(item.licenseSource)}" target="_blank" rel="noopener noreferrer" data-source-link="license" data-item-id="${escapeHtml(item.id)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">Inspect license ↗</a>`
      : ''

    const reportAction = reportIssueTemplate
      ? (() => {
          const href = reportIssueTemplate
            .replaceAll('{id}', encodeURIComponent(item.id))
            .replaceAll('{title}', encodeURIComponent(item.title))
          const isExternal = href.startsWith('https://')
          return `<a class="btn btn-secondary motion-press" href="${escapeHtml(href)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(reportIssueLabel)}${isExternal ? ' ↗' : ''}</a>`
        })()
      : ''

    const bodyHtml = `      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/" data-back-to-directory>Directory</a>
        <span aria-hidden="true">/</span>
        <a href="/categories/${escapeHtml(item.categorySlug)}/">${escapeHtml(item.category)}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(item.name)}</span>
      </nav>

      <div class="detail-layout" data-detail-page data-item-id="${escapeHtml(item.id)}" data-category="${escapeHtml(item.categorySlug)}" data-repository="${escapeHtml(item.repository)}" data-tested="${item.tested}">
        <article class="panel">
          <div class="detail-badges">
            <a class="badge" href="/categories/${escapeHtml(item.categorySlug)}/" style="text-decoration:none">${escapeHtml(item.category)}</a>
            ${renderStatusBadge(item)}
            ${item.ownerProject ? '<span class="badge">Owner project</span>' : ''}
          </div>
          <h1 class="page-title">${escapeHtml(item.title)}</h1>
          <p class="page-lead">${escapeHtml(item.summary)}</p>

          <div class="check-box">
            <div class="check-box-title">What to verify before using</div>
            <p>${escapeHtml(item.check)}</p>
          </div>

          <div class="detail-actions">
            ${sourceAction}
            ${licenseAction}
            ${reportAction}
            <a class="btn btn-secondary" href="/" data-back-to-directory>← Back to directory</a>
          </div>
        </article>

        <aside class="panel" aria-label="Entry provenance and status">
          <h2>Provenance &amp; status</h2>
          <dl class="meta-list">
            <div>
              <dt>Unique ID</dt>
              <dd class="id-copy-row">
                <span class="mono">${escapeHtml(item.id)}</span>
                <button type="button" class="btn btn-secondary btn-compact copy-morph motion-press" data-copy-id="${escapeHtml(item.id)}" data-copied="false" aria-label="Copy unique ID">
                  <span class="copy-icon-slot" aria-hidden="true">
                    <svg class="copy-icon-default" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                    <svg class="copy-icon-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                  </span>
                  <span class="copy-label-viewport">
                    <span class="copy-label-track">
                      <span class="copy-label-item">Copy ID</span>
                      <span class="copy-label-item copy-label-done">Copied</span>
                    </span>
                  </span>
                </button>
              </dd>
              <span class="copy-id-note" role="status" aria-live="polite" data-copy-id-status></span>
            </div>
            <div>
              <dt>Skill name</dt>
              <dd class="mono">${escapeHtml(item.name)}</dd>
            </div>
            <div>
              <dt>Repository</dt>
              <dd class="mono">${escapeHtml(item.repository)}</dd>
            </div>
            <div>
              <dt>File path</dt>
              <dd class="mono">${escapeHtml(item.path)}</dd>
            </div>
            <div>
              <dt>Pinned commit</dt>
              <dd class="mono">${escapeHtml(item.commit ?? 'Not pinned (sample)')}</dd>
            </div>
            <div>
              <dt>License signal</dt>
              <dd>${escapeHtml(item.licenseSignal)}</dd>
            </div>
            <div>
              <dt>Verification status</dt>
              <dd>${item.tested ? 'Tested locally' : 'Not yet tested — metadata only. Verify behavior in your own environment.'}</dd>
            </div>
          </dl>
        </aside>
      </div>

      ${
        related.length > 0
          ? `<section class="related-section" aria-label="Related entries">
        <h2>More in ${escapeHtml(item.category)}</h2>
        <div class="card-grid">
      ${related.map((other) => renderCard(other, dirConfig.sourceLabel)).join('\n      ')}
        </div>
      </section>`
          : ''
      }`

    pages.push({
      route,
      outputFile: `skills/${item.slug}/index.html`,
      html: renderLayout({
        site,
        mode,
        title: `${item.title} (${item.repository})`,
        description: item.summary,
        canonicalPath: route,
        activeNav: 'directory',
        bodyHtml,
        cssHref: assets.cssHref,
        scriptSrc: assets.detailScript,
        rssPath: '/rss.xml',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: item.title,
            description: item.summary,
            identifier: item.id,
          },
          makeBreadcrumbJsonLd([
            { name: 'Directory', path: '/' },
            { name: item.category, path: `/categories/${item.categorySlug}/` },
            { name: item.name, path: route },
          ]),
        ],
      }),
    })
    sitemapEntries.push({
      path: route,
      title: `${item.title} (${item.repository})`,
      description: item.summary,
      lastmod,
    })
  }

  // 4. Method / About (/about/index.html) — ZERO JS
  const aboutBody = `      <article class="panel prose-card">
        <div class="eyebrow">Method &amp; honesty policy</div>
        <h1 class="page-title">How entries are catalogued</h1>
        <section>
          <h2>Metadata only, no hidden execution</h2>
          <p>${escapeHtml(site.brand.name)} indexes structured metadata so you can compare candidate resources by task before visiting the original repository. Entries are not executed inside this site and full upstream files are not mirrored.</p>
        </section>
        <section>
          <h2>How duplicate names stay separate</h2>
          <p>Multiple repositories can ship resources with the same short name (for example, <code>pdf</code>). Every card and detail page URL is keyed by its unique <code>id</code>, not its short name.</p>
        </section>
        <section>
          <h2>Status labels</h2>
          <ul>
            <li><strong>Not yet tested</strong>: Catalogued from metadata only. No runtime claim has been verified.</li>
            <li><strong>Tested</strong>: Only shown when a reproducible verification record exists for that specific commit.</li>
            <li><strong>Sample</strong>: Built-in placeholder entry with no fabricated author, link, or usage count.</li>
          </ul>
        </section>
        <div class="detail-actions">
          <a class="btn btn-primary" href="/">Browse directory</a>
        </div>
      </article>`
  pages.push({
    route: '/about/',
    outputFile: 'about/index.html',
    html: renderLayout({
      site,
      mode,
      title: 'Method & status',
      description: `How ${site.brand.name} organizes entries, handles duplicate IDs, and labels verification status honestly.`,
      canonicalPath: '/about/',
      activeNav: 'about',
      bodyHtml: aboutBody,
      cssHref: assets.cssHref,
      rssPath: '/rss.xml',
    }),
  })
  sitemapEntries.push({
    path: '/about/',
    title: 'Method & status',
    description: `How ${site.brand.name} organizes entries and labels verification status honestly.`,
    lastmod,
  })

  // 5. Privacy (/privacy/index.html) — ZERO JS
  const privacyBody = `      <article class="panel prose-card">
        <div class="eyebrow">Privacy policy</div>
        <h1 class="page-title">Your browsing stays private</h1>
        <section>
          <h2>Data flow</h2>
          <p>${escapeHtml(site.privacy.summary)}</p>
        </section>
        <section>
          <h2>Analytics &amp; switches</h2>
          <p>${escapeHtml(site.privacy.analyticsNote)}</p>
          <ul>
            <li>Accounts / Login: ${site.features.login ? 'Enabled' : 'Disabled'}</li>
            <li>Payments: ${site.features.payments ? 'Enabled' : 'Disabled'}</li>
            <li>AI requests: ${site.features.ai ? 'Enabled' : 'Disabled'}</li>
            <li>Ads: ${site.features.ads ? 'Enabled' : 'Disabled'}</li>
            <li>Third-party analytics: ${site.features.thirdPartyAnalytics ? 'Enabled' : 'Disabled'}</li>
          </ul>
        </section>
        <section>
          <h2>Contact</h2>
          <p>Questions about this directory? Contact <a href="mailto:${escapeHtml(site.brand.contactEmail)}">${escapeHtml(site.brand.contactEmail)}</a>.</p>
        </section>
        <div class="detail-actions">
          <a class="btn btn-secondary" href="/">← Back to directory</a>
        </div>
      </article>`
  pages.push({
    route: '/privacy/',
    outputFile: 'privacy/index.html',
    html: renderLayout({
      site,
      mode,
      title: 'Privacy',
      description: site.privacy.summary,
      canonicalPath: '/privacy/',
      activeNav: 'privacy',
      bodyHtml: privacyBody,
      cssHref: assets.cssHref,
      rssPath: '/rss.xml',
    }),
  })
  sitemapEntries.push({ path: '/privacy/', title: 'Privacy', description: site.privacy.summary, lastmod })

  // 6. 404 page (404.html) — ZERO JS, always noindex, with static recovery paths
  const recoveryCategories = categories
    .map(
      (cat) =>
        `<a class="category-tile" href="/categories/${escapeHtml(cat.slug)}/"><span>${escapeHtml(cat.name)}</span><span class="pill-count">${cat.count}</span></a>`,
    )
    .join('\n            ')
  const notFoundBody = `      <section class="panel prose-card">
        <div class="eyebrow">404 · Not found</div>
        <h1 class="page-title">That page does not exist</h1>
        <p class="page-lead">The link may be outdated, mistyped, or suggested by an automated summary. Jump directly to the directory or browse a category below.</p>
        <div class="detail-actions">
          <a class="btn btn-primary" href="/">Return to directory</a>
          <a class="btn btn-secondary" href="/about/">Method &amp; status</a>
        </div>
        ${
          categories.length > 0
            ? `<section class="related-section" aria-label="Browse categories">
          <h2>Browse categories</h2>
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
      site,
      mode,
      title: 'Page not found',
      description: 'The requested page could not be found.',
      forceNoIndex: true,
      bodyHtml: notFoundBody,
      cssHref: assets.cssHref,
    }),
  })

  const resources: Record<string, string> = {
    'robots.txt': renderRobotsTxt(site, mode),
    'sitemap.xml': renderSitemapXml(site, sitemapEntries, mode),
    'rss.xml': renderRssXml({
      site,
      lastBuildDate: lastmod,
      items: dataset.items.map((item) => ({
        title: `${item.title} (${item.repository})`,
        path: `/skills/${item.slug}/`,
        description: item.summary,
        category: item.category,
        guid: absoluteOrPath(`/skills/${item.slug}/`),
        pubDate: lastmod,
      })),
    }),
    'llms.txt': renderLlmsTxt({ site, pages: sitemapEntries }),
    _headers: renderSecurityHeaders(mode),
  }

  return { pages, resources }
}
