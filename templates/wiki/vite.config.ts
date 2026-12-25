import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { assetHeaders } from './scripts/asset-headers.ts'
import type { SiteConfig } from './src/lib/site-config.ts'
import { loadWikiContent } from './src/lib/wiki-loader.ts'
import { buildAllWikiPages } from './src/render/pages.ts'

export default defineConfig({
  publicDir: 'public',
  plugins: [
    tailwindcss(),
    assetHeaders,
    {
      name: 'xiaoyi-wiki-dev-server',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const urlPath = (req.url ?? '/').split('?')[0]
          if (
            urlPath.startsWith('/src/') ||
            urlPath.startsWith('/@') ||
            urlPath.startsWith('/node_modules/') ||
            /\.(svg|png|jpg|webp|woff2|css|js|ts|mjs)$/.test(urlPath)
          ) {
            next()
            return
          }
          const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8')) as SiteConfig
          const wikiData = loadWikiContent(resolve('content'), site.site.defaultLocale, site.site.supportedLocales)
          const built = buildAllWikiPages(site, wikiData, 'preview', {
            cssHref: '/src/styles/wiki.css',
            searchScript: '/src/client/wiki-search.ts',
          })

          const resourceKey = urlPath.replace(/^\/+/, '')
          if (resourceKey in built.resources) {
            const contentType = resourceKey.endsWith('.json')
              ? 'application/json; charset=utf-8'
              : resourceKey.endsWith('.xml')
                ? 'application/xml; charset=utf-8'
                : 'text/plain; charset=utf-8'
            res.setHeader('Content-Type', contentType)
            res.end(built.resources[resourceKey])
            return
          }

          if (urlPath.endsWith('.json')) {
            next()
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
        styles: resolve('src/styles/wiki.css'),
        search: resolve('src/client/wiki-search.ts'),
      },
    },
  },
})
