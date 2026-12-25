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
  tool?: Partial<NonNullable<SiteConfig['tool']>>
}

export interface SiteConfig {
  template: 'lite' | 'tool'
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
      billing: 'one_time' | 'subscription'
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
  tool?: {
    heroEyebrow: string
    heroTitle: string
    heroDescription: string
    privacyBadge: string
    downloadFilename: string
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
