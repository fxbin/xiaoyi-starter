/**
 * [INPUT]: 目录静态条目、位置和本机偏好。
 * [OUTPUT]: 筛选、收藏、最近浏览与列表视图。
 * [POS]: 仅记录条目 ID，隐私模式退回内存。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
/**
 * Lightweight client enhancement for the Lite directory homepage (zero framework runtime).
 * Preserves full static HTML fallback when JavaScript is disabled.
 * Includes active category scrolling and `/` key badge flash.
 * Distinguishes directory_view and source_click local events.
 */
import { trackLocalEvent } from '../lib/analytics.ts'

const form = document.querySelector<HTMLFormElement>('[data-filter-form]')
const input = document.querySelector<HTMLInputElement>('[data-search-input]')
const searchKbd = document.querySelector<HTMLElement>('[data-search-kbd]')
const clearBtn = document.querySelector<HTMLButtonElement>('[data-clear-filters]')
const emptyClearBtn = document.querySelector<HTMLButtonElement>('[data-empty-clear]')
const resultCount = document.querySelector<HTMLElement>('[data-result-count]')
const emptyState = document.querySelector<HTMLElement>('[data-empty-state]')

const cards = [...document.querySelectorAll<HTMLElement>('[data-skill-card]')]
const pills = [...document.querySelectorAll<HTMLAnchorElement>('[data-category-pill]')]

const total = cards.length
const homeBasePath = form?.dataset.homePath ?? '/'
let kbdTimer: number | null = null

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function scrollToCategory(scrollActiveIntoView = false): void {
  if (!scrollActiveIntoView) return
  const active = pills.find((pill) => pill.classList.contains('is-active')) ?? pills[0]
  if (!active) return
  active.scrollIntoView({
    inline: 'nearest',
    block: 'nearest',
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  })
}

function flashSearchKbd(): void {
  if (!searchKbd) return
  searchKbd.setAttribute('data-key-active', 'true')
  if (kbdTimer !== null) window.clearTimeout(kbdTimer)
  kbdTimer = window.setTimeout(() => {
    searchKbd.removeAttribute('data-key-active')
  }, 140)
}

function readStateFromUrl(): { q: string; category: string } {
  const params = new URLSearchParams(window.location.search)
  return {
    q: params.get('q') ?? '',
    category: params.get('category') ?? '',
  }
}

function writeStateToUrl(q: string, category: string, replace = false): void {
  const params = new URLSearchParams()
  if (q.trim()) params.set('q', q.trim())
  if (category) params.set('category', category)
  const query = params.toString()
  const nextUrl = query ? `${homeBasePath}?${query}` : homeBasePath
  if (nextUrl === `${window.location.pathname}${window.location.search}`) return
  if (replace) window.history.replaceState({ q, category }, '', nextUrl)
  else window.history.pushState({ q, category }, '', nextUrl)
}

let currentCategory = ''
let lastSearchSignature = ''
const recentActionTimestamps = new Map<string, number>()

function shouldDedupeClick(key: string, windowMs = 500): boolean {
  const now = Date.now()
  const prev = recentActionTimestamps.get(key)
  if (prev !== undefined && now - prev < windowMs) {
    return true
  }
  recentActionTimestamps.set(key, now)
  return false
}

function getCategoryDisplayName(slug: string): string {
  if (!slug) return ''
  const matching = pills.find((pill) => (pill.dataset.categoryPill ?? '') === slug)
  if (!matching) return slug
  const clone = matching.cloneNode(true) as HTMLElement
  clone.querySelector('.pill-count')?.remove()
  return clone.textContent?.trim() || slug
}

let scope = 'all'
const originalEmpty=emptyState?.querySelector('h2')?.textContent ?? ''
const originalHint=emptyState?.querySelector('p')?.textContent ?? ''

const grid = document.querySelector<HTMLElement>('[data-card-grid]')
const controls = document.querySelector<HTMLElement>('[data-view-controls]')
const tr = (en:string,zh:string,ja:string) => document.documentElement.lang.startsWith('zh') ? zh :
  document.documentElement.lang === 'ja' ? ja : en
function recall(key:string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(list) ? list.filter(item => typeof item === 'string') : []
  } catch { return [] }
}
function remember(key:string, entries:string[]) {
  try { localStorage.setItem(key, JSON.stringify(entries)) } catch { /* 禁用存储时只在当前页保留 */ }
}
const saved = new Set(recall('xy.saved'))
const recent = recall('xy.recent')
const selectors = new Map<string,HTMLButtonElement>()
function action(name:string, click:()=>void) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = name
  button.onclick = click
  controls?.append(button)
  return button
}
if (grid && controls) {
  for (const [id,name] of [['all',tr('Explore','发现','探す')],['saved',tr('Saved','收藏','保存')],['recent',tr('Recent','最近','履歴')]]) {
    selectors.set(id,action(name,() => { scope=id; applyFilter(input?.value ?? '',currentCategory) }))
  }
  const toggle = action('', () => {
    const list = grid.classList.toggle('compact-list')
    toggle.textContent = list ? tr('Grid','网格','グリッド') : tr('List','列表','リスト')
    remember('xy.layout',list ? ['list'] : [])
  })
  toggle.textContent = tr('List','列表','リスト')
  if (recall('xy.layout')[0] === 'list') toggle.click()
  for (const card of cards) {
    const id = card.dataset.key ?? ''
    const btn = document.createElement('button')
    const paint = () => {
      btn.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4Q6 3 7 3H17Q18 3 18 4V21L12 17L6 21Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"/></svg>'
      btn.setAttribute('aria-pressed',String(saved.has(id)))
      btn.setAttribute('aria-label',tr('Save ','收藏 ','保存 ') + card.querySelector('h2')?.textContent)
    }
    btn.type='button'
    btn.className='favorite'
    btn.onclick = () => {
      if (saved.has(id)) saved.delete(id)
      else saved.add(id)
      remember('xy.saved',[...saved])
      paint()
      applyFilter(input?.value ?? '',currentCategory)
    }
    paint()
    card.prepend(btn)
    card.addEventListener('click',e=>{
      if (!(e.target instanceof Element && e.target.closest('a'))) return
      try { sessionStorage.setItem('xy.scope',scope) } catch { /* 保留本页状态 */ }
      const index=recent.indexOf(id)
      if (index>=0) recent.splice(index,1)
      recent.unshift(id)
      remember('xy.recent',recent.slice(0,20))
    })
  }
}
function applyFilter(q: string, category: string, scrollPill = false): number {
  const normalizedQuery = q.trim().toLowerCase()
  let visible = 0
  for (const card of cards) {
    const matchesCat = !category || card.dataset.category === category
    const matchesQuery = !normalizedQuery || (card.dataset.search ?? '').includes(normalizedQuery)
    const key = card.dataset.key ?? ''
    const show = matchesCat && matchesQuery && (scope==='all' || (scope==='saved' ? saved.has(key) : recent.includes(key)))
    card.style.order = scope === 'recent' ? String(recent.indexOf(key)) : ''
    card.hidden = !show
    if (show) visible++
  }

  for (const pill of pills) {
    const isActive = (pill.dataset.categoryPill ?? '') === category
    pill.classList.toggle('is-active', isActive)
    if (isActive) pill.setAttribute('aria-current', 'true')
    else pill.removeAttribute('aria-current')
  }

  scrollToCategory(scrollPill)

  for (const [name,btn] of selectors) btn.setAttribute('aria-pressed',String(name===scope))
  const savedButton=selectors.get('saved')
  if (savedButton) savedButton.textContent=tr('Saved','收藏','保存')+' · '+cards.filter(el=>saved.has(el.dataset.key??'')).length
  if (emptyState && !visible) {
    const title=emptyState.querySelector('h2')
    const hint=emptyState.querySelector('p')
    const plain=!normalizedQuery && !category && scope!=='all'
    if (title) title.textContent=!plain?originalEmpty:scope==='saved'?tr('No saved items yet','还没有收藏','保存した項目はありません'):tr('No recent visits','还没有浏览记录','閲覧履歴はありません')
    if (hint) hint.textContent=!plain?originalHint:scope==='saved'?tr('Use the bookmark on a card to keep it here.','点击卡片上的书签即可收藏。','カードのしおりから保存できます。'):tr('Open a resource to add it to this list.','打开条目后会在此显示。','項目を開くとここに表示されます。')
  }
  const hasFilters = Boolean(normalizedQuery || category || scope !== 'all')
  if (clearBtn) clearBtn.hidden = !normalizedQuery && !category
  if (emptyState) emptyState.hidden = visible > 0
  if (resultCount) {
    const categoryLabel = getCategoryDisplayName(category)
    const allTpl = resultCount.dataset.showingTemplate ?? 'Showing {visible} of {total} entries'
    const filteredTpl =
      resultCount.dataset.showingFilteredTemplate ??
      'Showing {visible} of {total} entries in {category}'
    resultCount.textContent = (hasFilters && categoryLabel ? filteredTpl : allTpl)
      .replaceAll('{visible}', String(visible))
      .replaceAll('{total}', String(total))
      .replaceAll('{category}', categoryLabel)
  }
  return visible
}

function resetFilters(): void {
  scope = 'all'
  if (input) input.value = ''
  currentCategory = ''
  lastSearchSignature = ''
  writeStateToUrl('', '')
  applyFilter('', '', true)
  input?.focus()
}

if (input && cards.length > 0) {
  const referrer = document.referrer && new URL(document.referrer)
  if (referrer && referrer.origin===location.origin && referrer.pathname.includes('/skills/')) {
    try {
      const last = sessionStorage.getItem('xy.scope')
      if (last && selectors.has(last)) scope=last
    } catch { /* 私密窗口保留默认视图 */ }
  }
  const initial = readStateFromUrl()
  currentCategory = initial.category
  input.value = initial.q
  lastSearchSignature = `${initial.q.trim().toLowerCase()}::${initial.category}`
  const visible = applyFilter(initial.q, initial.category, Boolean(initial.category))
  trackLocalEvent('directory_view', {
    page: 'home',
    category: initial.category || 'all',
    resultCount: visible,
  })

  input.addEventListener('input', () => {
    const q = input.value
    writeStateToUrl(q, currentCategory, true)
    applyFilter(q, currentCategory, false)
  })

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (input.value || currentCategory || scope !== 'all')) {
      event.preventDefault()
      resetFilters()
    }
  })

  form?.addEventListener('submit', (event) => {
    event.preventDefault()
    const q = input.value
    writeStateToUrl(q, currentCategory)
    const count = applyFilter(q, currentCategory, false)
    const signature = `${q.trim().toLowerCase()}::${currentCategory}`
    if (signature === lastSearchSignature) return
    lastSearchSignature = signature
    trackLocalEvent('directory_view', {
      page: 'search',
      category: currentCategory || 'all',
      resultCount: count,
    })
  })

  for (const pill of pills) {
    pill.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      const nextCategory = pill.dataset.categoryPill ?? ''
      if (nextCategory === currentCategory) {
        scrollToCategory(true)
        return
      }
      currentCategory = nextCategory
      const q = input.value
      lastSearchSignature = `${q.trim().toLowerCase()}::${currentCategory}`
      writeStateToUrl(q, currentCategory)
      const count = applyFilter(q, currentCategory, true)
      trackLocalEvent('directory_view', {
        page: 'category_filter',
        category: currentCategory || 'all',
        resultCount: count,
      })
    })
  }

  clearBtn?.addEventListener('click', resetFilters)
  emptyClearBtn?.addEventListener('click', resetFilters)

  window.addEventListener('popstate', () => {
    const next = readStateFromUrl()
    currentCategory = next.category
    input.value = next.q
    lastSearchSignature = `${next.q.trim().toLowerCase()}::${next.category}`
    applyFilter(next.q, next.category, true)
  })

  // 详情返回后从本机存储恢复用户的筛选视图，搜索词仍由原路径处理。
  window.addEventListener('pageshow',e=>{
    if (!e.persisted) return
    applyFilter(input.value,currentCategory)
  })
  // Keyboard shortcut `/` focuses search cleanly and flashes the shortcut badge
  window.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
    event.preventDefault()
    flashSearchKbd()
    input.focus()
  })

  // Track external source clicks and sample downloads separately with rapid double-click guard
  document.addEventListener('click', (event) => {
    const downloadAnchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-download-link]')
    if (downloadAnchor) {
      const fileName = downloadAnchor.dataset.fileName ?? ''
      const artifactId = downloadAnchor.dataset.artifactId ?? fileName
      if (shouldDedupeClick(`download:${artifactId}:${downloadAnchor.href}`)) return
      trackLocalEvent('download_initiated', {
        page: 'home',
        artifactId,
        fileName,
      })
      return
    }

    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-source-link]')
    if (!anchor) return
    const itemId = anchor.dataset.itemId ?? ''
    const linkType = anchor.dataset.sourceLink ?? 'card'
    if (shouldDedupeClick(`source:${linkType}:${itemId}:${anchor.href}`)) return
    trackLocalEvent('source_click', {
      page: 'home',
      itemId,
      repository: anchor.dataset.repository ?? '',
      linkType,
      tested: anchor.dataset.tested === 'true',
    })
  })
}
