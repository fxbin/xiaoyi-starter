/**
 * [INPUT]: 站点配置、目录数据和 Lite 渲染器。
 * [OUTPUT]: 本机页面路由、资源清单及静态资源缓存规则。
 * [POS]: 开发预览和构建共用渲染器。正式页面由 scripts/build-site.mjs 写入。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { assetHeaders } from './scripts/asset-headers.ts'
import { buildAllLitePages } from './src/render/pages.ts'
import type { DirectoryDataset } from './src/render/types.ts'
import type { SiteConfig } from './src/lib/site-config.ts'

export default defineConfig({
  publicDir: 'public',
  plugins: [
    tailwindcss(),
    assetHeaders,
    {
      name: 'xiaoyi-lite-dev-server',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const urlPath = (req.url ?? '/').split('?')[0]
          if (
            urlPath.startsWith('/src/') ||
            urlPath.startsWith('/@') ||
            urlPath.startsWith('/node_modules/') ||
            /\.(svg|png|jpg|webp|woff2|css|js|ts|json)$/.test(urlPath)
          ) {
            next()
            return
          }
          const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8')) as SiteConfig
          const dataset = JSON.parse(readFileSync(resolve('src/data/items.json'), 'utf8')) as DirectoryDataset
          const built = buildAllLitePages(site, dataset, 'preview', {
            cssHref: '/src/styles/lite.css',
            directoryScript: '/src/client/directory.ts',
            detailScript: '/src/client/detail.ts',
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
        styles: resolve('src/styles/lite.css'),
        directory: resolve('src/client/directory.ts'),
        detail: resolve('src/client/detail.ts'),
      },
    },
  },
})
