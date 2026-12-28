/**
 * [INPUT]: 仅按显式路径读取资源或技能数据。默认返回示例。
 * [OUTPUT]: 去除本机路径的目录、精选标记、译文、标签与有序专题。
 * [POS]: 把通用链接和技能卡片统一成稳定条目。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function createItemSlug(id) {
  const normalized = String(id ?? '')
    .toLowerCase()
    .replace(/\.curated/g, 'curated')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'entry'
}

export function createCategorySlug(category) {
  const normalized = String(category ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || (category ? 'group-' + Buffer.from(category).toString('hex').slice(0,90) : 'general')
}

function buildSampleItems() {
  const samples = [
    {
      id: 'sample/docs/checklist',
      name: 'checklist',
      repository: 'sample-local/docs',
      path: 'entries/checklist-docs.md',
      commit: null,
      source: null,
      licenseSignal: 'sample',
      licenseSource: null,
      tested: false,
      ownerProject: false,
      category: 'Documents',
      title: 'Sample Entry: Review a document checklist',
      summary: 'Placeholder sample item showing how a task-focused document entry renders inside the directory.',
      check: 'Replace sample entries with verified local data before publishing a live directory.',
      isSample: true,
    },
    {
      id: 'sample/qa/checklist',
      name: 'checklist',
      repository: 'sample-local/qa',
      path: 'entries/checklist-qa.md',
      commit: null,
      source: null,
      licenseSignal: 'sample',
      licenseSource: null,
      tested: false,
      ownerProject: false,
      category: 'Quality',
      title: 'Sample Entry: Check a release checklist (duplicate name demo)',
      summary: 'Intentionally shares the name "checklist" to prove unique IDs and slugs keep colliding names separate.',
      check: 'Confirm both "checklist" items link to distinct detail URLs.',
      isSample: true,
    },
    {
      id: 'sample/writing/outline',
      name: 'outline',
      repository: 'sample-local/writing',
      path: 'entries/outline.md',
      commit: null,
      source: null,
      licenseSignal: 'sample',
      licenseSource: null,
      tested: false,
      ownerProject: false,
      category: 'Writing',
      title: 'Sample Entry: Draft a structured outline',
      summary: 'Demonstrates category browsing, task summaries, and honest untested badges with zero fabricated metrics.',
      check: 'Verify no invented author name, external link, or download count appears.',
      isSample: true,
    },
    {
      id: 'sample/research/notes',
      name: 'notes-synthesis',
      repository: 'sample-local/research',
      path: 'entries/notes-synthesis.md',
      commit: null,
      source: null,
      licenseSignal: 'sample',
      licenseSource: null,
      tested: false,
      ownerProject: false,
      category: 'Research',
      title: 'Sample Entry: Organize interview notes',
      summary: 'Placeholder research card illustrating metadata tables and source attribution fields.',
      check: 'Add a real upstream source URL only after checking provenance.',
      isSample: true,
    },
    {
      id: 'sample/development/triage',
      name: 'bug-triage',
      repository: 'sample-local/development',
      path: 'entries/bug-triage.md',
      commit: null,
      source: null,
      licenseSignal: 'sample',
      licenseSource: null,
      tested: false,
      ownerProject: false,
      category: 'Development',
      title: 'Sample Entry: Sort reproducible bug reports',
      summary: 'Placeholder engineering card demonstrating search across titles, names, and categories.',
      check: 'Verify reproduction steps before marking any entry as tested.',
      isSample: true,
    },
    {
      id: 'sample/visuals/audit',
      name: 'contrast-check',
      repository: 'sample-local/visuals',
      path: 'entries/contrast-check.md',
      commit: null,
      source: null,
      licenseSignal: 'sample',
      licenseSource: null,
      tested: false,
      ownerProject: false,
      category: 'Visuals',
      title: 'Sample Entry: Check interface contrast',
      summary: 'Placeholder visuals card for testing multi-category filter pills and empty-state recovery.',
      check: 'Inspect light contrast and keyboard focus rings across desktop and mobile.',
      isSample: true,
    },
  ]

  return {
    asOf: 'sample-fallback',
    count: samples.length,
    isSampleDataset: true,
    originLabel: 'Built-in 6-entry sample dataset (no external file loaded)',
    items: samples.map((item) => ({
      ...item,
      slug: createItemSlug(item.id),
      categorySlug: createCategorySlug(item.category),
    })),
  }
}

function translations(data, fields) {
  if (data == null) return {}
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid translations')
  const entries = Object.entries(data).map(([code, values]) => {
    if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(code) || !values || typeof values !== 'object') throw new Error('Invalid translation')
    const copy = {}
    for (const key of fields) {
      if (values[key] == null) continue
      if (typeof values[key] !== 'string' || !values[key].trim()) throw new Error('Invalid translated '+key)
      copy[key] = values[key].trim()
    }
    if (!Object.keys(copy).length) throw new Error('Empty translation')
    return [code, copy]
  })
  return Object.fromEntries(entries)
}

export function validateCollections(groups = [], items) {
  const known = new Set(items.map(item => item.id))
  const slugs = new Set()
  if (!Array.isArray(groups)) throw new Error('Invalid collections')
  return groups.map(({slug,title,description,itemIds,translations:copy}) => {
    if (typeof slug !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slugs.has(slug)) throw new Error('Invalid or duplicate collection slug')
    slugs.add(slug)
    if (![title,description].every(v=>typeof v==='string' && v.trim())) throw new Error('Missing collection title or description')
    if (!Array.isArray(itemIds) || !itemIds.length || itemIds.length!==new Set(itemIds).size || !itemIds.every(id=>known.has(id))) throw new Error('Invalid collection members')
    return {slug,title:title.trim(),description:description.trim(),itemIds,translations:translations(copy,['title','description'])}
  })
}

export function validateCard(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Directory item at index ${index} must be an object.`)
  }
  const generic = raw.kind === 'resource'
  if (generic) {
    const url = new URL(raw.url ?? raw.source)
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Resource requires a public HTTPS link')
    raw = { ...raw, source:url.href, name:raw.title, repository:url.hostname, path:url.pathname, check:raw.note ?? raw.check ?? raw.summary }
  }
  const required = ['id', 'name', 'repository', 'path', 'category', 'title', 'summary', 'check']
  for (const field of required) {
    if (typeof raw[field] !== 'string' || !raw[field].trim()) {
      throw new Error(`Directory item at index ${index} is missing non-empty string field "${field}".`)
    }
  }
  if (raw.featured !== undefined && typeof raw.featured !== 'boolean') {
    throw new Error(`Directory item at index ${index} requires a boolean featured flag.`)
  }
  const id = raw.id.trim()
  const tags = raw.tags ?? []
  if (!Array.isArray(tags) || tags.length>20 || !tags.every(tag=>typeof tag==='string' && tag.trim() && tag.length<=64)) throw new Error('Invalid tags')
  const source = typeof raw.source === 'string' && /^https?:\/\//i.test(raw.source.trim()) ? raw.source.trim() : null
  const licenseSource =
    typeof raw.licenseSource === 'string' && /^https?:\/\//i.test(raw.licenseSource.trim())
      ? raw.licenseSource.trim()
      : null
  return {
    id,
    ...(generic ? { kind: 'resource' } : {}),
    ...(tags.length ? { tags:[...new Set(tags.map(t=>t.trim()))] } : {}),
    ...(raw.translations ? { translations:translations(raw.translations,['title','summary','check']) } : {}),
    slug: createItemSlug(id),
    name: raw.name.trim(),
    repository: raw.repository.trim(),
    path: raw.path.trim(),
    commit: typeof raw.commit === 'string' && raw.commit.trim() ? raw.commit.trim() : null,
    source,
    licenseSignal: typeof raw.licenseSignal === 'string' && raw.licenseSignal.trim() ? raw.licenseSignal.trim() : 'unspecified',
    licenseSource,
    tested: raw.tested === true,
    ownerProject: raw.ownerProject === true,
    ...(raw.featured === undefined ? {} : { featured: raw.featured }),
    category: raw.category.trim(),
    categorySlug: createCategorySlug(raw.category.trim()),
    title: raw.title.trim(),
    summary: raw.summary.trim(),
    check: raw.check.trim(),
    isSample: raw.isSample === true,
  }
}

export function loadDirectoryDataset({ explicitDataPath = null, sampleOnly = false } = {}) {
  if (sampleOnly || !explicitDataPath) {
    return buildSampleItems()
  }

  const candidate = resolve(explicitDataPath)
  if (!existsSync(candidate)) {
    throw new Error(`Specified data file not found: ${candidate}`)
  }

  const rawText = readFileSync(candidate, 'utf8')
  const parsed = JSON.parse(rawText)
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
    throw new Error('Directory data JSON must have a top-level "items" array.')
  }

  const items = parsed.items.map((entry, idx) => validateCard(entry, idx))
  const seenIds = new Set()
  const seenSlugs = new Set()
  for (const item of items) {
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate directory item id detected: "${item.id}".`)
    }
    if (seenSlugs.has(item.slug)) {
      throw new Error(`Duplicate directory item slug "${item.slug}" derived from id "${item.id}".`)
    }
    seenIds.add(item.id)
    seenSlugs.add(item.slug)
  }

  return {
    asOf: typeof parsed.asOf === 'string' && parsed.asOf.trim() ? parsed.asOf.trim() : 'local-import',
    count: items.length,
    ...(parsed.collections ? {collections:validateCollections(parsed.collections,items)} : {}),
    isSampleDataset: false,
    // 只记录条数，避免把源文件路径写入站点。
    originLabel: `Local JSON import (${items.length} entries)`,
    items,
  }
}
