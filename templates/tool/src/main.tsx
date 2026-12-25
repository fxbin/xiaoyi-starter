import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import siteJson from '../site.config.json' with { type: 'json' }
import { TextCleanerApp } from './components/TextCleanerApp.tsx'
import { normalizeLocaleCode, resolveLocalizedSite } from './lib/i18n.ts'
import type { SiteConfig } from './lib/site-config.ts'
import './styles/tool.css'

const baseSite = siteJson as SiteConfig
const activeLocale = normalizeLocaleCode(
  document.documentElement.dataset.locale || document.documentElement.lang,
  baseSite.site.supportedLocales,
  baseSite.site.defaultLocale,
)
const localizedSite = resolveLocalizedSite(baseSite, activeLocale)
const rootEl = document.getElementById('root')

if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <TextCleanerApp site={localizedSite} locale={activeLocale} />
    </StrictMode>,
  )
}
