/**
 * [INPUT]: 目录 JSON。
 * [OUTPUT]: 资源与技能条目、精选标记、标签、专题和分类汇总。
 * [POS]: 供静态目录渲染器复用。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
/**
 * Shared types for the Lite directory dataset.
 */

export interface DirectoryItem {
  kind?: 'resource'
  tags?: string[]
  id: string
  slug: string
  name: string
  repository: string
  path: string
  commit: string | null
  source: string | null
  licenseSignal: string
  licenseSource: string | null
  tested: boolean
  ownerProject: boolean
  featured?: boolean
  category: string
  categorySlug: string
  title: string
  summary: string
  check: string
  isSample?: boolean
  translations?: Record<string, { title?: string; summary?: string; check?: string }>
}

export interface DirectoryDataset {
  asOf: string
  count: number
  isSampleDataset: boolean
  originLabel: string
  items: DirectoryItem[]
  collections?: {
    slug: string
    title: string
    description: string
    itemIds: string[]
    translations?: Record<string, {title?: string; description?: string}>
  }[]
}

export interface CategorySummary {
  name: string
  slug: string
  count: number
}

export function getCategories(items: ReadonlyArray<DirectoryItem>): CategorySummary[] {
  const counts = new Map<string, CategorySummary>()
  for (const item of items) {
    const existing = counts.get(item.categorySlug)
    if (existing) existing.count++
    else counts.set(item.categorySlug, { name: item.category, slug: item.categorySlug, count: 1 })
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
