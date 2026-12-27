#!/usr/bin/env node
/**
 * [INPUT]: 发布域名及已启用的商业模块。
 * [OUTPUT]: 检查版本、首页、私有页通用禁止收录指令、收款健康、广告及汇总服务。
 * [POS]: 发布后只读检查，预演模式不发请求。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 * Post-deploy production smoke & IndexNow verification helper.
 * Verifies /, /robots.txt, /sitemap.xml, and /<32-hex>.txt (when IndexNow is enabled).
 * Supports --dry-run (zero network requests) and --json.
 */
import { checkHome, livePolicy, disallowsSite, privateNoIndex } from './live-policy.mjs'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dryRun = process.argv.includes('--dry-run')
const asJson = process.argv.includes('--json')
const allowLocalTest = process.argv.includes('--allow-local-test')
const originArg = process.argv.find((arg) => arg.startsWith('--origin='))
const overrideOrigin = originArg ? originArg.slice('--origin='.length).replace(/\/+$/, '') : null
const sitePath = resolve(process.cwd(), 'site.config.json')
const publicDir = resolve(process.cwd(), 'public')

function isNonPublicUrl(raw) {
  if (!raw) return true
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

if (!existsSync(sitePath)) {
  console.error('[verify:live] Missing site.config.json')
  process.exit(1)
}

const site = JSON.parse(readFileSync(sitePath, 'utf8'))
if(!allowLocalTest && !dryRun && (site.environment!=='production'||site.noindex!==false||site.allowIndexingInProduction!==true)){
  throw Error('Live checks require a public production site')
}
if (!allowLocalTest && isNonPublicUrl(site.site?.url)) {
  console.error(
    `[verify:live] Refused placeholder or non-HTTPS domain "${site.site?.url ?? ''}". Configure site.url first.`,
  )
  process.exit(1)
}

const origin = allowLocalTest && overrideOrigin ? overrideOrigin : new URL(site.site.url).origin
const indexNowEnabled = Boolean(site.seo?.indexNow?.enabled)
let keyInfo = null

if (indexNowEnabled) {
  const keys = existsSync(publicDir)
    ? readdirSync(publicDir).filter((file) => /^[0-9a-f]{32}\.txt$/i.test(file))
    : []
  if (keys.length !== 1) {
    console.error(
      `[verify:live] IndexNow is enabled but public/ contains ${keys.length} <32-hex>.txt file(s). Run pnpm indexnow:init.`,
    )
    process.exit(1)
  }
  const key = keys[0].replace(/\.txt$/i, '')
  const body = readFileSync(join(publicDir, keys[0]), 'utf8').trim()
  if (body !== key) {
    console.error(`[verify:live] Key file public/${keys[0]} content does not match filename.`)
    process.exit(1)
  }
  keyInfo = { key, file: keys[0], url: `${origin}/${keys[0]}` }
}

if(allowLocalTest && !/^http:\/\/127\.0\.0\.1:\d+$/.test(overrideOrigin ?? '')) throw Error('Local checks require loopback --origin')
const policy = livePolicy(process.argv,allowLocalTest,dryRun,false)
const checks = [
  ...(policy.expected ? [{id:'revision',url:origin+'/revision.txt',expect:policy.expected}] : []),
  { id: 'home', url: `${origin}/`, expect: 'HTTP 200 and no X-Robots-Tag: noindex' },
  { id: 'robots', url: `${origin}/robots.txt`, expect: 'HTTP 200 and no site-wide Disallow: /' },
  { id: 'sitemap', url: `${origin}/sitemap.xml`, expect: 'HTTP 200 and valid <urlset>' },
]
if(site.template==='app'){
  checks.push({id:'works',url:origin+'/api/works/health',expect:'Database ready'})
  checks.push({id:'private',url:origin+'/open/',expect:'Noindex handoff page'})
}
if (site.features?.payments && site.template === 'tool' && site.payments?.provider === 'waffo')
  checks.push({id:'payment',url:origin+'/api/pass/health',expect:'Configured live_customer checkout and database'})
if (site.features?.ads)
  checks.push({id:'publisher',url:origin+'/publisher-ad.js',expect:'Ad consent loader'})
if (site.metrics?.enabled) checks.push({id:'metrics',url:origin+'/api/outcomes/health',expect:'HTTP 204'})
if (site.features?.ads || site.metrics?.enabled)
  checks.push({id:'consent',url:origin+'/consent.js',expect:'Consent controls'})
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
    console.log(`[verify:live] DRY RUN · ${origin} (${checks.length} checks, zero network requests sent)`)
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
      headers: { 'user-agent': 'xiaoyi-starter-verify-live/0.5' },
    })
    if (res.headers.get('cf-ray')) cfDetected = true
    const text = await res.text()
    const issues = []
    const expected = check.id === 'metrics' ? 204 : 200
    if (res.status !== expected) issues.push('Expected HTTP ' + expected + ', got ' + res.status)
    if(check.id==='works' && JSON.parse(text).ok!==true) issues.push('Works API unavailable')
    if(check.id==='private' && !privateNoIndex(text,res.headers)) issues.push('Private page indexable')
    if(check.id==='sitemap' && site.template==='app' && /\/open\/|\/api\/works/.test(text)) issues.push('Private page in sitemap')
    if (check.id === 'payment') {
      const info = JSON.parse(text)
      if (!info.available || info.channel !== 'live_customer') issues.push('Customer checkout is not ready')
    }
    if (check.id === 'publisher' && !text.includes('xiaoyiAdsConsent')) issues.push('Missing publisher loader')
    if (check.id === 'consent' && !text.includes('xiaoyiConsent')) issues.push('Missing consent controls')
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
    console.log(`[verify:live] ${r.ok ? 'PASS' : 'FAIL'} [${r.id}] ${r.url} (${r.status ?? 'ERR'})${r.issues.length ? ` — ${r.issues.join('; ')}` : ''}`)
  }
  if (cfDetected) {
    console.log('[verify:live] NOTE: Cloudflare response detected (cf-ray). Confirm AI Crawl Control in your Cloudflare dashboard allows intended crawlers.')
  }
}

if (failed.length > 0) process.exit(1)
