/**
 * Minimal client script for Lite directory detail pages:
 * - Tracks directory_view (detail) and source_click distinctly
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

document.addEventListener('click', (event) => {
  const sourceLink = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-source-link]')
  if (sourceLink) {
    trackLocalEvent('source_click', {
      page: 'detail',
      itemId: sourceLink.dataset.itemId ?? '',
      repository: sourceLink.dataset.repository ?? '',
      linkType: sourceLink.dataset.sourceLink ?? 'detail',
      tested: sourceLink.dataset.tested === 'true',
    })
    return
  }

  const backLink = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('[data-back-to-directory]')
  if (!backLink || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  try {
    if (document.referrer) {
      const ref = new URL(document.referrer)
      if (ref.origin === window.location.origin && (ref.pathname === '/' || ref.pathname.startsWith('/?'))) {
        event.preventDefault()
        window.history.back()
      }
    }
  } catch {
    // Fall back to default href="/"
  }
})
