import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import siteJson from '../site.config.json' with { type: 'json' }
import { TextCleanerApp } from './components/TextCleanerApp.tsx'
import type { SiteConfig } from './lib/site-config.ts'
import './styles/tool.css'

const site = siteJson as SiteConfig
const rootEl = document.getElementById('root')

if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <TextCleanerApp site={site} />
    </StrictMode>,
  )
}
