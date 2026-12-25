#!/usr/bin/env node
/**
 * Local full-stack development server for the SaaS template.
 * Serves built static files (dist/ or dist-live/) alongside live /api/* routes
 * using MemorySaasRepository and an ephemeral simulation keypair (non-production only).
 */
import { createHmac, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { findAvailablePort } from './dev-ports.mjs'
import { MemorySaasRepository } from '../src/lib/saas/store.ts'
import { handleSaasApiRequest } from '../src/server/saas-router.ts'

function getArg(name, fallback) {
  const idx = process.argv.indexOf(name)
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  const eq = process.argv.find((arg) => arg.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  return fallback
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
}

const mode = getArg('--mode', 'preview')
const outDir = resolve(process.cwd(), getArg('--dir', mode === 'live' ? 'dist-live' : 'dist'))
const requestedPort = Number(getArg('--port', '4190'))
const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))

if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
  console.error(`[dev:server] Build output directory not found: ${outDir}. Run pnpm build first.`)
  process.exit(1)
}

const repo = new MemorySaasRepository()
const isProdLive = mode === 'live' && site.environment === 'production'

let simulation = null
if (!isProdLive) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
  const dodoRawSecret = Buffer.from(`local-dodo-sim-${randomUUID()}`).toString('base64')
  simulation = {
    storeId: 'STO_local_sim',
    waffoPublicKey: publicKey,
    dodoWebhookSecret: ['whsec', dodoRawSecret].join('_'),
    signWaffoEvent: (rawBody) => {
      const ts = Date.now()
      const signer = createSign('RSA-SHA256')
      signer.update(`${ts}.${rawBody}`)
      signer.end()
      return `t=${ts},v1=${signer.sign(privateKey, 'base64')}`
    },
    signDodoEvent: ({ webhookId, timestampSec, rawBody }) => {
      const sig = createHmac('sha256', Buffer.from(dodoRawSecret, 'base64'))
        .update(`${webhookId}.${timestampSec}.${rawBody}`, 'utf8')
        .digest('base64')
      return `v1,${sig}`
    },
  }
}

async function readNodeRequestBody(req) {
  const chunks = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks)
}

function resolveStaticFile(pathname) {
  const clean = decodeURIComponent(pathname).split('?')[0].split('#')[0]
  const relative = clean.replace(/^\/+/, '')
  const candidate = resolve(outDir, relative)
  if (!candidate.startsWith(outDir)) return null
  if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  const indexCandidate = join(candidate, 'index.html')
  if (existsSync(indexCandidate) && statSync(indexCandidate).isFile()) return indexCandidate
  return null
}

async function main() {
  const port = await findAvailablePort({ startPort: requestedPort, host: '127.0.0.1' })
  const origin = `http://127.0.0.1:${port}`
  const allowedOrigins = new Set([origin, site.site.url])

  const server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', origin)
    if (reqUrl.pathname.startsWith('/api/')) {
      try {
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) {
          if (Array.isArray(v)) {
            for (const entry of v) headers.append(k, entry)
          } else if (v !== undefined) {
            headers.set(k, v)
          }
        }
        const method = (req.method ?? 'GET').toUpperCase()
        const body = method === 'GET' || method === 'HEAD' ? undefined : await readNodeRequestBody(req)
        const webReq = new Request(reqUrl.toString(), { method, headers, body })
        const webRes = await handleSaasApiRequest(webReq, {
          site,
          repo,
          storageMode: 'memory',
          allowedOrigins,
          defaultOrigin: origin,
          providerEnv: 'test',
          simulation,
        })
        res.statusCode = webRes.status
        webRes.headers.forEach((value, key) => {
          res.setHeader(key, value)
        })
        const buf = Buffer.from(await webRes.arrayBuffer())
        res.end(buf)
      } catch (error) {
        console.error('[dev:server] API error:', error)
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: 'Internal server error' }))
      }
      return
    }

    const filePath = resolveStaticFile(reqUrl.pathname)
    if (!filePath) {
      const notFound = join(outDir, '404.html')
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('X-Robots-Tag', 'noindex, nofollow')
      res.end(existsSync(notFound) ? readFileSync(notFound) : 'Not Found')
      return
    }

    const ext = extname(filePath).toLowerCase()
    res.statusCode = 200
    res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (
      mode === 'preview' ||
      reqUrl.pathname.startsWith('/login') ||
      reqUrl.pathname.startsWith('/app')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    }
    res.end(readFileSync(filePath))
  })

  server.listen(port, '127.0.0.1', () => {
    console.log(
      `[dev:server] ${site.brand.name} (SaaS · ${mode}) listening on ${origin} (simulation: ${simulation ? 'ON' : 'OFF'})`,
    )
  })
}

main().catch((error) => {
  console.error(`[dev:server] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
