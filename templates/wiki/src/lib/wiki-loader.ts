/**
 * Loads Markdown articles from content/articles/ (plus optional content/<locale>/articles/ overrides),
 * builds section hierarchy, validates [[wikilinks]], computes bidirectional backlinks,
 * prev/next links, and compact per-locale offline search indexes.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { localePath } from './i18n.ts'
import { parseFrontmatter, renderMarkdown, slugifyHeading, type TocEntry } from './markdown.ts'

export interface WikiArticle {
  slug: string
  title: string
  section: string
  sectionSlug: string
  sectionOrder: number
  order: number
  updated: string
  summary: string
  tags: string[]
  html: string
  toc: TocEntry[]
  outgoingLinks: string[]
  backlinks: Array<{ slug: string; title: string; section: string }>
  prev: { slug: string; title: string } | null
  next: { slug: string; title: string } | null
  excerpt: string
  isFallbackLocale: boolean
}

export interface WikiSection {
  slug: string
  title: string
  order: number
  articles: WikiArticle[]
}

export interface WikiSearchEntry {
  slug: string
  title: string
  section: string
  href: string
  summary: string
  tags: string[]
  headings: string[]
  excerpt: string
}

export interface LocaleWikiData {
  locale: string
  articles: WikiArticle[]
  sections: WikiSection[]
  searchIndex: WikiSearchEntry[]
}

export type WikiDataByLocale = Record<string, LocaleWikiData>

interface RawArticleFile {
  slug: string
  title: string
  section: string
  sectionSlug: string
  sectionOrder: number
  order: number
  updated: string
  summary: string
  tags: string[]
  body: string
  isFallbackLocale: boolean
}

function readArticleDir(dir: string, isFallbackLocale: boolean): Map<string, RawArticleFile> {
  const map = new Map<string, RawArticleFile>()
  if (!existsSync(dir)) return map
  const files = readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .sort((a, b) => a.localeCompare(b))

  for (const file of files) {
    const raw = readFileSync(join(dir, file), 'utf8')
    const { data, body } = parseFrontmatter(raw)
    const fallbackSlug = file.replace(/^\d+-/, '').replace(/\.md$/i, '').toLowerCase()
    const slug = (data.slug ?? fallbackSlug).trim().toLowerCase()
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
      throw new Error(`Invalid wiki article slug "${slug}" in ${file}.`)
    }
    if (map.has(slug)) {
      throw new Error(`Duplicate wiki article slug "${slug}" in ${dir}.`)
    }
    const title = (data.title ?? slug).trim()
    const section = (data.section ?? 'General').trim()
    map.set(slug, {
      slug,
      title,
      section,
      sectionSlug: slugifyHeading(section),
      sectionOrder: data.sectionOrder ?? 99,
      order: data.order ?? 99,
      updated: (data.updated ?? '2026-12-25').trim(),
      summary: (data.summary ?? `${title} reference article.`).trim(),
      tags: Array.isArray(data.tags) ? data.tags : [],
      body,
      isFallbackLocale,
    })
  }
  return map
}

export function loadWikiContent(
  contentRoot: string,
  defaultLocale: string,
  supportedLocales: ReadonlyArray<string>,
): WikiDataByLocale {
  const baseArticles = readArticleDir(join(contentRoot, 'articles'), false)
  if (baseArticles.size === 0) {
    throw new Error(`No Markdown wiki articles found in ${join(contentRoot, 'articles')}.`)
  }

  const byLocale: WikiDataByLocale = {}
  const locales = supportedLocales.length > 0 ? supportedLocales : [defaultLocale]

  for (const locale of locales) {
    const merged = new Map<string, RawArticleFile>()
    for (const [slug, entry] of baseArticles.entries()) {
      merged.set(slug, { ...entry, isFallbackLocale: locale !== defaultLocale })
    }
    if (locale !== defaultLocale) {
      const overrides = readArticleDir(join(contentRoot, locale, 'articles'), false)
      for (const [slug, entry] of overrides.entries()) {
        merged.set(slug, entry)
      }
    }

    const sortedRaw = [...merged.values()].sort(
      (a, b) =>
        a.sectionOrder - b.sectionOrder ||
        a.section.localeCompare(b.section) ||
        a.order - b.order ||
        a.title.localeCompare(b.title),
    )

    const resolveWikilink = (targetSlug: string) => {
      const target = merged.get(targetSlug)
      if (!target) return null
      return {
        href: localePath(`/articles/${target.slug}/`, locale, defaultLocale),
        title: target.title,
      }
    }

    const compiled: WikiArticle[] = sortedRaw.map((raw) => {
      const rendered = renderMarkdown(raw.body, {
        resolveWikilink,
        strictWikilinks: true,
      })
      return {
        slug: raw.slug,
        title: raw.title,
        section: raw.section,
        sectionSlug: raw.sectionSlug,
        sectionOrder: raw.sectionOrder,
        order: raw.order,
        updated: raw.updated,
        summary: raw.summary,
        tags: raw.tags,
        html: rendered.html,
        toc: rendered.toc,
        outgoingLinks: rendered.outgoingLinks,
        backlinks: [],
        prev: null,
        next: null,
        excerpt: rendered.plainText.slice(0, 260),
        isFallbackLocale: raw.isFallbackLocale,
      }
    })

    const articleMap = new Map(compiled.map((a) => [a.slug, a]))

    // Populate bidirectional backlinks
    for (const article of compiled) {
      for (const targetSlug of article.outgoingLinks) {
        if (targetSlug === article.slug) continue
        const target = articleMap.get(targetSlug)
        if (!target) continue
        if (!target.backlinks.some((b) => b.slug === article.slug)) {
          target.backlinks.push({
            slug: article.slug,
            title: article.title,
            section: article.section,
          })
        }
      }
    }

    // Populate global prev/next navigation
    for (let i = 0; i < compiled.length; i++) {
      compiled[i].prev =
        i > 0 ? { slug: compiled[i - 1].slug, title: compiled[i - 1].title } : null
      compiled[i].next =
        i < compiled.length - 1
          ? { slug: compiled[i + 1].slug, title: compiled[i + 1].title }
          : null
    }

    // Group sections in order
    const sectionMap = new Map<string, WikiSection>()
    for (const article of compiled) {
      let sec = sectionMap.get(article.sectionSlug)
      if (!sec) {
        sec = {
          slug: article.sectionSlug,
          title: article.section,
          order: article.sectionOrder,
          articles: [],
        }
        sectionMap.set(article.sectionSlug, sec)
      }
      sec.articles.push(article)
    }

    const sections = [...sectionMap.values()].sort(
      (a, b) => a.order - b.order || a.title.localeCompare(b.title),
    )

    const searchIndex: WikiSearchEntry[] = compiled.map((article) => ({
      slug: article.slug,
      title: article.title,
      section: article.section,
      href: localePath(`/articles/${article.slug}/`, locale, defaultLocale),
      summary: article.summary,
      tags: article.tags,
      headings: article.toc.map((t) => t.text),
      excerpt: article.excerpt,
    }))

    byLocale[locale] = { locale, articles: compiled, sections, searchIndex }
  }

  return byLocale
}
