/**
 * [INPUT]: 模板详情、八语控件、演示表单和创建命令。
 * [OUTPUT]: 复制命令、局部试用与返回操作。
 * [POS]: 只在当前页面计算，输入不进日志和统计。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { controls } from '../lib/controls.ts'
import { trackLocalEvent } from '../lib/analytics.ts'

const container = document.querySelector<HTMLElement>('[data-detail-page]')
if (container) {
  trackLocalEvent('directory_view', {
    page: 'detail',
    itemId: container.dataset.itemId ?? '',
    category: container.dataset.category ?? '',
    repository: container.dataset.repository ?? '',
    tested: container.dataset.tested === 'true',
  })
}

const copyIdBtn = document.querySelector<HTMLButtonElement>('[data-copy-id]')
const copyIdStatus = document.querySelector<HTMLElement>('[data-copy-id-status]')
let copyResetTimer: number | null = null

if (copyIdBtn) {
  copyIdBtn.addEventListener('click', async () => {
    const value = copyIdBtn.dataset.copyId ?? ''
    if (!value) return
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(value)
      copyIdBtn.setAttribute('data-copied', 'true')
      if (copyIdStatus) {
        copyIdStatus.textContent = copyIdBtn.dataset.copiedMsg ?? 'Unique ID copied to clipboard.'
        copyIdStatus.removeAttribute('data-tone')
      }
      if (copyResetTimer !== null) window.clearTimeout(copyResetTimer)
      copyResetTimer = window.setTimeout(() => {
        copyIdBtn.setAttribute('data-copied', 'false')
        if (copyIdStatus) copyIdStatus.textContent = ''
      }, 1600)
    } catch {
      copyIdBtn.setAttribute('data-copied', 'false')
      if (copyIdStatus) {
        copyIdStatus.textContent =
          copyIdBtn.dataset.copyFailedMsg ?? 'Copy failed — select and copy the ID manually.'
        copyIdStatus.setAttribute('data-tone', 'error')
      }
    }
  })
}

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

document.addEventListener('click', (event) => {
  const downloadLink = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-download-link]')
  if (downloadLink) {
    const fileName = downloadLink.dataset.fileName ?? ''
    const artifactId = downloadLink.dataset.artifactId ?? fileName
    if (shouldDedupeClick(`download:${artifactId}:${downloadLink.href}`)) return
    trackLocalEvent('download_initiated', {
      page: 'detail',
      artifactId,
      fileName,
    })
    return
  }

  const sourceLink = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-source-link]')
  if (sourceLink) {
    const itemId = sourceLink.dataset.itemId ?? ''
    const linkType = sourceLink.dataset.sourceLink ?? 'detail'
    if (shouldDedupeClick(`source:${linkType}:${itemId}:${sourceLink.href}`)) return
    trackLocalEvent('source_click', {
      page: 'detail',
      itemId,
      repository: sourceLink.dataset.repository ?? '',
      linkType,
      tested: sourceLink.dataset.tested === 'true',
    })
    return
  }

  const backLink = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-back-to-directory]')
  if (!backLink || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  try {
    if (document.referrer) {
      const ref = new URL(document.referrer)
      const homePath = backLink.dataset.homePath ?? '/'
      if (
        ref.origin === window.location.origin &&
        (ref.pathname === homePath || ref.pathname.startsWith(`${homePath}?`))
      ) {
        event.preventDefault()
        window.history.back()
      }
    }
  } catch {
    // Fall back to default href
  }
})

// ---- 仅在当前示例内更新输出 ----
const demo = document.querySelector<HTMLElement>('[data-demo]')
if (demo) {
  const lang = document.documentElement.lang
  const ui=controls(lang)
  const value = (name:string) => demo.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value ?? ''
  const output = demo.querySelector('output')!
  const save = demo.querySelector<HTMLButtonElement>('[data-export]')
  function update() {
    if (!demo) return
    if (demo.querySelector('input:invalid')) {
      output.textContent=ui.range
      for(const el of demo.querySelectorAll('[data-unit]'))el.textContent='—'
      return
    }
    switch(demo.dataset.demo) {
      case 'directory':
      case 'wiki': {
        const q=value('term').trim().toLowerCase()
        const rows=demo.querySelectorAll<HTMLElement>('[data-group],details')
        let count=0
        for (const row of rows) {
          row.hidden=Boolean(value('group') && row.dataset.group!==value('group')) || !(row.textContent??'').toLowerCase().includes(q)
          if(!row.hidden) count++
        }
        output.textContent=count?ui.matches.replace('{count}',String(count)):ui.noMatch
        break
      }
      case 'tool-i18n': {
        const lines=value('list').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
        output.textContent=[...new Set(lines)].join('\n')
        if(save) save.disabled=!output.textContent
        break
      }
      case 'saas-app':
        output.textContent=new Intl.NumberFormat(lang,{style:'currency',currency:'USD'}).format(Number(value('hours'))*Number(value('rate')))
        break
      case 'wiki-game': {
        for(const el of demo.querySelectorAll<HTMLElement>('[data-unit]')) el.textContent=String(Number(value('qty'))*Number(el.dataset.unit))
        const n=demo.querySelectorAll('input:checked').length
        output.textContent=ui.ready.replace('{n}',String(n))
        break
      }
      case 'wiki-farm': {
        const days=[]
        for(let d=Number(value('day'))+5;d<=28;d+=3)days.push(d)
        output.textContent=days.length?ui.harvest+' · '+days.join(', '):ui.late
        break
      }
    }
  }
  demo.addEventListener('input',update)
  save?.addEventListener('click',()=>{
    const a=document.createElement('a')
    a.download='clean-list.txt'
    a.href=URL.createObjectURL(new Blob([output.textContent ?? ''],{type:'text/plain;charset=utf-8'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1500)
  })
  update()
}
