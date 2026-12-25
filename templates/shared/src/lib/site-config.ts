/**
 * Shared site configuration contract.
 * Centralized brand, locale, domain, theme, SEO, privacy, and feature switches.
 */

export type ThemePreset =
  | 'vercel'
  | 'apple'
  | 'claude'
  | 'airbnb'
  | 'supabase'
  | 'wise'
  | 'ibm'
  | 'clickhouse'
  | 'posthog'
  | 'resend'
  | 'editorial-paper'
  | 'slate'
  | 'design-md'
  | 'designbookmark'
export type ThemeMode = 'light' | 'dark' | 'system'
export type SiteEnvironment = 'preview' | 'production'

export interface SiteFeatures {
  login: boolean
  payments: boolean
  ai: boolean
  ads: boolean
  thirdPartyAnalytics: boolean
}

export interface LocalizedSiteOverrides {
  brand?: {
    tagline?: string
  }
  seo?: {
    titleTemplate?: string
    defaultDescription?: string
  }
  privacy?: Partial<SiteConfig['privacy']>
  directory?: Partial<NonNullable<SiteConfig['directory']>>
  wiki?: Partial<NonNullable<SiteConfig['wiki']>>
  tool?: Partial<NonNullable<SiteConfig['tool']>>
  saas?: Partial<NonNullable<SiteConfig['saas']>>
}

export interface SiteConfig {
  template: 'lite' | 'wiki' | 'tool' | 'saas'
  environment: SiteEnvironment
  noindex: boolean
  allowIndexingInProduction: boolean
  brand: {
    name: string
    shortName: string
    tagline: string
    accentColor: string
    contactEmail: string
    sameAs?: string[]
  }
  site: {
    url: string
    defaultLocale: string
    supportedLocales: string[]
  }
  locales?: Record<string, LocalizedSiteOverrides>
  theme: {
    preset: ThemePreset
    designSlug?: string
    mode: ThemeMode
  }
  seo: {
    titleTemplate: string
    defaultDescription: string
    ogImage: string
    twitterCard: 'summary' | 'summary_large_image'
    aiCrawlers?: 'allow' | 'block'
    indexNow: {
      enabled: boolean
    }
  }
  privacy: {
    summary: string
    dataStaysLocal: boolean
    analyticsNote: string
  }
  features: SiteFeatures
  payments?: {
    provider: 'waffo' | 'dodo'
    currency: string
    plans: Array<{
      id: string
      name: string
      description: string
      amountCents: number
      currency?: string
      billing: 'one_time' | 'subscription'
      credits?: number
      entitlementTier?: string
    }>
  }
  directory?: {
    heroEyebrow: string
    heroTitle: string
    heroDescription: string
    searchPlaceholder: string
    sourceLabel: string
    sampleNotice: string
    submitUrl?: string
    submitLabel?: string
    reportIssueUrl?: string
    reportIssueLabel?: string
  }
  wiki?: {
    heroEyebrow: string
    heroTitle: string
    heroDescription: string
    searchPlaceholder: string
    editBaseUrl?: string
    editLabel?: string
  }
  tool?: {
    heroEyebrow: string
    heroTitle: string
    heroDescription: string
    privacyBadge: string
    downloadFilename: string
  }
  saas?: {
    heroEyebrow: string
    heroTitle: string
    heroDescription: string
    appTitle: string
    appDescription: string
    signupBonusCredits: number
    jobCreditCost: number
    featuresList: Array<{ title: string; description: string }>
    faq: Array<{ question: string; answer: string }>
  }
}

export function isPlaceholderDomain(rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  if (!trimmed) return true
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()
    if (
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
    ) {
      return true
    }
    return false
  } catch {
    return true
  }
}
