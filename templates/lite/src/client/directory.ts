/**
 * Lightweight client enhancement for the Lite directory homepage (zero framework runtime).
 * Preserves full static HTML fallback when JavaScript is disabled.
 * Distinguishes directory_view and source_click local events.
 */
import { trackLocalEvent } from '../lib/analytics.ts'

const form = document.querySelector<HTMLFormElement>('[data-filter-form]')
const input = document.querySelector<HTMLInputElement>('[data-search-input]')
const clearBtn = document.querySelector<HTMLButtonElement>('[data-clear-filters]')
const emptyClearBtn = document.querySelector<HTMLButtonElement>('[data-empty-clear]')
const resultCount = document.querySelector<HTMLElement>('[data-result-count]')
const emptyState = document.querySelector<HTMLElement>('[data-empty-state]')
const cards = [...document.querySelectorAll<HTMLElement>('[data-skill-card]')]
const pills = [...document.querySelectorAll<HTMLAnchorElement>('[data-category-pill]')]

const total = cards.length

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
  const nextUrl = query ? `/?${query}` : '/'
  if (nextUrl === `${window.location.pathname}${window.location.search}`) return
  if (replace) window.history.replaceState({ q, category }, '', nextUrl)
  else window.history.pushState({ q, category }, '', nextUrl)
}

let currentCategory = ''

function applyFilter(q: string, category: string): number {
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

  const hasFilters = Boolean(normalizedQuery || category)
  if (clearBtn) clearBtn.hidden = !hasFilters
  if (emptyState) emptyState.hidden = visible > 0
  if (resultCount) {
    resultCount.textContent = hasFilters
      ? `Showing ${visible} of ${total} entries${category ? ` in ${category}` : ''}`
      : `Showing ${total} of ${total} entries`
  }
  return visible
}

function resetFilters(): void {
  if (input) input.value = ''
  currentCategory = ''
  writeStateToUrl('', '')
  applyFilter('', '')
  input?.focus()
}

if (input && cards.length > 0) {
  const initial = readStateFromUrl()
  currentCategory = initial.category
  input.value = initial.q
  const visible = applyFilter(initial.q, initial.category)
  trackLocalEvent('directory_view', {
    page: 'home',
    category: initial.category || 'all',
    resultCount: visible,
  })

  input.addEventListener('input', () => {
    const q = input.value
    writeStateToUrl(q, currentCategory, true)
    applyFilter(q, currentCategory)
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
    const count = applyFilter(q, currentCategory)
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
      currentCategory = pill.dataset.categoryPill ?? ''
      const q = input.value
      writeStateToUrl(q, currentCategory)
      const count = applyFilter(q, currentCategory)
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
    applyFilter(next.q, next.category)
  })

  // Keyboard shortcut `/` focuses search cleanly
  window.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
    event.preventDefault()
    input.focus()
  })

  // Track external source clicks separately from directory views
  document.addEventListener('click', (event) => {
    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-source-link]')
    if (!anchor) return
    trackLocalEvent('source_click', {
      page: 'home',
      itemId: anchor.dataset.itemId ?? '',
      repository: anchor.dataset.repository ?? '',
      linkType: anchor.dataset.sourceLink ?? 'card',
      tested: anchor.dataset.tested === 'true',
    })
  })
}
