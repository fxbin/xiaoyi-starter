/**
 * Cloudflare Workers full-stack entry for the SaaS template.
 * Dispatches /api/* to handleSaasApiRequest (backed by D1 when env.DB is bound)
 * and serves static HTML/CSS/JS bundles through env.ASSETS.
 */
import siteJson from '../site.config.json' with { type: 'json' }
import { D1SaasRepository, MemorySaasRepository, type D1LikeDatabase } from './lib/saas/store.ts'
import type { SiteConfig } from './lib/site-config.ts'
import { handleSaasApiRequest } from './server/saas-router.ts'

export interface SaasWorkerEnv {
  ASSETS: { fetch(request: Request): Promise<Response> }
  DB?: D1LikeDatabase
  WAFFO_ENV?: 'test' | 'prod'
  WAFFO_STORE_ID?: string
  WAFFO_WEBHOOK_PUBLIC_KEY?: string
  DODO_ENV?: 'test' | 'live'
  DODO_STORE_ID?: string
  DODO_WEBHOOK_SECRET?: string
}

const fallbackRepo = new MemorySaasRepository()

export default {
  async fetch(request: Request, env: SaasWorkerEnv): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      const site = siteJson as SiteConfig
      const repo = env.DB ? new D1SaasRepository(env.DB) : fallbackRepo
      const providerEnv =
        env.WAFFO_ENV === 'prod' || env.DODO_ENV === 'live'
          ? 'prod'
          : env.WAFFO_ENV === 'test' || env.DODO_ENV === 'test'
            ? 'test'
            : site.environment === 'production'
              ? 'prod'
              : 'test'

      return handleSaasApiRequest(request, {
        site,
        repo,
        storageMode: env.DB ? 'd1' : 'memory',
        allowedOrigins: new Set([url.origin, site.site.url]),
        defaultOrigin: url.origin,
        providerEnv,
        waffoStoreId: env.WAFFO_STORE_ID,
        waffoPublicKey: env.WAFFO_WEBHOOK_PUBLIC_KEY,
        dodoStoreId: env.DODO_STORE_ID,
        dodoWebhookSecret: env.DODO_WEBHOOK_SECRET,
        simulation: null,
      })
    }

    return env.ASSETS.fetch(request)
  },
}
