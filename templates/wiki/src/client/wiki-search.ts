/**
 * Lightweight progressive enhancer for the Wiki template:
 * - Lazy-loads static per-locale search-index.json and filters offline.
 * - Supports "/" focus shortcut and Escape clear.
 * - Highlights active section in sticky "On this page" TOC via IntersectionObserver.
 */
interface SearchEntry {
  slug: string
  title: string
  section: string
  href: string
  summary: string
  tags: string[]
  headings: string[]
  excerpt: string
}

function escapeText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function initSearch(): void {
  const widget = document.querySelector<HTMLElement>('[data-wiki-search]')
  if (!widget) return
  const input = widget.querySelector<HTMLInputElement>('#wiki-search-input')
  const clearBtn = widget.querySelector<HTMLButtonElement>('[data-search-clear]')
  const resultsEl = widget.querySelector<HTMLElement>('[data-search-results]')
  const hintEl = widget.querySelector<HTMLElement>('[data-search-hint]')
  const indexUrl = widget.dataset.searchIndex ?? '/search-index.json'
  const noResultsText = widget.dataset.noResults ?? 'No articles matched your query.'
  const countTemplate = widget.dataset.countTemplate ?? '{count} matching article(s)'
  if (!input || !resultsEl) return

  let entriesPromise: Promise<SearchEntry[]> | null = null
  const loadEntries = (): Promise<SearchEntry[]> => {
    if (!entriesPromise) {
      entriesPromise = fetch(indexUrl, { credentials: 'same-origin' })
        .then((res) => (res.ok ? (res.json() as Promise<SearchEntry[]>) : []))
        .catch(() => [])
    }
    return entriesPromise
  }

  const renderMatches = async () => {
    const query = input.value.trim().toLowerCase()
    if (clearBtn) clearBtn.hidden = query.length === 0
    if (!query) {
      resultsEl.hidden = true
      resultsEl.replaceChildren()
      if (hintEl) hintEl.hidden = false
      return
    }
    if (hintEl) hintEl.hidden = true
    const entries = await loadEntries()
    const terms = query.split(/\s+/).filter(Boolean)
    const matched = entries.filter((item) => {
      const haystack = [
        item.title,
        item.section,
        item.summary,
        item.tags.join(' '),
        item.headings.join(' '),
        item.excerpt,
      ]
        .join(' ')
        .toLowerCase()
      return terms.every((term) => haystack.includes(term))
    })

    resultsEl.hidden = false
    const countNode = document.createElement('div')
    countNode.className = 'search-count'
    countNode.textContent = countTemplate.replace('{count}', String(matched.length))

    const listNode = document.createElement('div')
    listNode.className = 'search-list'

    if (matched.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'search-empty'
      empty.textContent = noResultsText
      resultsEl.replaceChildren(countNode, empty)
      return
    }

    for (const item of matched) {
      const link = document.createElement('a')
      link.className = 'search-result-item'
      link.href = item.href
      const title = document.createElement('strong')
      title.textContent = item.title
      const meta = document.createElement('span')
      meta.className = 'search-result-section'
      meta.textContent = item.section
      const summary = document.createElement('p')
      summary.textContent = item.summary
      link.append(title, meta, summary)
      listNode.append(link)
    }

    // Keep escapeText referenced only if needed by future highlighting; DOM textContent is XSS-safe.
    void escapeText
    resultsEl.replaceChildren(countNode, listNode)
  }

  input.addEventListener('focus', () => {
    void loadEntries()
  })
  input.addEventListener('input', () => {
    void renderMatches()
  })
  clearBtn?.addEventListener('click', () => {
    input.value = ''
    input.focus()
    void renderMatches()
  })

  document.addEventListener('keydown', (event) => {
    if (
      event.key === '/' &&
      document.activeElement !== input &&
      !(document.activeElement instanceof HTMLInputElement) &&
      !(document.activeElement instanceof HTMLTextAreaElement)
    ) {
      event.preventDefault()
      input.focus()
    } else if (event.key === 'Escape' && document.activeElement === input) {
      input.value = ''
      input.blur()
      void renderMatches()
    }
  })
}

function initActiveToc(): void {
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'))
  if (tocLinks.length === 0 || !('IntersectionObserver' in window)) return
  const linkById = new Map<string, HTMLAnchorElement>()
  const targets: Element[] = []
  for (const link of tocLinks) {
    const id = link.dataset.tocLink
    if (!id) continue
    const el = document.getElementById(id)
    if (el) {
      linkById.set(id, link)
      targets.push(el)
    }
  }
  if (targets.length === 0) return

  const setActive = (id: string) => {
    for (const [key, node] of linkById.entries()) {
      if (key === id) node.setAttribute('aria-current', 'true')
      else node.removeAttribute('aria-current')
    }
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible[0]?.target.id) {
        setActive(visible[0].target.id)
      }
    },
    { rootMargin: '-12% 0px -70% 0px', threshold: 0.01 },
  )
  for (const el of targets) observer.observe(el)
}

initSearch()
initActiveToc()
