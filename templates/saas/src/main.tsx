import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import siteJson from '../site.config.json' with { type: 'json' }
import { SaasWorkspaceApp } from './components/SaasWorkspaceApp.tsx'
import type { SiteConfig } from './lib/site-config.ts'
import './styles/saas.css'

const site = siteJson as SiteConfig
const rootEl = document.getElementById('root')
const rawView = rootEl?.dataset.saasView
const view: 'login' | 'app' = rawView === 'login' ? 'login' : 'app'

if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <SaasWorkspaceApp site={site} view={view} />
    </StrictMode>,
  )
}
