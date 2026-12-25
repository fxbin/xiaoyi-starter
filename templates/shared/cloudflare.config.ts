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
  ...(site.template === 'saas' ? { main: './src/worker.ts' } : {}),
  assets: {
    directory: site.environment === 'production' && !site.noindex ? './dist-live' : './dist',
    htmlHandling: 'auto-trailing-slash',
    notFoundHandling: '404-page',
    ...(site.template === 'saas' ? { binding: 'ASSETS' } : {}),
  },
  // For SaaS production persistence, attach Cloudflare bindings via `cf` when authorized:
  // d1_databases: [{ binding: 'DB', database_name: '<your-db>', database_id: '<your-id>' }]
  // r2_buckets: [{ binding: 'FILES', bucket_name: '<your-bucket>' }]
  // queues: { producers: [{ binding: 'JOBS', queue: '<your-queue>' }] }
  workersDev: site.environment !== 'production',
  observability: { enabled: false },
}

export default cloudflareAssetsConfig
