/**
 * Cloudflare Workers Static Assets configuration template.
 * Follows A7s Builder v1.8.0 `cf` CLI style (no hardcoded account IDs or secrets).
 * Deploy only when explicitly authorized for a real production domain.
 */
import starter from './starter.json' with { type: 'json' }
import site from './site.config.json' with { type: 'json' }

export const cloudflareAssetsConfig = {
  name: starter.name,
  compatibilityDate: '2026-12-01',
  assets: {
    directory: site.environment === 'production' && !site.noindex ? './dist-live' : './dist',
    htmlHandling: 'auto-trailing-slash',
    notFoundHandling: '404-page',
  },
  workersDev: site.environment !== 'production',
  observability: { enabled: false },
}

export default cloudflareAssetsConfig
