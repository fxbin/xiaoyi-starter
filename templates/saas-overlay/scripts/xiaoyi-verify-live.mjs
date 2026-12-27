#!/usr/bin/env node
/**
 * [INPUT]: Commerce 公开配置、正式域名与可选的部署标识。
 * [OUTPUT]: 校验 HTML、响应头、索引文件和版本端点。
 * [POS]: 仅执行发布后只读请求。版本端点由站主提供。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 * Post-deploy production smoke & IndexNow verification helper for A7s Builder Commerce sites.
 * Reads A7s site.config.json (seo.siteUrl) + xiaoyi.overlay.json + public/<32-hex>.txt.
 * Supports --dry-run (zero network requests), --json, and --allow-local-test --origin=<url>.
 */
import { checkHome, livePolicy, disallowsSite } from './live-policy.mjs'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dryRun = process.argv.includes('--dry-run')
const asJson = process.argv.includes('--json')
const allowLocalTest = process.argv.includes('--allow-local-test')
const originArg = process.argv.find((arg) => arg.startsWith('--origin='))
const overrideOrigin = originArg ? originArg.slice('--origin='.length).replace(/\/+$/, '') : null
const sitePath = resolve(process.cwd(), 'site.config.json')
const overlayPath = resolve(process.cwd(), 'xiaoyi.overlay.json')
const publicDir = resolve(process.cwd(), 'public')

function isNonPublicUrl(raw) {
  if (!raw || typeof raw !== 'string') return true
  try {
    const parsed = new URL(raw)
    const host = parsed.hostname.toLowerCase()
    return (
      parsed.protocol !== 'https:' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'example.com' ||
      host === 'example.org' ||
      host === 'example.net' ||
      host === 'your-domain.com' ||
      host.endsWith('.example') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost') ||
      host.endsWith('.invalid')
    )
  } catch {
    return true
  }
}

if (!existsSync(sitePath) || !existsSync(overlayPath)) {
  console.error('[xiaoyi-verify-live] Missing site.config.json or xiaoyi.overlay.json.')
  process.exit(1)
}

const site = JSON.parse(readFileSync(sitePath, 'utf8'))
const overlay = JSON.parse(readFileSync(overlayPath, 'utf8'))
const siteUrl = site.seo?.siteUrl ?? ''

if (!allowLocalTest && (overlay.environment !== 'production' || overlay.noindex === true)) {
  console.log('[xiaoyi-verify-live] Skipped: site is preview or noindex (set production domain & environment first).')
  process.exit(0)
}

if (!allowLocalTest && isNonPublicUrl(siteUrl)) {
  console.error(
    `[xiaoyi-verify-live] Refused placeholder or empty seo.siteUrl "${siteUrl}". Configure site.config.json first.`,
  )
  process.exit(1)
}

const origin = allowLocalTest && overrideOrigin ? overrideOrigin : new URL(siteUrl).origin
const indexNowEnabled = Boolean(overlay.indexNow?.enabled)
let keyInfo = null

if (indexNowEnabled) {
  const keys = existsSync(publicDir)
    ? readdirSync(publicDir).filter((file) => /^[0-9a-f]{32}\.txt$/i.test(file))
    : []
  if (keys.length !== 1) {
    console.error(
      `[xiaoyi-verify-live] IndexNow is enabled but public/ contains ${keys.length} <32-hex>.txt file(s).`,
    )
    process.exit(1)
  }
  const key = keys[0].replace(/\.txt$/i, '')
  const body = readFileSync(join(publicDir, keys[0]), 'utf8').trim()
  if (body !== key) {
    console.error(`[xiaoyi-verify-live] Key file public/${keys[0]} content does not match filename.`)
    process.exit(1)
  }
  keyInfo = { key, file: keys[0], url: `${origin}/${keys[0]}` }
}

if(allowLocalTest && !/^http:\/\/127\.0\.0\.1:\d+$/.test(overrideOrigin ?? '')) throw Error('Local checks require loopback --origin')
const policy = livePolicy(process.argv,allowLocalTest,dryRun,true)
const checks = [
  ...(policy.expected ? [{id:'revision',url:origin+'/revision.txt',expect:policy.expected}] : []),
  { id: 'home', url: `${origin}/`, expect: 'HTTP 200 and no X-Robots-Tag: noindex' },
  { id: 'robots', url: `${origin}/robots.txt`, expect: 'HTTP 200 and no site-wide Disallow: /' },
  { id: 'sitemap', url: `${origin}/sitemap.xml`, expect: 'HTTP 200 and valid <urlset>' },
]
if (keyInfo) {
  checks.push({
    id: 'indexNowKey',
    url: keyInfo.url,
    expect: `HTTP 200 with exact body ${keyInfo.key}`,
  })
}

if (dryRun) {
  const report = { ...policy, mode: 'dry-run', origin, indexNowEnabled, checks }
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    console.log(`[xiaoyi-verify-live] DRY RUN · ${origin} (${checks.length} checks, zero network requests sent)`)
    for (const check of checks) {
      console.log(`  - [${check.id}] ${check.url} (${check.expect})`)
    }
  }
  process.exit(0)
}

if(!asJson) console.log('[verify:live] '+policy.scope)
const results = []
let cfDetected = false
for (const check of checks) {
  try {
    const res = await fetch(check.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
      headers: { 'user-agent': 'xiaoyi-starter-saas-verify/0.9' },
    })
    if (res.headers.get('cf-ray')) cfDetected = true
    const text = await res.text()
    const issues = []
    if (res.status !== 200) issues.push(`Expected HTTP 200, got ${res.status}`)
    if (check.id === 'home') issues.push(...checkHome(text,res.headers,policy))
    if (check.id === 'revision' && text.trim() !== policy.expected) issues.push('Deployment revision mismatch')
    if (check.id === 'robots' && disallowsSite(text)) issues.push('robots.txt contains Disallow: /')
    if (check.id === 'sitemap' && !/<urlset\b/i.test(text)) {
      issues.push('sitemap.xml missing <urlset> element')
    }
    if (check.id === 'indexNowKey' && keyInfo && text.trim() !== keyInfo.key) {
      issues.push('IndexNow key response body does not match expected key')
    }
    results.push({ id: check.id, url: check.url, status: res.status, ok: issues.length === 0, issues })
  } catch (error) {
    results.push({
      id: check.id,
      url: check.url,
      status: null,
      ok: false,
      issues: [error instanceof Error ? error.message : String(error)],
    })
  }
}

const failed = results.filter((r) => !r.ok)
if (asJson) {
  process.stdout.write(`${JSON.stringify({ ...policy, mode: 'live', origin, cfDetected, results }, null, 2)}\n`)
} else {
  for (const r of results) {
    console.log(
      `[xiaoyi-verify-live] ${r.ok ? 'PASS' : 'FAIL'} [${r.id}] ${r.url} (${r.status ?? 'ERR'})${r.issues.length ? ` — ${r.issues.join('; ')}` : ''}`,
    )
  }
  if (cfDetected) {
    console.log(
      '[xiaoyi-verify-live] NOTE: Cloudflare response detected (cf-ray). Confirm AI Crawl Control allows intended crawlers.',
    )
  }
}

if (failed.length > 0) process.exit(1)
