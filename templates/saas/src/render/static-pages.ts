/**
 * Static HTML renderer for the SaaS template:
 * - Public marketing, pricing, privacy, and terms pages ship 0 KB JavaScript.
 * - Private /login/ and /app/ shells mount the React 19 + Base UI workspace and
 *   always carry noindex, nofollow (excluded from sitemap.xml & disallowed in robots.txt).
 */
import {
  buildLocaleAlternates,
  getLocaleLabel,
  interpolate,
  localeOutputFile,
  localePath,
  resolveLocalizedSite,
} from '../lib/i18n.ts'
import { getSaasMessages } from '../lib/messages.ts'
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

function formatPrice(amountCents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(amountCents / 100)
  } catch {
    return `${currency.toUpperCase()} ${(amountCents / 100).toFixed(2)}`
  }
}

function renderLocaleSwitcher(site: SiteConfig, activeLocale: string, basePath: string): string {
  if (site.site.supportedLocales.length <= 1) return ''
  const msg = getSaasMessages(activeLocale)
  const links = site.site.supportedLocales
    .map((loc) => {
      const href = localePath(basePath, loc, site.site.defaultLocale)
      const active = loc === activeLocale
      return `<a class="locale-pill" href="${escapeHtml(href)}" hreflang="${escapeHtml(loc)}" lang="${escapeHtml(loc)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(getLocaleLabel(loc))}</a>`
    })
    .join('\n          ')
  return `\n        <nav class="locale-switcher" aria-label="${escapeHtml(msg['nav.language'])}">\n          ${links}\n        </nav>`
}

function renderDocument(options: {
  site: SiteConfig
  mode: 'preview' | 'live'
  locale: string
  basePath: string
  title: string
  description: string
  canonicalPath?: string
  active: 'home' | 'pricing' | 'privacy' | 'terms' | 'login' | 'app' | '404'
  forceNoIndex?: boolean
  cssHref: string
  scriptSrc?: string
  mainHtml: string
  showLocaleSwitcher?: boolean
  jsonLd?: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>
}): string {
  const { site, mode, locale, basePath, cssHref, scriptSrc } = options
  const msg = getSaasMessages(locale)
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
    jsonLd: options.jsonLd,
  })
  const styleAttr = `--brand-accent:${escapeHtml(site.brand.accentColor)}`
  const scriptTag = scriptSrc
    ? `\n    <script type="module" src="${escapeHtml(scriptSrc)}"></script>`
    : ''
  const switcher =
    options.showLocaleSwitcher === false ? '' : renderLocaleSwitcher(site, locale, basePath)

  return `<!doctype html>
<html lang="${escapeHtml(locale)}" data-locale="${escapeHtml(locale)}" data-preset="${escapeHtml(site.theme.preset)}" data-theme="${escapeHtml(site.theme.mode)}" data-env="${mode}" style="${styleAttr}">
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
          <span class="brand-mark" aria-hidden="true">${escapeHtml(site.brand.shortName)}</span>
          <span>${escapeHtml(site.brand.name)}</span>
        </a>
        <div class="header-right">
          <nav class="header-nav" aria-label="${escapeHtml(msg['nav.primary'])}">
            <a class="nav-link" href="${escapeHtml(localized('/'))}"${options.active === 'home' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.home'])}</a>
            <a class="nav-link" href="${escapeHtml(localized('/pricing/'))}"${options.active === 'pricing' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.pricing'])}</a>
            <a class="nav-link" href="${escapeHtml(localized('/privacy/'))}"${options.active === 'privacy' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.privacy'])}</a>
            <a class="nav-link" href="/login/"${options.active === 'login' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.signIn'])}</a>
            <a class="btn btn-primary btn-compact" href="/app/"${options.active === 'app' ? ' aria-current="page"' : ''}>${escapeHtml(msg['nav.workspace'])}</a>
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
          <a href="${escapeHtml(localized('/pricing/'))}">${escapeHtml(msg['nav.pricing'])}</a>
          <a href="${escapeHtml(localized('/privacy/'))}">${escapeHtml(msg['nav.privacy'])}</a>
          <a href="${escapeHtml(localized('/terms/'))}">${escapeHtml(msg['nav.terms'])}</a>
          <a href="/login/">${escapeHtml(msg['nav.signIn'])}</a>
        </div>
      </div>
    </footer>
  </body>
</html>
`
}

export function buildAllSaasPages(
  baseSite: SiteConfig,
  mode: 'preview' | 'live',
  assets: { cssHref: string; appScript?: string },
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

  for (const locale of supportedLocales) {
    const site = resolveLocalizedSite(baseSite, locale)
    const msg = getSaasMessages(locale)
    const localized = (p: string) => localePath(p, locale, defaultLocale)
    const outFile = (f: string) => localeOutputFile(f, locale, defaultLocale)

    const saasConfig = site.saas ?? {
      heroEyebrow: 'Full-stack SaaS workspace',
      heroTitle: site.brand.name,
      heroDescription: site.brand.tagline,
      appTitle: `${site.brand.name} Workspace`,
      appDescription: 'Run structured brief audits, inspect your credit ledger, and manage billing credits.',
      signupBonusCredits: 5,
      jobCreditCost: 1,
      featuresList: [],
      faq: [],
    }
    const plans = site.payments?.plans ?? []
    const currency = site.payments?.currency ?? 'USD'

    // 1. Public 0-JS Marketing Homepage
    const homeRoute = localized('/')
    const featuresHtml = saasConfig.featuresList
      .map(
        (feat) =>
          `<article class="saas-card"><h3>${escapeHtml(feat.title)}</h3><p>${escapeHtml(feat.description)}</p></article>`,
      )
      .join('\n')
    const faqHtml = saasConfig.faq
      .map(
        (item) =>
          `<details class="faq-item"><summary>${escapeHtml(item.question)}</summary><p>${escapeHtml(item.answer)}</p></details>`,
      )
      .join('\n')

    const homeMain = `      <div class="shell saas-main">
        <section class="saas-hero">
          <div class="eyebrow">${escapeHtml(saasConfig.heroEyebrow)}</div>
          <h1 class="saas-title">${escapeHtml(saasConfig.heroTitle)}</h1>
          <p class="saas-lead">${escapeHtml(saasConfig.heroDescription)}</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="/app/">${escapeHtml(msg['hero.ctaPrimary'])}</a>
            <a class="btn btn-secondary" href="${escapeHtml(localized('/pricing/'))}">${escapeHtml(msg['hero.ctaPricing'])}</a>
          </div>
        </section>
        <section class="saas-section">
          <h2>${escapeHtml(msg['home.featuresTitle'])}</h2>
          <div class="saas-grid-3">${featuresHtml}</div>
        </section>
        <section class="saas-section">
          <h2>${escapeHtml(msg['home.workflowTitle'])}</h2>
          <ol class="workflow-grid">
            <li><span class="step-num">01</span><p>${escapeHtml(msg['home.step1'])}</p></li>
            <li><span class="step-num">02</span><p>${escapeHtml(msg['home.step2'])}</p></li>
            <li><span class="step-num">03</span><p>${escapeHtml(msg['home.step3'])}</p></li>
          </ol>
        </section>
        <section class="saas-section">
          <h2>${escapeHtml(msg['home.faqTitle'])}</h2>
          <div class="faq-list">${faqHtml}</div>
        </section>
      </div>`

    pages.push({
      route: homeRoute,
      outputFile: outFile('index.html'),
      html: renderDocument({
        site,
        mode,
        locale,
        basePath: '/',
        title: saasConfig.heroTitle,
        description: site.seo.defaultDescription,
        canonicalPath: homeRoute,
        active: 'home',
        cssHref: assets.cssHref,
        mainHtml: homeMain,
        jsonLd: [
          ...renderBrandEntityJsonLd({ ...site, site: { ...site.site, defaultLocale: locale } }),
          {
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: site.brand.name,
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web browser',
            description: site.seo.defaultDescription,
            inLanguage: locale,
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

    // 2. Public 0-JS Pricing Page
    const pricingRoute = localized('/pricing/')
    const pricingCards = plans
      .map((plan) => {
        const cadence = plan.billing === 'subscription' ? msg['pricing.monthly'] : msg['pricing.oneTime']
        const creditsLabel = plan.credits
          ? interpolate(msg['pricing.creditsIncluded'], { credits: plan.credits })
          : ''
        return `<article class="pricing-card">
  <div class="eyebrow">${escapeHtml(cadence)}</div>
  <h2>${escapeHtml(plan.name)}</h2>
  <div class="price-figure">${escapeHtml(formatPrice(plan.amountCents, plan.currency ?? currency))}</div>
  <p class="pricing-desc">${escapeHtml(plan.description)}</p>
  ${creditsLabel ? `<div class="metric-pill">${escapeHtml(creditsLabel)}</div>` : ''}
  <a class="btn btn-primary" href="/login/">${escapeHtml(msg['pricing.cta'])}</a>
</article>`
      })
      .join('\n')
    const pricingDesc = `${msg['pricing.lead']} ${plans.map((p) => `${p.name} ${formatPrice(p.amountCents, p.currency ?? currency)}`).join(', ')}.`.slice(0, 165)
    const pricingMain = `      <div class="shell saas-main">
        <section class="saas-hero">
          <div class="eyebrow">${escapeHtml(msg['pricing.eyebrow'])}</div>
          <h1 class="saas-title">${escapeHtml(msg['pricing.h1'])}</h1>
          <p class="saas-lead">${escapeHtml(msg['pricing.lead'])}</p>
        </section>
        <div class="pricing-grid">${pricingCards}</div>
        <p class="muted-note">${escapeHtml(msg['pricing.freeNote'])}</p>
      </div>`

    pages.push({
      route: pricingRoute,
      outputFile: outFile('pricing/index.html'),
      html: renderDocument({
        site,
        mode,
        locale,
        basePath: '/pricing/',
        title: msg['pricing.title'],
        description: pricingDesc,
        canonicalPath: pricingRoute,
        active: 'pricing',
        cssHref: assets.cssHref,
        mainHtml: pricingMain,
      }),
    })
    sitemapEntries.push({
      path: pricingRoute,
      title: msg['pricing.title'],
      description: pricingDesc,
      alternates: alternatesFor('/pricing/'),
    })

    // 3. Public 0-JS Privacy Page
    const privacyRoute = localized('/privacy/')
    const privacyMain = `      <div class="shell saas-main">
        <article class="prose-card">
          <div class="eyebrow">${escapeHtml(msg['privacy.eyebrow'])}</div>
          <h1 class="saas-title">${escapeHtml(msg['privacy.h1'])}</h1>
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
        description: site.privacy.summary.slice(0, 165),
        canonicalPath: privacyRoute,
        active: 'privacy',
        cssHref: assets.cssHref,
        mainHtml: privacyMain,
      }),
    })
    sitemapEntries.push({
      path: privacyRoute,
      title: msg['privacy.title'],
      description: site.privacy.summary.slice(0, 165),
      alternates: alternatesFor('/privacy/'),
    })

    // 4. Public 0-JS Terms Page
    const termsRoute = localized('/terms/')
    const termsDesc = `${msg['terms.body1']} ${msg['terms.body2']}`.slice(0, 165)
    const termsMain = `      <div class="shell saas-main">
        <article class="prose-card">
          <div class="eyebrow">${escapeHtml(msg['terms.eyebrow'])}</div>
          <h1 class="saas-title">${escapeHtml(msg['terms.h1'])}</h1>
          <p>${escapeHtml(msg['terms.body1'])}</p>
          <p>${escapeHtml(msg['terms.body2'])}</p>
          <p>${escapeHtml(msg['terms.body3'])}</p>
          <div><a class="btn btn-secondary" href="${escapeHtml(homeRoute)}">${escapeHtml(msg['terms.back'])}</a></div>
        </article>
      </div>`

    pages.push({
      route: termsRoute,
      outputFile: outFile('terms/index.html'),
      html: renderDocument({
        site,
        mode,
        locale,
        basePath: '/terms/',
        title: msg['terms.title'],
        description: termsDesc,
        canonicalPath: termsRoute,
        active: 'terms',
        cssHref: assets.cssHref,
        mainHtml: termsMain,
      }),
    })
    sitemapEntries.push({
      path: termsRoute,
      title: msg['terms.title'],
      description: termsDesc,
      alternates: alternatesFor('/terms/'),
    })
  }

  // 5. Private React App Shells (/login/ and /app/) — ALWAYS noindex, nofollow, EXCLUDED from sitemap
  const defaultMsg = getSaasMessages(defaultLocale)
  const loginMain = `      <div class="shell saas-main">
        <div id="root" data-saas-view="login">
          <section class="prose-card">
            <div class="eyebrow">Authentication</div>
            <h1 class="saas-title">${escapeHtml(defaultMsg['login.h1'])}</h1>
            <p>${escapeHtml(defaultMsg['login.fallback'])}</p>
            <div class="hero-actions">
              <a class="btn btn-secondary" href="/">Back to overview</a>
              <a class="btn btn-secondary" href="/pricing/">View pricing</a>
            </div>
          </section>
        </div>
      </div>`

  pages.push({
    route: '/login/',
    outputFile: 'login/index.html',
    html: renderDocument({
      site: baseSite,
      mode,
      locale: defaultLocale,
      basePath: '/login/',
      title: defaultMsg['login.title'],
      description: defaultMsg['login.description'],
      active: 'login',
      forceNoIndex: true,
      showLocaleSwitcher: false,
      cssHref: assets.cssHref,
      scriptSrc: assets.appScript,
      mainHtml: loginMain,
    }),
  })

  const appMain = `      <div class="shell saas-main">
        <div id="root" data-saas-view="app">
          <section class="prose-card">
            <div class="eyebrow">Private workspace</div>
            <h1 class="saas-title">${escapeHtml(defaultMsg['app.h1'])}</h1>
            <p>${escapeHtml(defaultMsg['app.fallback'])}</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/login/">Sign in</a>
              <a class="btn btn-secondary" href="/pricing/">View pricing</a>
            </div>
          </section>
        </div>
      </div>`

  pages.push({
    route: '/app/',
    outputFile: 'app/index.html',
    html: renderDocument({
      site: baseSite,
      mode,
      locale: defaultLocale,
      basePath: '/app/',
      title: defaultMsg['app.title'],
      description: defaultMsg['app.description'],
      active: 'app',
      forceNoIndex: true,
      showLocaleSwitcher: false,
      cssHref: assets.cssHref,
      scriptSrc: assets.appScript,
      mainHtml: appMain,
    }),
  })

  // 6. Root 404.html (0 JS, always noindex)
  const notFoundMain = `      <div class="shell saas-main">
        <section class="prose-card">
          <div class="eyebrow">${escapeHtml(defaultMsg['notFound.eyebrow'])}</div>
          <h1 class="saas-title">${escapeHtml(defaultMsg['notFound.h1'])}</h1>
          <p>${escapeHtml(defaultMsg['notFound.body'])}</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="/">${escapeHtml(defaultMsg['notFound.backHome'])}</a>
            <a class="btn btn-secondary" href="/pricing/">${escapeHtml(defaultMsg['nav.pricing'])}</a>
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
      showLocaleSwitcher: false,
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
