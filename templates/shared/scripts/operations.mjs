/**
 * [INPUT]: 站点选项与静态构建产物。
 * [OUTPUT]: 注入产品事件，记录预览指纹，检查 Commerce 后端、许可、支付、广告与统计。
 * [POS]: 只检查本机文件，服务状态另由线上检查核对。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFileSync, copyFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { recordBuild } from './ux-evidence.mjs'

const site = JSON.parse(readFileSync('site.config.json'))
const live = process.argv.includes('--live')
const dir = live ? 'dist-live' : 'dist'
const mode = process.argv[2]
const metrics = site.metrics?.enabled === true
const ads = site.features.ads
const paid = site.features.payments && site.template === 'tool' && site.payments?.provider === 'waffo'
const requireCheck = (ok, text) => { if (!ok) throw new Error(text) }
const files = readdirSync(dir, {recursive:true}).filter(path => path.endsWith('.html'))
const pages = files.map(path => [path,readFileSync(join(dir,path),'utf8')])
const has = rel => existsSync(join(dir,rel))
const home = pages.find(([path]) => path === 'index.html')?.[1]
requireCheck(home, 'Build the site first')
if(site.studio){
  requireCheck(site.template==='app' ? site.privacy.dataStaysLocal===false : site.privacy.dataStaysLocal===true,'Check studio privacy boundary')
  requireCheck(!ads && !site.features.payments && !site.features.login && !site.features.ai,'Studio requires a separate integration for these features')
  requireCheck(/^[a-z0-9][a-z0-9._-]{0,60}\.(png|jpe?g|webp)$/i.test(site.studio.downloadFilename),'Invalid studio export name')
}
const selected = check => mode === check || mode === 'launch'
if (mode==='build' && metrics && live) requireCheck(site.environment==='production' && !site.noindex &&
  site.allowIndexingInProduction===true && new URL(site.site.url).protocol==='https:', 'Metrics require public production')
const enabled = live && (ads || metrics)
const consent = 'consent.js'
if (mode === 'build' && enabled) {
  requireCheck(existsSync('integrations/consent.js'), 'Create integrations/consent.js with your CMP adapter')
  copyFileSync('integrations/consent.js',join(dir,consent))
  copyFileSync('scripts/consent-bridge.js',join(dir,'consent-bridge.js'))
}
if (metrics) requireCheck(typeof site.metrics.revision === 'string' && /^[\w.-]{1,64}$/.test(site.metrics.revision), 'Invalid metrics revision')
if (enabled) requireCheck(has(consent) && readFileSync(join(dir,consent),'utf8').trim(), 'Missing consent adapter')
if (mode === 'build' && enabled) {
  const events=[...new Set(Object.values(site.studio?.events ?? {}))]
  requireCheck(events.every(v=>typeof v==='string' && /^product_[a-z0-9_]{1,32}$/.test(v)), 'Invalid outcome event')
  const profile=site.template==='tool' && !site.studio ? 'list' : 'other'
  if (metrics) copyFileSync('scripts/outcomes.js',join(dir,'outcomes.js'))
  for (const [path,html] of pages) {
    const scripts = '<script defer src="/consent-bridge.js"></script><script defer src="/consent.js"></script>' + (metrics ?
      '<script defer src="/outcomes.js" data-profile="'+profile+'" data-events="'+events.join(',')+'" data-origin="'+new URL(site.site.url).origin+'"></script>' : '')
    const lang = html.match(/<html lang="([a-z]+)/i)?.[1]
    const label = lang === 'zh' ? '隐私偏好' : lang === 'ja' ? 'プライバシー設定' : 'Privacy choices'
    const button = '<button disabled class="btn btn-secondary" type="button" data-privacy-choices>'+label+'</button>'
    const notice = metrics && /(^|\/)privacy\/index.html$/.test(path)
      ? '<p class="shell">'+(lang==='zh'?'许可后按天汇总功能使用和错误次数，不收集输入或搜索内容。':lang==='ja'?'許可後は機能の利用回数とエラー数を日別に集計します。入力や検索語は収集しません。':'With permission, we count actions and errors by day. No inputs or search terms are collected.')+'</p>' : ''
    writeFileSync(join(dir,path),html.replace('</head>',scripts+'</head>').replace('</body>',notice+button+'</body>'))
  }
}
if (site.commerce?.enabled && (mode==='build' || selected('payment'))) {
  const server='commerce-server/'
  for (const path of ['src/commerce/xy-policy.ts','app-migrations/0001_xy_commerce.sql','src/commerce/xy-checkout.ts']) {
    requireCheck(existsSync(server+path),'Missing Commerce backend file '+path)
  }
  const worker = readFileSync(server+'src/commerce/entry.ts','utf8')
  requireCheck(worker.includes('undefined, waitUntil, xyPolicy)'), 'Commerce policy hook missing')
  requireCheck(!has('commerce-server') && !has('.dev.vars'),'Private backend in static output')
  if (live) requireCheck(JSON.parse(readFileSync(server+'site.config.json')).testProtection===false,
    'Commerce backend is still protected for preview')
}
if (selected('payment') && site.features.payments) {
  requireCheck(paid || !live, 'Base payment kit only. Add and verify the product delivery handler first.')
  if (paid) requireCheck(home.includes('data-pass=') && has('tool-pass.js') && existsSync('src/server/pass-worker.ts') &&
    existsSync('migrations/0002_tool_delivery.sql'), 'Missing checkout or delivery assets')
  if (live) requireCheck(site.environment === 'production' && /^https:/.test(site.site.url) && !site.noindex &&
    site.allowIndexingInProduction === true, 'Review production payment settings')
}
if (selected('ads') && ads) {
  let count = 0
  for (const [path,html] of pages) {
    const eligible = new RegExp('(^|/)'+(site.template==='wiki'?'articles':'skills')+'/[^/]+/index.html$').test(path)
    const units = html.match(/<aside data-ad-(?:placement|preview)\b/g)?.length ?? 0
    requireCheck(units === Number(eligible), 'Wrong ad placement '+path)
    if (eligible) {
      requireCheck(html.includes(live ? 'data-ad-placement' : 'data-ad-preview'), 'Wrong ad environment')
      count++
    }
  }
  requireCheck(count && has('publisher-ad.js')===live, 'Missing placements or ad script mismatch')
}
if (selected('analytics')) {
  if (site.features.thirdPartyAnalytics) console.warn('Third-party analytics are site-owned. Verify them separately.')
  requireCheck(has('outcomes.js')===(live && metrics),'Unexpected metrics script')
}
if (mode==='launch' && live) {
  requireCheck(!site.brand.contactEmail?.endsWith('.example') && !/\.example$/.test(new URL(site.site.url).hostname), 'Replace example contact and host')
  if (enabled) {
    const cmp = readFileSync(join(dir,consent),'utf8')
    requireCheck(has('consent-bridge.js') && cmp.includes('xiaoyiConsent') && cmp.includes('openPreferences') &&
      pages.every(([,html])=>html.includes('data-privacy-choices') && html.includes('/consent-bridge.js')), 'Missing consent or preference control')
  }
}
if(mode==='build' && !live) recordBuild(process.cwd())
if (mode!=='build') console.log(JSON.stringify({mode,live,paid,ads,metrics,...(site.commerce?.enabled?{commerceServer:site.commerce.identity}:{}),scope:'local artifacts only'}))
