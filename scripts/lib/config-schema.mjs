/**
 * [INPUT]: 读取预设、能力图和 Commerce 策略、站点 JSON 和命令行覆盖项。
 * [OUTPUT]: 产出已校验的模板、站点配置和数据位置。
 * [POS]: 校验创作页、App、Wiki 行业选项、设计方向、统计版本、一次性计费和内容广告，SaaS 按需保留 Commerce。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { resolveCapabilities } from './capabilities.mjs'
import { normalizeCommerce } from './commerce.mjs'
import { products } from './products.mjs'
import { normalizeAds } from '../../templates/ads/scripts/ads.mjs'
import {
  A7S_ALLOWED_MODULES,
  SUPPORTED_ENVIRONMENTS,
  SUPPORTED_PRESETS,
  SUPPORTED_TEMPLATES,
  SUPPORTED_THEME_MODES,
} from './constants.mjs'

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function requireString(obj, path, errors, { allowEmpty = false } = {}) {
  const value = obj?.[path.at(-1)]
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) {
    errors.push(`Config field "${path.join('.')}" must be a non-empty string.`)
    return ''
  }
  return value.trim()
}

function assertHexColor(value, fieldPath, errors) {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    errors.push(`Config field "${fieldPath}" must be a 6-digit hex color like "#171717".`)
    return '#171717'
  }
  return value.trim()
}

function assertSafeActionUrl(value, fieldPath, errors) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') {
    errors.push(`Config field "${fieldPath}" must be a string URL (https:// or mailto:).`)
    return undefined
  }
  const trimmed = value.trim()
  if (!trimmed) return undefined
  try {
    // Allow template placeholders like {id} and {title} when validating URL scheme
    const probe = trimmed.replaceAll('{id}', 'entry-id').replaceAll('{title}', 'entry-title')
    const parsed = new URL(probe)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'mailto:') {
      errors.push(`Config field "${fieldPath}" must use https:// or mailto: (got "${parsed.protocol}").`)
      return undefined
    }
    return trimmed
  } catch {
    errors.push(`Config field "${fieldPath}" must be a valid https:// or mailto: URL.`)
    return undefined
  }
}

function isPlaceholderHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.toLowerCase()
    return (
      parsed.protocol !== 'https:' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === 'example.com' ||
      host === 'example.org' ||
      host === 'example.net' ||
      host === 'your-domain.com' ||
      host.endsWith('.example') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost') ||
      host.endsWith('.invalid')
    )
  } catch {
    return true
  }
}

function normalizeSameAs(value, errors) {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) {
    errors.push('Config field "brand.sameAs" must be an array of https:// URLs.')
    return undefined
  }
  const seen = new Set()
  const cleaned = []
  for (const entry of value) {
    if (typeof entry !== 'string' || !entry.trim()) {
      errors.push('Every entry in "brand.sameAs" must be a non-empty https:// URL string.')
      continue
    }
    const trimmed = entry.trim()
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== 'https:') {
        errors.push(`Config field "brand.sameAs" entry must use https:// (got "${parsed.protocol}").`)
        continue
      }
      if (!seen.has(trimmed)) {
        seen.add(trimmed)
        cleaned.push(trimmed)
      }
    } catch {
      errors.push(`Config field "brand.sameAs" contains invalid URL "${trimmed}".`)
    }
  }
  return cleaned.length > 0 ? cleaned : undefined
}

function slugifyPackageName(raw) {
  const slug = String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '')
  return /^[a-z]/.test(slug) ? slug : `site-${slug || 'app'}`
}

export function validateAndNormalizeConfig(rawConfig, templateOverride, options = {}) {
  const { withAds = null, withPayments = null, localesOverride = null, a7sModulesOverride = null } = options
  const errors = []
  if (!isRecord(rawConfig)) {
    throw new Error('Config JSON must be an object.')
  }

  const resolved = resolveCapabilities(rawConfig,templateOverride,options)
  const composition = resolved.graph
  rawConfig=resolved.raw
  const template = (templateOverride ?? rawConfig.template ?? '').toString().trim()
  if (!SUPPORTED_TEMPLATES.has(template)) {
    errors.push(`Template must be one of: ${[...SUPPORTED_TEMPLATES].join(', ')} (got "${template}").`)
  }
  if (templateOverride && rawConfig.template && rawConfig.template !== templateOverride) {
    errors.push(
      `Config template "${rawConfig.template}" does not match --template "${templateOverride}".`,
    )
  }

  const brand = isRecord(rawConfig.brand) ? rawConfig.brand : {}
  if (!isRecord(rawConfig.brand)) errors.push('Config field "brand" must be an object.')
  const brandName = requireString(brand, ['brand', 'name'], errors)
  const shortName =
    typeof brand.shortName === 'string' && brand.shortName.trim()
      ? brand.shortName.trim().slice(0, 4)
      : brandName.slice(0, 2).toUpperCase()
  const tagline = requireString(brand, ['brand', 'tagline'], errors)
  const accentColor = brand.accentColor
    ? assertHexColor(brand.accentColor, 'brand.accentColor', errors)
    : '#171717'
  const contactEmail =
    typeof brand.contactEmail === 'string' && brand.contactEmail.trim()
      ? brand.contactEmail.trim()
      : 'hello@site.example'
  const sameAs = normalizeSameAs(brand.sameAs, errors)

  const site = isRecord(rawConfig.site) ? rawConfig.site : {}
  if (!isRecord(rawConfig.site)) errors.push('Config field "site" must be an object.')
  const siteUrl = requireString(site, ['site', 'url'], errors).replace(/\/+$/, '')
  try {
    const parsedUrl = new URL(siteUrl)
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      errors.push('Config field "site.url" must use https:// (or http:// for local testing).')
    }
  } catch {
    errors.push(`Config field "site.url" must be a valid URL (got "${siteUrl}").`)
  }

  const defaultLocale =
    typeof site.defaultLocale === 'string' && site.defaultLocale.trim() ? site.defaultLocale.trim() : 'en'
  const bcp47Re = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/
  const rawLocalesList = localesOverride
    ? String(localesOverride)
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    : Array.isArray(site.supportedLocales) && site.supportedLocales.length > 0
      ? site.supportedLocales.map((v) => String(v).trim()).filter(Boolean)
      : [defaultLocale]
  const supportedLocales = [...new Set(rawLocalesList)]
  for (const loc of supportedLocales) {
    if (!bcp47Re.test(loc)) {
      errors.push(`Config field "site.supportedLocales" contains invalid BCP 47 locale "${loc}".`)
    }
  }
  if (!supportedLocales.includes(defaultLocale)) {
    if (localesOverride) {
      supportedLocales.unshift(defaultLocale)
    } else {
      errors.push(`Config field "site.supportedLocales" must include defaultLocale "${defaultLocale}".`)
    }
  }

  let localesOverrides
  if (rawConfig.locales !== undefined) {
    if (!isRecord(rawConfig.locales)) {
      errors.push('Config field "locales" must be an object keyed by locale code.')
    } else {
      const normalized = {}
      for (const [loc, block] of Object.entries(rawConfig.locales)) {
        if (!isRecord(block)) {
          errors.push(`Config field "locales.${loc}" must be an object.`)
          continue
        }
        if (supportedLocales.includes(loc)) {
          normalized[loc] = block
        }
      }
      if (Object.keys(normalized).length > 0) {
        localesOverrides = normalized
      }
    }
  }

  const environment =
    typeof rawConfig.environment === 'string' && rawConfig.environment.trim()
      ? rawConfig.environment.trim()
      : 'preview'
  if (!SUPPORTED_ENVIRONMENTS.has(environment)) {
    errors.push(`Config field "environment" must be "preview" or "production" (got "${environment}").`)
  }

  const noindex = typeof rawConfig.noindex === 'boolean' ? rawConfig.noindex : environment !== 'production'
  const allowIndexingInProduction =
    typeof rawConfig.allowIndexingInProduction === 'boolean'
      ? rawConfig.allowIndexingInProduction
      : environment === 'production' && !noindex

  const theme = isRecord(rawConfig.theme) ? rawConfig.theme : {}
  const rawPreset = typeof theme.preset === 'string' && theme.preset.trim() ? theme.preset.trim() : 'vercel'
  if (!SUPPORTED_PRESETS.has(rawPreset)) {
    errors.push(`Config field "theme.preset" must be one of: ${[...SUPPORTED_PRESETS].join(', ')}.`)
  }
  const rawDesignSlug = typeof theme.designSlug === 'string' && theme.designSlug.trim() ? theme.designSlug.trim() : null
  const preset = rawPreset === 'designbookmark' || rawDesignSlug ? 'design-md' : rawPreset
  const designSlug = rawDesignSlug ?? (rawPreset === 'designbookmark' ? 'designbookmark' : null)
  const mode = typeof theme.mode === 'string' && theme.mode.trim() ? theme.mode.trim() : 'light'
  if (!SUPPORTED_THEME_MODES.has(mode)) {
    errors.push(`Config field "theme.mode" must be one of: ${[...SUPPORTED_THEME_MODES].join(', ')}.`)
  }

  const seo = isRecord(rawConfig.seo) ? rawConfig.seo : {}
  if (!isRecord(rawConfig.seo)) errors.push('Config field "seo" must be an object.')
  const titleTemplate =
    typeof seo.titleTemplate === 'string' && seo.titleTemplate.trim()
      ? seo.titleTemplate.trim()
      : `%s | ${brandName}`
  const defaultDescription = requireString(seo, ['seo', 'defaultDescription'], errors)
  const ogImage =
    typeof seo.ogImage === 'string' && seo.ogImage.trim() ? seo.ogImage.trim() : '/og-card.png'
  const twitterCard =
    seo.twitterCard === 'summary' || seo.twitterCard === 'summary_large_image'
      ? seo.twitterCard
      : 'summary_large_image'
  const aiCrawlersRaw = seo.aiCrawlers === undefined ? 'allow' : String(seo.aiCrawlers).trim()
  if (aiCrawlersRaw !== 'allow' && aiCrawlersRaw !== 'block') {
    errors.push(`Config field "seo.aiCrawlers" must be "allow" or "block" (got "${aiCrawlersRaw}").`)
  }
  const aiCrawlers = aiCrawlersRaw === 'block' ? 'block' : 'allow'
  const isPublicProductionSite =
    environment === 'production' && !noindex && allowIndexingInProduction && !isPlaceholderHost(siteUrl)
  const rawIndexNowEnabled = isRecord(seo.indexNow) ? seo.indexNow.enabled : undefined
  let indexNowEnabled
  if (typeof rawIndexNowEnabled === 'boolean') {
    if (rawIndexNowEnabled && !isPublicProductionSite) {
      errors.push(
        'Config field "seo.indexNow.enabled" cannot be true for preview, noindex, or placeholder-domain sites.',
      )
    }
    indexNowEnabled = rawIndexNowEnabled
  } else {
    indexNowEnabled = isPublicProductionSite
  }

  const privacy = isRecord(rawConfig.privacy) ? rawConfig.privacy : {}
  const normalizedPrivacy = {
    summary:
      typeof privacy.summary === 'string' && privacy.summary.trim()
        ? privacy.summary.trim()
        : template === 'saas'
          ? 'Account email, salted password hashes, credit ledger entries, and job records are stored in the application database to deliver your workspace. Third-party trackers and ads are disabled by default.'
          : 'All content stays local to your browser with no accounts, ads, or third-party trackers enabled.',
    dataStaysLocal:
      typeof privacy.dataStaysLocal === 'boolean'
        ? privacy.dataStaysLocal
        : template !== 'saas',
    analyticsNote:
      typeof privacy.analyticsNote === 'string' && privacy.analyticsNote.trim()
        ? privacy.analyticsNote.trim()
        : 'Third-party analytics are disabled by default. Local test events never include user input text and isolate non-production traffic.',
  }

  const rawFeatures = isRecord(rawConfig.features) ? rawConfig.features : {}
  const requestedPaymentProvider = withPayments ? String(withPayments).trim().toLowerCase() : null
  const commerce = normalizeCommerce(rawConfig.commerce, requestedPaymentProvider || rawConfig.payments ||
    (template !== 'saas' && rawFeatures.payments) || (template === 'saas' && rawFeatures.payments === false))
  const validPaymentProviders =
    template === 'saas' ? new Set(['waffo', 'dodo', 'stripe']) : new Set(['waffo', 'dodo'])
  if (requestedPaymentProvider && !validPaymentProviders.has(requestedPaymentProvider)) {
    errors.push(
      `--with-payments must be one of ${[...validPaymentProviders].join(', ')} (got "${withPayments}").`,
    )
  }
  const features = {
    login:
      template === 'saas'
        ? Boolean(rawFeatures.login ?? true)
        : Boolean(rawFeatures.login ?? false),
    payments:
      template === 'saas'
        ? Boolean(rawFeatures.payments ?? true) || Boolean(requestedPaymentProvider)
        : Boolean(rawFeatures.payments ?? false) || Boolean(requestedPaymentProvider),
    ai: Boolean(rawFeatures.ai ?? false),
    ads: rawFeatures.ads === true || withAds !== null,
    thirdPartyAnalytics: Boolean(rawFeatures.thirdPartyAnalytics ?? false),
  }
  if (template === 'saas') {
    if (!features.login && !composition) {
      errors.push('SaaS template requires features.login to be true.')
    }
  } else if (features.login || features.ai) {
    errors.push(
      'XiaoYi Starter Lite/Wiki/Tool/App templates do not install login or AI modules. Keep them false or use --template saas.',
    )
  }

  let ads
  if (features.ads) {
    const input = isRecord(rawConfig.ads) ? rawConfig.ads : {}
    ads = normalizeAds({ ...input, provider: withAds ?? input.provider }, template)
    const label = ads.provider === 'adsense' ? 'Google AdSense' : 'Adsterra'
    if (features.payments || commerce) errors.push('Separate ad-supported content from payment pages.')
    normalizedPrivacy.summary = 'Content pages may display ads from ' + label + ' after permission. Search runs locally.'
    normalizedPrivacy.analyticsNote = 'The advertising provider may process cookies and device information after permission.'
    normalizedPrivacy.dataStaysLocal = false
  }

  let paymentsConfig
  if (features.payments && !commerce) {
    const rawPayments = isRecord(rawConfig.payments) ? rawConfig.payments : {}
    const provider = String(
      requestedPaymentProvider ?? rawPayments.provider ?? 'waffo',
    )
      .trim()
      .toLowerCase()
    if (!validPaymentProviders.has(provider)) {
      errors.push(
        `Config field "payments.provider" must be one of ${[...validPaymentProviders].join(', ')} (got "${provider}").`,
      )
    }
    const currency =
      typeof rawPayments.currency === 'string' && /^[A-Z]{3}$/i.test(rawPayments.currency.trim())
        ? rawPayments.currency.trim().toUpperCase()
        : 'USD'
    const rawPlans = Array.isArray(rawPayments.plans) ? rawPayments.plans : []
    const plans = []
    if (rawPlans.length === 0 && template === 'saas') {
      // A7s Builder Commerce manages live product catalogs & plans in /admin + D1.
    } else if (rawPlans.length === 0 && requestedPaymentProvider) {
      plans.push({
        id: 'pro-pass',
        name: `${brandName} Pro Pass`,
        description: `One-time supporter unlock for ${brandName}.`,
        amountCents: 900,
        billing: 'one_time',
      })
    } else if (rawPlans.length === 0) {
      errors.push(
        'Config field "payments.plans" must be a non-empty array when features.payments is true (or pass --with-payments waffo|dodo).',
      )
    } else {
      const seenPlanIds = new Set()
      for (const entry of rawPlans) {
        if (!isRecord(entry)) {
          errors.push('Every item in "payments.plans" must be an object.')
          continue
        }
        const id = typeof entry.id === 'string' ? entry.id.trim() : ''
        const name = typeof entry.name === 'string' ? entry.name.trim() : ''
        const description = typeof entry.description === 'string' ? entry.description.trim() : ''
        const amountCents = Number(entry.amountCents)
        const billing = entry.billing === 'subscription' ? 'subscription' : entry.billing === 'one_time' ? 'one_time' : ''
        if (!id || !/^[a-z0-9][a-z0-9_-]{0,48}$/i.test(id)) {
          errors.push(`Invalid payment plan id "${id}".`)
        } else if (seenPlanIds.has(id)) {
          errors.push(`Duplicate payment plan id "${id}".`)
        } else {
          seenPlanIds.add(id)
        }
        if (!name) errors.push(`Payment plan "${id || '?'}" requires a non-empty name.`)
        if (!Number.isInteger(amountCents) || amountCents <= 0) {
          errors.push(`Payment plan "${id || '?'}" amountCents must be a positive integer.`)
        }
        if (template !== 'saas' && billing === 'subscription') {
          errors.push('Lightweight payments only support one_time. Use saas for subscriptions.')
        }
        if (!billing) {
          errors.push(`Payment plan "${id || '?'}" billing must be "one_time" or "subscription".`)
        }
        let credits
        if (entry.credits !== undefined) {
          const parsedCredits = Number(entry.credits)
          if (!Number.isInteger(parsedCredits) || parsedCredits <= 0) {
            errors.push(`Payment plan "${id || '?'}" credits must be a positive integer.`)
          } else {
            credits = parsedCredits
          }
        }
        const entitlementTier =
          typeof entry.entitlementTier === 'string' && entry.entitlementTier.trim()
            ? entry.entitlementTier.trim()
            : template === 'saas'
              ? 'pro'
              : undefined
        plans.push({
          id,
          name,
          description: description || name,
          amountCents,
          billing,
          ...(credits !== undefined ? { credits } : {}),
          ...(entitlementTier ? { entitlementTier } : {}),
        })
      }
    }
    if (template === 'tool' && provider === 'waffo') {
      if (plans.length !== 1 || currency !== 'USD' || !Number.isSafeInteger(plans[0]?.amountCents)) {
        errors.push('Waffo tool checkout requires one fixed-price one_time USD product.')
      }
      normalizedPrivacy.summary = 'Text stays in your browser. Optional purchases use Waffo and an anonymous order record.'
    }
    paymentsConfig = {
      provider: provider === 'dodo' ? 'dodo' : provider === 'stripe' ? 'stripe' : 'waffo',
      currency,
      plans,
    }
  }

  let directory
  if (rawConfig.wiki?.profile !== undefined && (template !== 'wiki' || !['game','farm'].includes(rawConfig.wiki.profile))) {
    errors.push('wiki.profile must be game or farm and requires template wiki')
  }
  let wiki
  let tool
  let saas
  let localDataPath = null

  if (template === 'lite') {
    const rawDir = isRecord(rawConfig.directory) ? rawConfig.directory : {}
    directory = {
      heroEyebrow:
        typeof rawDir.heroEyebrow === 'string' && rawDir.heroEyebrow.trim()
          ? rawDir.heroEyebrow.trim()
          : 'Curated task directory',
      heroTitle:
        typeof rawDir.heroTitle === 'string' && rawDir.heroTitle.trim()
          ? rawDir.heroTitle.trim()
          : `${brandName}`,
      heroDescription:
        typeof rawDir.heroDescription === 'string' && rawDir.heroDescription.trim()
          ? rawDir.heroDescription.trim()
          : tagline,
      searchPlaceholder:
        typeof rawDir.searchPlaceholder === 'string' && rawDir.searchPlaceholder.trim()
          ? rawDir.searchPlaceholder.trim()
          : 'Search by task, name, repository, or category...',
      sourceLabel:
        typeof rawDir.sourceLabel === 'string' && rawDir.sourceLabel.trim()
          ? rawDir.sourceLabel.trim()
          : 'Original source',
      sampleNotice:
        typeof rawDir.sampleNotice === 'string' && rawDir.sampleNotice.trim()
          ? rawDir.sampleNotice.trim()
          : 'Entries are catalogued by metadata only. Untested items are marked honestly and linked directly to their original source.',
    }
    const submitUrl = assertSafeActionUrl(rawDir.submitUrl, 'directory.submitUrl', errors)
    if (submitUrl) {
      directory.submitUrl = submitUrl
      directory.submitLabel =
        typeof rawDir.submitLabel === 'string' && rawDir.submitLabel.trim()
          ? rawDir.submitLabel.trim()
          : undefined
    }
    const reportIssueUrl = assertSafeActionUrl(rawDir.reportIssueUrl, 'directory.reportIssueUrl', errors)
    if (reportIssueUrl) {
      directory.reportIssueUrl = reportIssueUrl
      directory.reportIssueLabel =
        typeof rawDir.reportIssueLabel === 'string' && rawDir.reportIssueLabel.trim()
          ? rawDir.reportIssueLabel.trim()
          : undefined
    }
    if (isRecord(rawConfig.dataSource) && typeof rawConfig.dataSource.localPath === 'string' && rawConfig.dataSource.localPath.trim()) {
      localDataPath = rawConfig.dataSource.localPath.trim()
    }
  }

  if (template === 'wiki') {
    const rawWiki = isRecord(rawConfig.wiki) ? rawConfig.wiki : {}
    wiki = {
      ...(rawWiki.profile ? {profile:rawWiki.profile} : {}),
      heroEyebrow:
        typeof rawWiki.heroEyebrow === 'string' && rawWiki.heroEyebrow.trim()
          ? rawWiki.heroEyebrow.trim()
          : 'Structured knowledge base',
      heroTitle:
        typeof rawWiki.heroTitle === 'string' && rawWiki.heroTitle.trim()
          ? rawWiki.heroTitle.trim()
          : brandName,
      heroDescription:
        typeof rawWiki.heroDescription === 'string' && rawWiki.heroDescription.trim()
          ? rawWiki.heroDescription.trim()
          : tagline,
      searchPlaceholder:
        typeof rawWiki.searchPlaceholder === 'string' && rawWiki.searchPlaceholder.trim()
          ? rawWiki.searchPlaceholder.trim()
          : 'Search articles, sections, or headings... (/)',
    }
    const editBaseUrl = assertSafeActionUrl(rawWiki.editBaseUrl, 'wiki.editBaseUrl', errors)
    if (editBaseUrl) {
      wiki.editBaseUrl = editBaseUrl
      wiki.editLabel =
        typeof rawWiki.editLabel === 'string' && rawWiki.editLabel.trim()
          ? rawWiki.editLabel.trim()
          : 'Edit this page'
    }
  }

  const { studio }=products(rawConfig,template,features,supportedLocales,errors)
  if (template === 'tool' && !studio) {
    const rawTool = isRecord(rawConfig.tool) ? rawConfig.tool : {}
    const slug = slugifyPackageName(brandName)
    tool = {
      heroEyebrow:
        typeof rawTool.heroEyebrow === 'string' && rawTool.heroEyebrow.trim()
          ? rawTool.heroEyebrow.trim()
          : 'Local browser utility',
      heroTitle:
        typeof rawTool.heroTitle === 'string' && rawTool.heroTitle.trim()
          ? rawTool.heroTitle.trim()
          : 'Clean and deduplicate text lists',
      heroDescription:
        typeof rawTool.heroDescription === 'string' && rawTool.heroDescription.trim()
          ? rawTool.heroDescription.trim()
          : tagline,
      privacyBadge:
        typeof rawTool.privacyBadge === 'string' && rawTool.privacyBadge.trim()
          ? rawTool.privacyBadge.trim()
          : 'Runs locally in your browser · Input text never leaves your device',
      downloadFilename:
        typeof rawTool.downloadFilename === 'string' && /^[a-z0-9][a-z0-9._-]{0,60}\.txt$/i.test(rawTool.downloadFilename.trim())
          ? rawTool.downloadFilename.trim()
          : `${slug}-cleaned-list.txt`,
    }
  }

  if (template === 'saas') {
    const rawA7s = isRecord(rawConfig.a7s) ? rawConfig.a7s : {}
    const rawSaas = isRecord(rawConfig.saas) ? rawConfig.saas : {}
    const rawModules = a7sModulesOverride
      ? String(a7sModulesOverride)
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean)
      : Array.isArray(rawA7s.modules) && rawA7s.modules.length > 0
        ? rawA7s.modules.map((m) => String(m).trim()).filter(Boolean)
        : Array.isArray(rawSaas.a7sModules) && rawSaas.a7sModules.length > 0
          ? rawSaas.a7sModules.map((m) => String(m).trim()).filter(Boolean)
          : ['commerce']
    const uniqueModules = composition && !composition.a7sCommerce ? [] : [...new Set(['commerce', ...rawModules])]
    for (const mod of uniqueModules) {
      if (!A7S_ALLOWED_MODULES.has(mod)) {
        errors.push(
          `Unknown A7s module "${mod}". Allowed: ${[...A7S_ALLOWED_MODULES].join(', ')}.`,
        )
      }
    }
    saas = {
      a7sModules: uniqueModules,
      ...(rawSaas.demo === 'quote' ? { demo: 'quote' } : {}),
      ...(typeof rawSaas.audience === 'string' && rawSaas.audience.trim()
        ? { audience: rawSaas.audience.trim() }
        : {}),
      ...(typeof rawSaas.primaryAction === 'string' && rawSaas.primaryAction.trim()
        ? { primaryAction: rawSaas.primaryAction.trim() }
        : {}),
      ...(typeof rawSaas.layout === 'string' && rawSaas.layout.trim()
        ? { layout: rawSaas.layout.trim() }
        : {}),
    }
  }

  if(template==='app'){
    normalizedPrivacy.dataStaysLocal=false
    normalizedPrivacy.summary='Creating a link stores your invitation on this service. Anyone with its private link can read it after it opens. Keep your management key to revoke access.'
  }
  const metrics = rawConfig.metrics?.enabled === true
  if (metrics && (template === 'saas' || typeof rawConfig.metrics.revision !== 'string' || !/^[\w.-]{1,64}$/.test(rawConfig.metrics.revision ?? ''))) errors.push('Metrics require a static site and revision')
  const direction = rawConfig.theme?.direction ?? ({ app:'editorial', tool:'utility', lite:'gallery', wiki:'editorial', saas:'professional' })[template]
  if (!['utility','gallery','editorial','professional','playful','premium'].includes(direction)) errors.push('Invalid theme.direction')
  if (errors.length > 0) {
    throw new Error(`Invalid site configuration:\n${errors.map((e) => `  - ${e}`).join('\n')}`)
  }

  const packageSlug = slugifyPackageName(rawConfig.slug ?? brandName)

  // Clean-room site.config.json (never embeds local filesystem paths or generator-only flags)
  const siteConfig = {
    template,
    environment,
    noindex,
    allowIndexingInProduction,
    brand: {
      name: brandName,
      shortName,
      tagline,
      accentColor,
      contactEmail,
      ...(sameAs ? { sameAs } : {}),
    },
    site: {
      url: siteUrl,
      defaultLocale,
      supportedLocales,
    },
    ...(localesOverrides ? { locales: localesOverrides } : {}),
    theme: {
      direction,
      preset,
      ...(designSlug ? { designSlug } : {}),
      mode,
    },
    seo: {
      titleTemplate,
      defaultDescription,
      ogImage,
      twitterCard,
      aiCrawlers,
      indexNow: {
        enabled: indexNowEnabled,
      },
    },
    privacy: normalizedPrivacy,
    ...(metrics ? { metrics: { enabled: true, revision: rawConfig.metrics.revision } } : {}),
    features,
    ...(ads ? { ads } : {}),
    ...(composition ? { composition } : {}),
    ...(commerce ? { commerce } : {}),
    ...(paymentsConfig ? { payments: paymentsConfig } : {}),
    ...(directory ? { directory } : {}),
    ...(wiki ? { wiki } : {}),
    ...(tool ? { tool } : {}),
    ...(studio ? { studio } : {}),
    ...(saas ? { saas } : {}),
  }

  return {
    template,
    packageSlug,
    siteConfig,
    localDataPath,
  }
}
