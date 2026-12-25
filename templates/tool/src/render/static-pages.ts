import {
  escapeHtml,
  renderBrandEntityJsonLd,
  renderHeadHtml,
  renderLlmsTxt,
  renderRobotsTxt,
  renderSecurityHeaders,
  renderSitemapXml,
} from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import { cleanTextList, formatVisibleWhitespace, SAMPLE_TEXT } from '../lib/text-cleaner.ts'

function renderChrome(site: SiteConfig, active: 'tool' | 'privacy' | '404', mainInner: string): string {
  const nav = (href: string, label: string, key: 'tool' | 'privacy') =>
    `<a class="nav-link" href="${href}"${active === key ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`

  return `    <a class="skip-link" href="#main">Skip to main content</a>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand-link" href="/">
          <span class="brand-mark" aria-hidden="true">${escapeHtml(site.brand.shortName)}</span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <nav class="header-nav" aria-label="Primary">
          ${nav('/', 'Tool', 'tool')}
          ${nav('/privacy/', 'Privacy', 'privacy')}
        </nav>
      </div>
    </header>
    <main id="main">
${mainInner}
    </main>
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div><strong>${escapeHtml(site.brand.name)}</strong> · ${escapeHtml(site.brand.tagline)}</div>
        <div class="footer-links">
          <a href="/">Tool</a>
          <a href="/privacy/">Privacy</a>
        </div>
      </div>
    </footer>`
}

function renderDocument(options: {
  site: SiteConfig
  mode: 'preview' | 'live'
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
  const { site, mode, cssHref, scriptSrc, wrapInRoot } = options
  const head = renderHeadHtml({
    site,
    title: options.title,
    description: options.description,
    canonicalPath: options.canonicalPath,
    forceNoIndex: options.forceNoIndex,
    mode,
    jsonLd: options.jsonLd,
  })
  const styleAttr = `--brand-accent:${escapeHtml(site.brand.accentColor)}`
  const scriptTag = scriptSrc ? `\n    <script type="module" src="${escapeHtml(scriptSrc)}"></script>` : ''

  const innerChrome = renderChrome(site, options.active, options.mainHtml)
  const body = wrapInRoot
    ? `    <a class="skip-link" href="#main">Skip to main content</a>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand-link" href="/">
          <span class="brand-mark" aria-hidden="true">${escapeHtml(site.brand.shortName)}</span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <nav class="header-nav" aria-label="Primary">
          <a class="nav-link" href="/" aria-current="page">Tool</a>
          <a class="nav-link" href="/privacy/">Privacy</a>
        </nav>
      </div>
    </header>
    <main id="main">
      <div id="root">${options.mainHtml}</div>
    </main>
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div><strong>${escapeHtml(site.brand.name)}</strong> · ${escapeHtml(site.brand.tagline)}</div>
        <div class="footer-links">
          <a href="/">Tool</a>
          <a href="/privacy/">Privacy</a>
        </div>
      </div>
    </footer>`
    : innerChrome

  return `<!doctype html>
<html lang="${escapeHtml(site.site.defaultLocale)}" data-preset="${escapeHtml(site.theme.preset)}" data-theme="${escapeHtml(site.theme.mode)}" data-env="${mode}" style="${styleAttr}">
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
  site: SiteConfig,
  mode: 'preview' | 'live',
  assets: { cssHref: string; appScript?: string },
) {
  const toolConfig = site.tool ?? {
    heroEyebrow: 'Local browser utility',
    heroTitle: 'Clean and deduplicate text lists',
    heroDescription: site.brand.tagline,
    privacyBadge: 'Runs locally in your browser · Input text never leaves your device',
    downloadFilename: 'cleaned-list.txt',
  }

  const sampleResult = cleanTextList(SAMPLE_TEXT)
  const sampleRowsHtml = sampleResult.diffRows
    .map(
      (row) =>
        `<tr><td class="diff-mono">${row.lineNumber}</td><td class="diff-mono">${escapeHtml(formatVisibleWhitespace(row.raw))}</td><td>${escapeHtml(row.status)}</td><td class="diff-mono">${row.processed === null ? '—' : escapeHtml(formatVisibleWhitespace(row.processed))}</td></tr>`,
    )
    .join('')

  // Static fallback rendered inside #root so initial HTML & no-JS browsers read the full tool explanation & example.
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
          <p class="noscript-note">JavaScript is required for interactive editing, copying, and downloading. The reference example below works without scripts.</p>
        </noscript>
        <section class="diff-panel">
          <div class="diff-header">
            <h2>Default cleaning example (5 lines → 3 lines)</h2>
            <span class="metric-pill">Case sensitive · UTF-8</span>
          </div>
          <div class="table-scroll">
            <table class="diff-table">
              <thead><tr><th scope="col">#</th><th scope="col">Input</th><th scope="col">Action</th><th scope="col">Result</th></tr></thead>
              <tbody>${sampleRowsHtml}</tbody>
            </table>
          </div>
        </section>
      </div>`

  const privacyMain = `      <div class="shell tool-main">
        <article class="prose-card">
          <div class="eyebrow">Privacy policy</div>
          <h1 class="tool-title">Your text stays in your browser</h1>
          <section>
            <h2>Local-only processing</h2>
            <p>${escapeHtml(site.privacy.summary)}</p>
          </section>
          <section>
            <h2>No input logging or uploads</h2>
            <p>Text you paste, edit, copy, or download is processed exclusively in browser memory. It is never uploaded to a server, stored in a database, printed to logs, or attached to analytics events.</p>
          </section>
          <section>
            <h2>Feature &amp; tracker switches</h2>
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
            <p>Questions? Reach out to <a href="mailto:${escapeHtml(site.brand.contactEmail)}">${escapeHtml(site.brand.contactEmail)}</a>.</p>
          </section>
          <div><a class="btn btn-secondary" href="/">← Back to tool</a></div>
        </article>
      </div>`

  const notFoundMain = `      <div class="shell tool-main">
        <section class="prose-card">
          <div class="eyebrow">404 · Not found</div>
          <h1 class="tool-title">That page does not exist</h1>
          <p class="tool-lead">Return to the text list cleaner workbench or review how your data stays local.</p>
          <div class="detail-actions">
            <a class="btn btn-primary" href="/">Open tool</a>
            <a class="btn btn-secondary" href="/privacy/">Privacy policy</a>
          </div>
        </section>
      </div>`

  const pages = [
    {
      route: '/',
      outputFile: 'index.html',
      html: renderDocument({
        site,
        mode,
        title: toolConfig.heroTitle,
        description: site.seo.defaultDescription,
        canonicalPath: '/',
        active: 'tool',
        cssHref: assets.cssHref,
        scriptSrc: assets.appScript,
        mainHtml: homeFallbackHtml,
        wrapInRoot: true,
        jsonLd: [
          ...renderBrandEntityJsonLd(site),
          {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: site.brand.name,
            description: site.seo.defaultDescription,
            applicationCategory: 'UtilitiesApplication',
            operatingSystem: 'Web browser',
            isAccessibleForFree: true,
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
            },
          },
        ],
      }),
    },
    {
      route: '/privacy/',
      outputFile: 'privacy/index.html',
      html: renderDocument({
        site,
        mode,
        title: 'Privacy',
        description: site.privacy.summary,
        canonicalPath: '/privacy/',
        active: 'privacy',
        cssHref: assets.cssHref,
        mainHtml: privacyMain,
      }),
    },
    {
      route: '/404.html',
      outputFile: '404.html',
      html: renderDocument({
        site,
        mode,
        title: 'Page not found',
        description: 'The requested page could not be found.',
        active: '404',
        forceNoIndex: true,
        cssHref: assets.cssHref,
        mainHtml: notFoundMain,
      }),
    },
  ]

  const sitemapEntries = [
    { path: '/', title: site.brand.name, description: site.seo.defaultDescription },
    { path: '/privacy/', title: 'Privacy', description: site.privacy.summary },
  ]

  const resources: Record<string, string> = {
    'robots.txt': renderRobotsTxt(site, mode),
    'sitemap.xml': renderSitemapXml(site, sitemapEntries, mode),
    'llms.txt': renderLlmsTxt({ site, pages: sitemapEntries }),
    _headers: renderSecurityHeaders(mode),
  }

  return { pages, resources }
}
