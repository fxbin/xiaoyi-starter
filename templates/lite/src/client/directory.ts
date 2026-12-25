/**
 * Lightweight client enhancement for the Lite directory homepage (zero framework runtime).
 * Preserves full static HTML fallback when JavaScript is disabled.
 * Includes sliding active category pill indicator and `/` key badge flash.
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
const pillRail = document.querySelector<HTMLElement>('[data-pill-rail]')
const cards = [...document.querySelectorAll<HTMLElement>('[data-skill-card]')]
const pills = [...document.querySelectorAll<HTMLAnchorElement>('[data-category-pill]')]

const total = cards.length
const homeBasePath = form?.dataset.homePath ?? '/'
let kbdTimer: number | null = null

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function syncPillIndicator(scrollActiveIntoView = false): void {
  if (!pillRail) return
  const active = pills.find((pill) => pill.classList.contains('is-active')) ?? pills[0]
  if (!active) return
  if (scrollActiveIntoView) {
    active.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }
  const railRect = pillRail.getBoundingClientRect()
  const activeRect = active.getBoundingClientRect()
  const x = Math.round(activeRect.left - railRect.left - pillRail.clientLeft + pillRail.scrollLeft)
  const y = Math.round(activeRect.top - railRect.top - pillRail.clientTop + pillRail.scrollTop)
  pillRail.style.setProperty('--pill-x', `${x}px`)
  pillRail.style.setProperty('--pill-y', `${y}px`)
  pillRail.style.setProperty('--pill-w', `${Math.round(active.offsetWidth)}px`)
  pillRail.style.setProperty('--pill-h', `${Math.round(active.offsetHeight)}px`)
  if (pillRail.getAttribute('data-pill-ready') !== 'true') {
    pillRail.setAttribute('data-pill-ready', 'true')
    window.requestAnimationFrame(() => {
      pillRail.setAttribute('data-pill-animate', 'true')
    })
  }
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

function applyFilter(q: string, category: string, scrollPill = false): number {
  const normalizedQuery = q.trim().toLowerCase()
  let visible = 0
  for (const card of cards) {
    const matchesCat = !category || card.dataset.category === category
    const matchesQuery = !normalizedQuery || (card.dataset.search ?? '').includes(normalizedQuery)
    const show = matchesCat && matchesQuery
    card.hidden = !show
    if (show) visible++
  }

  for (const pill of pills) {
    const isActive = (pill.dataset.categoryPill ?? '') === category
    pill.classList.toggle('is-active', isActive)
    if (isActive) pill.setAttribute('aria-current', 'true')
    else pill.removeAttribute('aria-current')
  }

  syncPillIndicator(scrollPill)

  const hasFilters = Boolean(normalizedQuery || category)
  if (clearBtn) clearBtn.hidden = !hasFilters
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
  if (input) input.value = ''
  currentCategory = ''
  lastSearchSignature = ''
  writeStateToUrl('', '')
  applyFilter('', '', true)
  input?.focus()
}

if (input && cards.length > 0) {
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

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => syncPillIndicator(false)).catch(() => {})
  }
  if (pillRail && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => syncPillIndicator(false))
    ro.observe(pillRail)
  } else {
    window.addEventListener('resize', () => syncPillIndicator(false))
  }

  input.addEventListener('input', () => {
    const q = input.value
    writeStateToUrl(q, currentCategory, true)
    applyFilter(q, currentCategory, false)
  })

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (input.value || currentCategory)) {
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
        syncPillIndicator(true)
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
