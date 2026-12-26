/**
 * [INPUT]: 加载行业交互。读取搜索索引或本地预览内嵌数据。
 * [OUTPUT]: 按标题排序，支持键盘导航、阅读偏好与反馈。
 * [POS]: 静态 Wiki 渐进增强，搜索失败后允许重试。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import './profile.ts'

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

function titleRank(title: string, query: string): number {
  const normalized = title.toLowerCase()
  if (normalized === query) return 0
  if (normalized.startsWith(query)) return 1
  return normalized.includes(query) ? 2 : 3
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

  const lang = document.documentElement.lang.split('-')[0]
  const retryText = lang === 'zh' ? '索引加载失败，重试' : lang === 'ja' ? '検索を再試行' : 'Search unavailable. Retry'
  let entriesPromise: Promise<SearchEntry[] | null> | null = null
  const loadEntries = (): Promise<SearchEntry[] | null> => {
    if (!entriesPromise && location.protocol==='file:' && widget?.dataset.offlineIndex) {
      entriesPromise=Promise.resolve(JSON.parse(widget.dataset.offlineIndex) as SearchEntry[])
    }
    if (!entriesPromise) {
      entriesPromise = fetch(indexUrl, { credentials: 'same-origin', signal: AbortSignal.timeout(8000) })
        .then(async (res) => {
          if (!res.ok) throw new Error('Search index unavailable')
          return (await res.json()) as SearchEntry[]
        })
        .catch(() => {
          window.dispatchEvent(new CustomEvent('xiaoyi:outcome',{detail:'search_failed'}))
          entriesPromise = null
          return null
        })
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
    resultsEl.hidden = false
    resultsEl.textContent = lang==='zh'?'搜索中…':lang==='ja'?'検索中…':'Searching…'
    const entries = await loadEntries()
    if (input.value.trim().toLowerCase() !== query) return
    if (!entries) {
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.className = 'btn btn-secondary'
      retry.textContent = retryText
      retry.onclick = () => { input.focus(); void renderMatches() }
      resultsEl.hidden = false
      resultsEl.replaceChildren(retry)
      return
    }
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

    matched.sort((a, b) => titleRank(a.title, query) - titleRank(b.title, query))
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
      const reset = document.createElement('button')
      reset.type = 'button'
      reset.className = 'btn btn-secondary'
      reset.textContent = clearBtn?.textContent ?? 'Clear'
      reset.onclick = () => { input.value = ''; input.focus(); void renderMatches() }
      resultsEl.replaceChildren(countNode, empty, reset)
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
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    const active = document.activeElement
    const links = [...resultsEl.querySelectorAll<HTMLAnchorElement>('a')]
    if (widget.contains(active) && event.key === 'Escape') {
      event.preventDefault()
      input.value=''
      input.focus()
      void renderMatches()
      return
    }
    if (links.length && active===input && event.key==='Enter') {
      event.preventDefault()
      links[0].click()
      return
    }
    if (links.length && (active===input || resultsEl.contains(active)) && ['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault()
      const idx = active instanceof HTMLAnchorElement ? links.indexOf(active) : -1
      const next = event.key==='ArrowDown' ? (idx+1)%links.length : idx<0 ? links.length-1 : idx-1
      if (next<0) input.focus()
      else links[next].focus()
      return
    }
    if (
      event.key === '/' &&
      document.activeElement !== input &&
      !(document.activeElement instanceof HTMLInputElement) &&
      !(document.activeElement instanceof HTMLTextAreaElement)
    ) {
      event.preventDefault()
      input.focus()

    }
  })
}

function initActiveToc(): void {
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'))
  if (tocLinks.length === 0 || !('IntersectionObserver' in window)) return
  const linkById = new Map<string, HTMLAnchorElement[]>()
  const targets: Element[] = []
  for (const link of tocLinks) {
    const id = link.dataset.tocLink
    if (!id) continue
    const el = document.getElementById(id)
    if (el) {
      if (!linkById.has(id)) targets.push(el)
      linkById.set(id, [...(linkById.get(id) ?? []),link])
    }
  }
  if (targets.length === 0) return

  const setActive = (id: string) => {
    for (const [key, nodes] of linkById.entries()) for (const node of nodes) {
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

function initReading() {
  const prose = document.querySelector<HTMLElement>('.wiki-prose')
  const bar = document.querySelector('[data-reading]')
  const helpful = document.querySelector<HTMLElement>('[data-helpful]')
  if (!prose || !bar || !helpful) return
  const lang = document.documentElement.lang.split('-')[0]
  const tr = (en:string,zh:string,ja:string) => lang==='zh' ? zh : lang==='ja'? ja : en
  const label=tr('Reading settings','阅读设置','表示設定')
  const settings=document.createElement('details')
  const summary=document.createElement('summary')
  summary.textContent='Aa  ·  '+label
  settings.append(summary)
  bar.append(settings)
  const progress = document.createElement('progress')
  progress.className = 'reading-progress'
  progress.setAttribute('aria-label',tr('Reading progress','阅读进度','読書の進捗'))
  progress.max = 1
  const update = () => {
    const rect = prose.getBoundingClientRect()
    progress.value = Math.max(0,Math.min(1,(innerHeight-rect.top)/rect.height))
  }
  bar.append(progress)
  update()
  window.addEventListener('scroll',update,{passive:true})
  window.addEventListener('resize',update)
  const root = document.documentElement
  for (const [option,title] of [['large',tr('Larger text','大字','文字拡大')],['narrow',tr('Narrow column','窄栏','幅を狭く')],['dark',tr('Dark mode','深色','ダーク')]]) {
    const btn = document.createElement('button')
    btn.type='button'
    btn.textContent=title
    const key='reader.'+option
    const theme = root.dataset.theme ?? 'light'
    const toggle = (on:boolean) => {
      btn.setAttribute('aria-pressed',String(on))
      if (option==='dark') root.dataset.theme = on ? 'dark' : theme==='dark' ? 'light' : theme
      else prose.classList.toggle(option,on)
      update()
    }
    let initial = option==='dark' && theme==='dark'
    try { initial = (localStorage.getItem(key) ?? String(initial))==='true' } catch { /* 仅本页 */ }
    toggle(initial)
    btn.onclick=()=>{
      const on=btn.getAttribute('aria-pressed')!=='true'
      toggle(on)
      try { localStorage.setItem(key,String(on)) } catch { /* 仅本页 */ }
    }
    settings.append(btn)
  }
  const showFeedback = () => {
    const consent = (window as Window & { xiaoyiMetricsConsent?: boolean }).xiaoyiMetricsConsent === true
    helpful.hidden = root.dataset.env === 'live' && (!consent || !document.querySelector('script[src="/outcomes.js"]'))
  }
  showFeedback()
  window.addEventListener('xiaoyi:metrics-consent',showFeedback)
  helpful.textContent=tr('Was this useful?', '有帮助吗？','役に立ちましたか？')
  for (const [vote,label] of [['yes',tr('Yes','有','はい')],['no',tr('No','没有','いいえ')]]) {
    const btn=document.createElement('button')
    btn.type='button'
    btn.textContent=label
    btn.onclick=()=>{
      window.dispatchEvent(new CustomEvent('xiaoyi:outcome',{detail:'article_'+vote}))
      helpful.textContent=root.dataset.env === 'preview' ? tr('Preview · not sent','预览 · 未发送','プレビュー · 未送信') : tr('Thank you!', '谢谢反馈！','ありがとうございます。')
    }
    helpful.append(btn)
  }
}
initReading()
