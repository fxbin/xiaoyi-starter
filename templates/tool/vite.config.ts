/**
 * [INPUT]: 站点配置、预渲染页面与 React 入口。
 * [OUTPUT]: 多入口开发预览与 Vite 资源清单。
 * [POS]: 工具和创作站共用。App 本地接口走独立预览服务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { assetHeaders } from './scripts/asset-headers.ts'
import type { SiteConfig } from './src/lib/site-config.ts'
import { buildAllToolPages } from './src/render/static-pages.ts'

export default defineConfig({
  publicDir: 'public',
  plugins: [
    tailwindcss(),
    react(),
    assetHeaders,
    {
      name: 'xiaoyi-tool-dev-server',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const urlPath = (req.url ?? '/').split('?')[0]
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
          const built = buildAllToolPages(site, 'preview', {
            cssHref: '/src/styles/tool.css',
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

          if (page.html.includes('/src/main.tsx')) {
            server.transformIndexHtml(req.url ?? '/', page.html).then((transformed) => {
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
