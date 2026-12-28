/**
 * [INPUT]: 读取规范化站点配置。
 * [OUTPUT]: 提供静态站类型和 URL 判断。
 * [POS]: 静态模板共用契约，声明创作页、Wiki 行业选项、组合清单、站内 Commerce、轻量收款与内容广告。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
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
  template: 'lite' | 'wiki' | 'tool' | 'app' | 'saas'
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
    direction?: string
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
  composition?: {
    schema: 1
    preset: 'lite' | 'wiki' | 'tool' | 'app' | 'saas'
    backend: 'embedded' | 'commerce-server' | null
    access: 'none' | 'anonymous' | 'account' | 'commerce'
    enabled: Record<string, { enabled: true } & Record<string, unknown>>
    nodes: Array<{ id: string; source: string; requires: string[]; check: string }>
    checks: string[]
    commands: Array<{ dir: '.' | 'commerce-server'; task: string }>
    artifacts: string[]
    a7sCommerce: boolean
  }
  features: SiteFeatures
  metrics?: { enabled: boolean; revision: string }
  ads?: { provider: 'adsense'; approved: boolean; client: string; slot: string }
    | { provider: 'adsterra'; approved: boolean; scriptUrl: string; sellers: string[] }
  commerce?: {
    enabled: true
    identity: 'anonymous' | 'account'
    providers: Array<'waffo' | 'dodo' | 'stripe'>
    primaryProvider: 'waffo' | 'dodo' | 'stripe'
    oneTime: boolean
    subscriptions: boolean
    credits: boolean
    entitlements: true
    upgrades: boolean
  }
  payments?: {
    provider: 'waffo' | 'dodo' | 'stripe'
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
    profile?: 'game' | 'farm'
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
  studio?: {
    profile: 'image' | 'custom' | 'invitation'
    pages: Array<{ slug:string; title:string; description:string; sample:string; detail:string; format:'portrait'|'landscape'|'square' }>
    downloadFilename:string
    task:{selector:string;contrast:string[];checks:string[]}
    events:Record<string,string>
    history:boolean
    collaboration:boolean
    scheduledUnlock:boolean
  }
  saas?: {
    a7sModules: string[]
    audience?: string
    primaryAction?: string
    layout?: string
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
