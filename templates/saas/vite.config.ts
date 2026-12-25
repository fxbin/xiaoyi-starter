import { createHmac, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { assetHeaders } from './scripts/asset-headers.ts'
import { MemorySaasRepository } from './src/lib/saas/store.ts'
import type { SiteConfig } from './src/lib/site-config.ts'
import { buildAllSaasPages } from './src/render/static-pages.ts'
import { handleSaasApiRequest } from './src/server/saas-router.ts'

const devRepo = new MemorySaasRepository()
const { publicKey: devPubKey, privateKey: devPrivKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})
const devDodoRaw = Buffer.from(`vite-dodo-sim-${randomUUID()}`).toString('base64')

export default defineConfig({
  publicDir: 'public',
  plugins: [
    tailwindcss(),
    react(),
    assetHeaders,
    {
      name: 'xiaoyi-saas-dev-server',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const urlPath = (req.url ?? '/').split('?')[0]
          if (urlPath.startsWith('/api/')) {
            const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8')) as SiteConfig
            const host = req.headers.host ?? '127.0.0.1:5173'
            const origin = `http://${host}`
            const fullUrl = `${origin}${req.url ?? '/'}`
            const chunks: Buffer[] = []
            req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
            req.on('end', () => {
              const headers = new Headers()
              for (const [k, v] of Object.entries(req.headers)) {
                if (Array.isArray(v)) {
                  for (const entry of v) headers.append(k, entry)
                } else if (v !== undefined) {
                  headers.set(k, v)
                }
              }
              const method = (req.method ?? 'GET').toUpperCase()
              const body = method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks)
              void handleSaasApiRequest(new Request(fullUrl, { method, headers, body }), {
                site,
                repo: devRepo,
                storageMode: 'memory',
                allowedOrigins: new Set([origin, site.site.url]),
                defaultOrigin: origin,
                providerEnv: 'test',
                simulation: {
                  storeId: 'STO_vite_sim',
                  waffoPublicKey: devPubKey,
                  dodoWebhookSecret: ['whsec', devDodoRaw].join('_'),
                  signWaffoEvent: (rawBody) => {
                    const ts = Date.now()
                    const signer = createSign('RSA-SHA256')
                    signer.update(`${ts}.${rawBody}`)
                    signer.end()
                    return `t=${ts},v1=${signer.sign(devPrivKey, 'base64')}`
                  },
                  signDodoEvent: ({ webhookId, timestampSec, rawBody }) => {
                    const sig = createHmac('sha256', Buffer.from(devDodoRaw, 'base64'))
                      .update(`${webhookId}.${timestampSec}.${rawBody}`, 'utf8')
                      .digest('base64')
                    return `v1,${sig}`
                  },
                },
              }).then(async (webRes) => {
                res.statusCode = webRes.status
                webRes.headers.forEach((value, key) => res.setHeader(key, value))
                res.end(Buffer.from(await webRes.arrayBuffer()))
              })
            })
            return
          }

          if (
            urlPath.startsWith('/src/') ||
            urlPath.startsWith('/@') ||
            urlPath.startsWith('/node_modules/') ||
            /\.(svg|png|jpg|webp|woff2|css|js|ts|tsx|json)$/.test(urlPath)
          ) {
            next()
            return
          }

          const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8')) as SiteConfig
          const built = buildAllSaasPages(site, 'preview', {
            cssHref: '/src/styles/saas.css',
            appScript: '/src/main.tsx',
          })

          if (urlPath === '/robots.txt' || urlPath === '/sitemap.xml' || urlPath === '/llms.txt') {
            const name = urlPath.slice(1)
            res.setHeader(
              'Content-Type',
              name.endsWith('.xml') ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8',
            )
            res.end(built.resources[name])
            return
          }

          const normalized = urlPath === '/' ? '/' : urlPath.endsWith('/') ? urlPath : `${urlPath}/`
          const page = built.pages.find((p) => p.route === normalized)
          if (!page) {
            const notFound = built.pages.find((p) => p.route === '/404.html')
            res.statusCode = 404
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.setHeader('X-Robots-Tag', 'noindex, nofollow')
            res.end(notFound?.html ?? 'Not Found')
            return
          }

          if (page.route === '/login/' || page.route === '/app/') {
            void server.transformIndexHtml(req.url ?? '/', page.html).then((transformed) => {
              res.statusCode = 200
              res.setHeader('Content-Type', 'text/html; charset=utf-8')
              res.setHeader('X-Robots-Tag', 'noindex, nofollow')
              res.end(transformed)
            })
            return
          }

          res.statusCode = 200
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('X-Robots-Tag', 'noindex, nofollow')
          res.end(page.html)
        })
      },
    },
  ],
  build: {
    manifest: true,
    emptyOutDir: true,
    outDir: 'dist',
    rollupOptions: {
      input: {
        app: resolve('src/main.tsx'),
      },
    },
  },
})
