/**
 * [INPUT]: 站点语言列表和本地覆盖字段。
 * [OUTPUT]: 语言名称、区域匹配、路由和多语言链接。
 * [POS]: 仅界面回退基础语言，路径保持配置原值。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { SiteConfig } from './site-config.ts'

export const LOCALE_LABELS: Record<string, string> = {
  en: 'English',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
  'pt-BR': 'Português',
  zh: '简体中文',
}

const dictionaries = ['en','zh-CN','ja','ko','de','es','fr','pt-BR'] as const
export function dictionaryLocale(locale:string): typeof dictionaries[number] {
  const lower=locale.toLowerCase()
  const exact=dictionaries.find(k=>k.toLowerCase()===lower)
  if (exact) return exact
  const base=lower.split('-')[0]
  if (base==='zh' && !['zh','zh-hans','zh-sg'].includes(lower)) return 'en'
  return dictionaries.find(k=>k.split('-')[0]===base) ?? 'en'
}

export function getLocaleLabel(locale: string): string {
  return LOCALE_LABELS[locale] ?? locale
}

export function normalizeLocaleCode(
  candidate: string | undefined,
  supportedLocales: ReadonlyArray<string>,
  defaultLocale: string,
): string {
  if (!candidate) return defaultLocale
  const lower = candidate.trim().toLowerCase()
  return supportedLocales.find((loc) => loc.toLowerCase() === lower) ?? defaultLocale
}

export function localePath(basePath: string, locale: string, defaultLocale: string): string {
  const clean = basePath.startsWith('/') ? basePath : `/${basePath}`
  if (locale === defaultLocale) return clean
  return clean === '/' ? `/${locale}/` : `/${locale}${clean}`
}

export function localeOutputFile(baseOutputFile: string, locale: string, defaultLocale: string): string {
  const clean = baseOutputFile.replace(/^\/+/, '')
  if (locale === defaultLocale) return clean
  return `${locale}/${clean}`
}

export function stripLocale(
  pathname: string,
  supportedLocales: ReadonlyArray<string>,
  defaultLocale: string,
): { locale: string; basePath: string } {
  const clean = pathname.startsWith('/') ? pathname : `/${pathname}`
  for (const loc of supportedLocales) {
    if (loc === defaultLocale) continue
    const prefix = `/${loc}`
    if (clean === prefix) return { locale: loc, basePath: '/' }
    if (clean.startsWith(`${prefix}/`)) {
      return { locale: loc, basePath: clean.slice(prefix.length) || '/' }
    }
  }
  return { locale: defaultLocale, basePath: clean }
}

export function buildLocaleAlternates(
  origin: string,
  basePath: string,
  supportedLocales: ReadonlyArray<string>,
  defaultLocale: string,
): Array<{ hreflang: string; href: string }> {
  if (supportedLocales.length <= 1) return []
  const normalizedOrigin = origin.replace(/\/+$/, '')
  const entries = supportedLocales.map((locale) => ({
    hreflang: locale,
    href: `${normalizedOrigin}${localePath(basePath, locale, defaultLocale)}`,
  }))
  entries.push({
    hreflang: 'x-default',
    href: `${normalizedOrigin}${localePath(basePath, defaultLocale, defaultLocale)}`,
  })
  return entries
}

export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  )
}

export function resolveLocalizedSite(site: SiteConfig, locale: string): SiteConfig {
  const override = site.locales?.[locale]
  if (!override) return site
  return {
    ...site,
    brand: {
      ...site.brand,
      ...(override.brand?.tagline ? { tagline: override.brand.tagline } : {}),
    },
    seo: {
      ...site.seo,
      ...(override.seo?.titleTemplate ? { titleTemplate: override.seo.titleTemplate } : {}),
      ...(override.seo?.defaultDescription ? { defaultDescription: override.seo.defaultDescription } : {}),
    },
    privacy: {
      ...site.privacy,
      ...(override.privacy ?? {}),
    },
    ...(site.directory
      ? {
          directory: {
            ...site.directory,
            ...(override.directory ?? {}),
          },
        }
      : {}),
    ...(site.wiki
      ? {
          wiki: {
            ...site.wiki,
            ...(override.wiki ?? {}),
          },
        }
      : {}),
    ...(site.tool
      ? {
          tool: {
            ...site.tool,
            ...(override.tool ?? {}),
          },
        }
      : {}),
    ...(site.saas
      ? {
          saas: {
            ...site.saas,
            ...(override.saas ?? {}),
          },
        }
      : {}),
  }
}
