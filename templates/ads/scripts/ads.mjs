/**
 * [INPUT]: 站点广告配置、构建模式及静态页面目录。
 * [OUTPUT]: 校验供应商参数，只为正文页生成广告位、隐私说明和 ads.txt。
 * [POS]: 生成器与独立站共用校验。预览不分发第三方脚本。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { copyFileSync, existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function normalizeAds(input, template, live = false) {
  if (!['wiki', 'lite'].includes(template)) throw new Error('Ads require a Wiki or Lite content site.')
  if (!['adsense', 'adsterra'].includes(input?.provider)) throw new Error('Select adsense or adsterra.')
  if (input.approved !== undefined && typeof input.approved !== 'boolean') throw new Error('Invalid ads.approved')
  const result = { provider: input.provider, approved: input.approved === true }
  if (live && !result.approved) throw new Error('Ads require publisher approval and approved=true before live build.')
  if (input.provider === 'adsense') {
    const { client = '', slot = '' } = input
    if (typeof client !== 'string' || typeof slot !== 'string' ||
      ((client || live) && !/^ca-pub-\d{16}$/.test(client)) || ((slot || live) && !/^\d{10}$/.test(slot))) {
      throw new Error('Expected ads.client ca-pub- plus 16 digits and a 10 digit ads.slot.')
    }
    if (live && (/^ca-pub-(0{16}|1234567890123456)$/.test(client) || /^(0{10}|1234567890)$/.test(slot))) {
      throw new Error('Replace example AdSense IDs before publishing.')
    }
    return { ...result, client, slot }
  }
  const { scriptUrl = '', sellers = [] } = input
  if (typeof scriptUrl !== 'string' || ((live || scriptUrl) &&
      !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/([0-9a-f]{32})\/invoke\.js$/.test(scriptUrl))) {
    throw new Error('Use the HTTPS Native Banner /<32 hex>/invoke.js URL from Adsterra GET CODE.')
  }
  if (!Array.isArray(sellers) || sellers.some(s => typeof s !== 'string' ||
    !/^[a-z0-9.-]+, *[\w.-]+, *(DIRECT|RESELLER)(, *[\w.-]+)?$/i.test(s) || /[\r\n]/.test(s))) {
    throw new Error('Adsterra sellers must be individual ads.txt records.')
  }
  return { ...result, scriptUrl, sellers: [...new Set(sellers)] }
}

export function emitAds(site, dir, live) {
  if (!site.features.ads) return
  const ads = normalizeAds(site.ads, site.template, live)
  const host = new URL(site.site.url)
  if (live && (site.environment !== 'production' || site.noindex !== false ||
      site.allowIndexingInProduction !== true || host.protocol !== 'https:' ||
      /(^|\.)(localhost|example|invalid|local|example\.com|example\.org|example\.net)$/.test(host.hostname))) {
    throw new Error('Only approved public HTTPS sites may build live ads.')
  }
  const name = ads.provider === 'adsense' ? 'Google AdSense' : 'Adsterra'
  const section = site.template === 'wiki' ? 'articles' : 'skills'
  const attrs = ads.provider === 'adsense' ? 'data-client="' + ads.client + '" data-slot="' + ads.slot + '"'
    : 'data-url="' + ads.scriptUrl + '"'
  let count = 0
  for (const rel of readdirSync(dir, { recursive: true })) {
    const parts = rel.split(/[\\/]/)
    if (parts.at(-1) !== 'index.html') continue
    const privacy = parts.at(-2) === 'privacy'
    if (!privacy && parts.at(-3) !== section) continue
    const path = join(dir, rel)
    const html = readFileSync(path, 'utf8')
    const zh = /<html lang="zh/i.test(html)
    const ja = /<html lang="ja/i.test(html)
    const note = zh ? '仅在取得许可后加载广告。广告商可能使用 Cookie 和设备信息。'
      : ja ? '広告は同意後に読み込まれます。広告事業者は Cookie や端末情報を利用する場合があります。'
      : 'Ads load only after permission. The provider may use cookies and device information.'
    const label = zh ? '广告' : ja ? '広告' : 'Advertisement'
    const content = live
      ? '<aside data-ad-placement hidden data-origin="' + host.origin + '" ' + attrs + ' style="margin:2rem auto;text-align:center;max-width:100%;min-height:110px"><small>' + label +
        '</small><div data-ad-unit></div></aside><script defer src="/publisher-ad.js"></script>'
      : '<aside data-ad-preview style="text-align:center;margin:2rem auto;padding:1.25rem;border:1px dashed currentColor;border-radius:8px;font-size:14px">' +
        label + ' · ' + name + ' · Preview</aside>'
    let anchor = '</main>'
    if (!privacy && site.template === 'wiki') anchor = '<section class="backlinks-panel">'
    if (!html.includes(anchor)) throw new Error('Missing content anchor in ' + rel)
    if (!privacy) count++
    const notice = '<section class="shell" style="padding-block:1rem"><h2>' + name + '</h2><p>' + note + '</p></section>'
    writeFileSync(path, html.replace(anchor, () => (privacy ? notice : content) + anchor))
  }
  if (!count) throw new Error('No eligible content pages for advertising.')
  if (!live) return
  copyFileSync(new URL('./publisher-ad.js', import.meta.url), join(dir, 'publisher-ad.js'))
  const records = ads.provider === 'adsense' ? ['google.com, ' + ads.client.slice(3) + ', DIRECT, f08c47fec0942fa0'] : ads.sellers
  const file = join(dir, 'ads.txt')
  const lines = existsSync(file) ? readFileSync(file, 'utf8').trim().split(/\r?\n/) : []
  if (records.length) writeFileSync(file, [...new Set([...lines, ...records])].join('\n') + '\n')
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const live = process.argv.includes('--live')
  emitAds(JSON.parse(readFileSync('site.config.json')), resolve(live ? 'dist-live' : 'dist'), live)
}
