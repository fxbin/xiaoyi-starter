#!/usr/bin/env node
/**
 * [INPUT]: 静态目录、本地作品库或模拟付款选项。
 * [OUTPUT]: 端口 0 自动分配，提供静态 HTTP 预览、错误路径响应 和可选本地模拟接口。
 * [POS]: 模拟接口仅绑定回环地址，默认不加载支付代码。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { findAvailablePort, isPortFree } from './dev-ports.mjs'

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ico': 'image/x-icon',
}

function getArg(name, fallback) {
  const idx = process.argv.indexOf(name)
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  const eq = process.argv.find((arg) => arg.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  return fallback
}

const dirArg = getArg('--dir', 'dist')
const requestedPort = Number(getArg('--port', '4173'))
const hostArg = getArg('--host', '127.0.0.1')
const strictPort = process.argv.includes('--strict-port')
const mode = getArg('--mode', dirArg.includes('live') ? 'live' : 'preview')
const rootDir = resolve(process.cwd(), dirArg)

if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) {
  console.error(`[preview] Build directory not found: ${rootDir}. Run pnpm build first.`)
  process.exit(1)
}

function resolveCandidate(pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname.split('?')[0])
  } catch {
    return null
  }
  if (decoded.includes('\0')) return null
  const cleaned = normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '')
  const relative = cleaned.replace(/^[/\\]+/, '')
  const direct = resolve(rootDir, relative)
  if (!direct.startsWith(rootDir)) return null

  if (!relative || decoded.endsWith('/')) {
    const idx = join(direct, 'index.html')
    if (existsSync(idx) && statSync(idx).isFile()) return idx
  }
  if (existsSync(direct) && statSync(direct).isFile()) return direct

  const asDirIndex = join(direct, 'index.html')
  if (existsSync(asDirIndex) && statSync(asDirIndex).isFile()) return asDirIndex

  const asHtml = `${direct}.html`
  if (existsSync(asHtml) && statSync(asHtml).isFile()) return asHtml

  return null
}

function sendHeaders(res, ext, isPreview) {
  const headers = {
    'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  }
  if (isPreview) {
    headers['X-Robots-Tag'] = 'noindex, nofollow'
  }
  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value)
  }
}

async function start() {
  let port = requestedPort
  if (!(await isPortFree(port, hostArg))) {
    if (strictPort) {
      console.error(`[preview] Port ${port} is already in use on ${hostArg} (--strict-port set).`)
      process.exit(1)
    }
    port = await findAvailablePort({ startPort: requestedPort + 1, host: hostArg })
    console.warn(`[preview] Port ${requestedPort} is busy; using free port ${port}.`)
  }

  let handleApi = null
  const app=process.argv.includes('--app')
  if(app){
    if(hostArg!=='127.0.0.1'||process.argv.includes('--local-payments')) throw Error('App preview must be local')
    const {localHandler}=await import('../server/local.mjs')
    handleApi=localHandler(process.argv.includes('--ephemeral'))
  }
  if (process.argv.includes('--local-payments')) {
    if (hostArg !== '127.0.0.1' || mode !== 'preview' || dirArg !== 'dist') {
      throw new Error('Local payments require a loopback preview.')
    }
    const local = await import('./local-pass.mjs')
    handleApi = local.createLocalHandler(port)
  }
  const server = createServer((req, res) => {
    if (!app && req.url === '/api/pass/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ available: Boolean(handleApi), channel: handleApi ? 'simulation' : 'static' }))
      return
    }
    if (handleApi && req.url?.startsWith('/api/')) {
      handleApi(req, res).catch(() => {
        res.writeHead(500)
        res.end('Preview error')
      })
      return
    }
    const method = req.method ?? 'GET'
    if (method !== 'GET' && method !== 'HEAD') {
      res.statusCode = 405
      res.end('Method Not Allowed')
      return
    }
    const urlPath = req.url ?? '/'
    if(app && /^\/open(?:\/|\?|$)/.test(urlPath)){
      res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive')
    }
    const resolved = resolveCandidate(urlPath)
    const isPreview = mode !== 'live'

    if (!resolved) {
      const notFoundPath = join(rootDir, '404.html')
      res.statusCode = 404
      sendHeaders(res, '.html', isPreview)
      if (method === 'HEAD') {
        res.end()
        return
      }
      res.end(existsSync(notFoundPath) ? readFileSync(notFoundPath) : 'Not Found')
      return
    }

    const ext = extname(resolved).toLowerCase()
    res.statusCode = 200
    sendHeaders(res, ext, isPreview)
    if (method === 'HEAD') {
      res.end()
      return
    }
    res.end(readFileSync(resolved))
  })

  server.listen(port, hostArg, () => {
    console.log(`[preview] Serving ${rootDir} (${mode}) at http://${hostArg}:${server.address().port}/`)
  })

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      server.close(() => process.exit(0))
    })
  }
}

start().catch((error) => {
  console.error(`[preview] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
