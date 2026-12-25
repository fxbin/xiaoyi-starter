/**
 * Minimal client script for Lite directory detail pages:
 * - Tracks directory_view (detail) and source_click distinctly
 * - Copy Unique ID micro-interaction with honest failure fallback (never emits source_click)
 * - Uses history.back() when returning to same-origin directory so filter state is preserved
 */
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
