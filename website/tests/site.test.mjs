/**
 * [INPUT]: 站点路由、目录数据和配置文件。
 * [OUTPUT]: 渲染、展示版本、创作示例链接、官网来源、翻译、导航、许可与索引回归结果。
 * [POS]: 本机测试不访问第三方。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildAllLitePages } from '../src/render/pages.ts'
import { detectTrafficChannel, filterProductionEvents, sanitizeEventPayload } from '../src/lib/analytics.ts'
import { LITE_MESSAGE_KEYS, LITE_MESSAGES } from '../src/lib/messages.ts'
import { isPlaceholderDomain } from '../src/lib/site-config.ts'

const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))
const dataset = JSON.parse(readFileSync(resolve('src/data/items.json'), 'utf8'))

test('dataset preserves unique IDs and slugs across duplicate names', () => {
  assert.ok(dataset.items.length >= 6)
  const ids = new Set(dataset.items.map((item) => item.id))
  const slugs = new Set(dataset.items.map((item) => item.slug))
  assert.equal(ids.size, dataset.items.length)
  assert.equal(slugs.size, dataset.items.length)

  const byName = new Map()
  for (const item of dataset.items) {
    byName.set(item.name, [...(byName.get(item.name) ?? []), item.slug])
  }
  for (const [, nameSlugs] of byName) {
    assert.equal(new Set(nameSlugs).size, nameSlugs.length)
  }
})

test('untested items stay honestly marked as Not yet tested', () => {
  const { pages } = buildAllLitePages(site, dataset, 'preview', {
    cssHref: '/assets/app.css',
    directoryScript: '/assets/directory.js',
    detailScript: '/assets/detail.js',
  })
  const untested = dataset.items.filter((item) => !item.tested)
  assert.ok(untested.length > 0)
  for (const item of untested) {
    const page = pages.find((p) => p.route === `/templates/${item.slug}/`)
    assert.ok(page, `Missing detail page for ${item.id}`)
    assert.match(page.html, /Not (yet )?tested/i)
    assert.doesNotMatch(page.html, /badge-tested/)
  }
})

test('static category, about, privacy, and 404 pages ship zero JavaScript', () => {
  const { pages } = buildAllLitePages(site, dataset, 'preview', {
    cssHref: '/assets/app.css',
    directoryScript: '/assets/directory.js',
    detailScript: '/assets/detail.js',
  })
  for (const page of pages) {
    if (page.route.startsWith('/categories/') || page.route === '/about/' || page.route === '/privacy/' || page.route === '/404.html') {
      assert.doesNotMatch(page.html, /<script\s+type="module"/i, `${page.route} should ship zero module JS`)
    }
  }
  const home = pages.find((p) => p.route === '/')
  assert.ok(home)
  assert.match(home.html, /<h1[^>]*>/)
  assert.match(home.html, /href="\/templates\//)
  assert.match(home.html, /href="\/categories\//)
})

test('preview mode blocks indexing and placeholder domain detection catches examples', () => {
  const { resources } = buildAllLitePages(site, dataset, 'preview', { cssHref: '/assets/app.css' })
  assert.match(resources['robots.txt'], /Disallow:\s*\//)
  assert.equal(isPlaceholderDomain('https://fieldindex.example'), true)
  assert.equal(isPlaceholderDomain('https://example.com'), true)
  assert.equal(isPlaceholderDomain('https://real-directory.org'), false)
})

test('local analytics sanitizer drops forbidden content keys and isolates test traffic', () => {
  const payload = sanitizeEventPayload({
    page: 'detail',
    itemId: 'openai/skills/skills/.curated/pdf',
    fileName: 'monthly-report-v2.pptx',
    artifactId: 'monthly-kpi-v2',
    text: 'MUST_NOT_APPEAR',
    content: 'MUST_NOT_APPEAR',
    raw: 'MUST_NOT_APPEAR',
    tested: false,
  })
  assert.equal(payload.page, 'detail')
  assert.equal(payload.itemId, 'openai/skills/skills/.curated/pdf')
  assert.equal(payload.fileName, 'monthly-report-v2.pptx')
  assert.equal(payload.artifactId, 'monthly-kpi-v2')
  assert.equal('text' in payload, false)
  assert.equal('content' in payload, false)
  assert.equal('raw' in payload, false)

  assert.equal(detectTrafficChannel('live', { hostname: '127.0.0.1', search: '' }, false), 'test')
  assert.equal(detectTrafficChannel('live', { hostname: 'real-site.org', search: '' }, true), 'test')
  assert.equal(detectTrafficChannel('preview', { hostname: 'real-site.org', search: '' }, false), 'preview')
  assert.equal(detectTrafficChannel('live', { hostname: 'real-site.org', search: '' }, false), 'production')

  const filtered = filterProductionEvents([
    { name: 'directory_view', timestamp: '', trafficChannel: 'test', isTestTraffic: true, payload: {} },
    { name: 'source_click', timestamp: '', trafficChannel: 'production', isTestTraffic: false, payload: {} },
  ])
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].name, 'source_click')
})

test('built dist output contains readable no-JS pages when dist exists', () => {
  const distIndex = resolve('dist/index.html')
  if (!existsSync(distIndex)) return
  const html = readFileSync(distIndex, 'utf8')
  assert.match(html, /<h1[^>]*>/)
  assert.match(html, /content="noindex, nofollow"/)
  assert.equal(existsSync(resolve('dist/404.html')), true)
  assert.equal(existsSync(resolve('dist/robots.txt')), true)
  assert.equal(existsSync(resolve('dist/rss.xml')), true)
})

test('emits RSS 2.0, sitemap lastmod, ItemList/BreadcrumbList JSON-LD, PNG OG metadata, and security headers', () => {
  const liveSite = {
    ...site,
    environment: 'production',
    noindex: false,
    allowIndexingInProduction: true,
    site: { ...site.site, url: 'https://real-directory.org' },
    directory: {
      ...site.directory,
      submitUrl: 'https://github.com/example-org/catalog/issues/new',
      submitLabel: 'Submit entry',
      reportIssueUrl: 'mailto:team@real-directory.org?subject={id}',
      reportIssueLabel: 'Report issue',
    },
  }
  const { pages, resources } = buildAllLitePages(liveSite, dataset, 'live', {
    cssHref: '/assets/app.css',
    directoryScript: '/assets/directory.js',
    detailScript: '/assets/detail.js',
  })

  assert.match(resources['rss.xml'], /<rss version="2\.0"/)
  assert.match(resources['rss.xml'], /<item>/)
  if (/^\d{4}-\d{2}-\d{2}$/.test(dataset.asOf ?? '')) {
    assert.match(resources['sitemap.xml'], new RegExp(`<lastmod>${dataset.asOf}</lastmod>`))
  }
  assert.match(resources._headers, /X-Content-Type-Options:\s*nosniff/)
  assert.match(resources._headers, /Referrer-Policy:/)
  assert.doesNotMatch(resources._headers, /X-Robots-Tag:\s*noindex/)

  const home = pages.find((p) => p.route === '/')
  const detail = pages.find((p) => p.route.startsWith('/templates/'))
  assert.ok(home && detail)
  assert.match(home.html, /"@type":"ItemList"/)
  assert.match(home.html, /property="og:image:type" content="image\/png"/)
  assert.match(home.html, /property="og:image:width" content="1200"/)
  assert.match(home.html, /application\/rss\+xml/)
  assert.match(home.html, /Submit entry/)
  assert.match(detail.html, /"@type":"BreadcrumbList"/)
  assert.match(detail.html, /Report issue/)

  // When submit/report hooks are unset, links must not render
  const { pages: cleanPages, resources: previewRes } = buildAllLitePages(
    { ...site, directory: { ...site.directory, submitUrl: undefined, reportIssueUrl: undefined } },
    dataset,
    'preview',
    { cssHref: '/assets/app.css' },
  )
  assert.doesNotMatch(cleanPages[0].html, /Submit entry|Report issue/)
  assert.match(previewRes._headers, /X-Robots-Tag:\s*noindex,\s*nofollow/)
})

test('check-links --dry-run runs with zero network calls and outputs valid JSON', () => {
  const scriptPath = resolve('scripts/check-links.mjs')
  const stdout = execFileSync(process.execPath, [scriptPath, '--dry-run', '--json'], { encoding: 'utf8' })
  const report = JSON.parse(stdout)
  assert.equal(report.mode, 'dry-run')
  assert.equal(report.totalItems, dataset.items.length)
  assert.equal(typeof report.uniqueUrls, 'number')
})

test('emits WebSite/Organization entity JSON-LD, AI crawler robots policy, and 404 category recovery', () => {
  const liveWithEntity = {
    ...site,
    environment: 'production',
    noindex: false,
    allowIndexingInProduction: true,
    brand: { ...site.brand, sameAs: ['https://github.com/example-org'] },
    site: { ...site.site, url: 'https://real-directory.org' },
    seo: { ...site.seo, aiCrawlers: 'allow' },
  }
  const allowed = buildAllLitePages(liveWithEntity, dataset, 'live', { cssHref: '/assets/app.css' })
  const home = allowed.pages.find((p) => p.route === '/')
  const notFound = allowed.pages.find((p) => p.route === '/404.html')
  assert.ok(home && notFound)
  assert.match(home.html, /"@type":"WebSite"/)
  assert.match(home.html, /"@type":"Organization"/)
  assert.match(home.html, /"sameAs":\["https:\/\/github\.com\/example-org"\]/)
  assert.doesNotMatch(allowed.resources['robots.txt'], /User-agent:\s*GPTBot/i)
  assert.match(notFound.html, /href="\/categories\//)

  const blocked = buildAllLitePages(
    { ...liveWithEntity, seo: { ...liveWithEntity.seo, aiCrawlers: 'block' } },
    dataset,
    'live',
    { cssHref: '/assets/app.css' },
  )
  assert.match(blocked.resources['robots.txt'], /User-agent:\s*GPTBot[\s\S]*Disallow:\s*\//)
  assert.match(blocked.resources['robots.txt'], /User-agent:\s*ClaudeBot[\s\S]*Disallow:\s*\//)
})

test('LITE_MESSAGES maintains exact key parity across the eight site locales', () => {
  for (const loc of site.site.supportedLocales) {
    const keys = Object.keys(LITE_MESSAGES[loc]).sort()
    assert.deepEqual(keys, [...LITE_MESSAGE_KEYS].sort(), `Key mismatch in LITE_MESSAGES.${loc}`)
  }
})

test('multi-locale lite site emits literal locale folders, symmetric hreflang, og:locale:alternate, and localized RSS', () => {
  const bilingualSite = {
    ...site,
    environment: 'production',
    noindex: false,
    allowIndexingInProduction: true,
    site: { url: 'https://bilingual-dir.org', defaultLocale: 'en', supportedLocales: ['en', 'zh-CN'] },
    locales: {
      'zh-CN': {
        directory: {
          heroTitle: '按任务查找可复用工作流',
        },
      },
    },
  }
  const { pages, resources } = buildAllLitePages(bilingualSite, dataset, 'live', {
    cssHref: '/assets/app.css',
    directoryScript: '/assets/dir.js',
    detailScript: '/assets/detail.js',
  })

  const enHome = pages.find((p) => p.outputFile === 'index.html')
  const zhHome = pages.find((p) => p.outputFile === 'zh-CN/index.html')
  const zhPrivacy = pages.find((p) => p.outputFile === 'zh-CN/privacy/index.html')
  const zhDetail = pages.find((p) => p.outputFile.startsWith('zh-CN/templates/'))
  assert.ok(enHome && zhHome && zhPrivacy && zhDetail)

  assert.match(enHome.html, /<html lang="en"/)
  assert.match(zhHome.html, /<html lang="zh-CN"/)
  assert.match(zhHome.html, /按任务查找可复用工作流/)
  assert.match(enHome.html, /hreflang="zh-CN" href="https:\/\/bilingual-dir\.org\/zh-CN\/"/)
  assert.match(zhHome.html, /hreflang="en" href="https:\/\/bilingual-dir\.org\/"/)
  assert.match(zhHome.html, /hreflang="x-default" href="https:\/\/bilingual-dir\.org\/"/)
  assert.match(enHome.html, /property="og:locale:alternate" content="zh_CN"/)
  assert.doesNotMatch(zhPrivacy.html, /<script\s+type="module"/i)
  assert.doesNotMatch(zhDetail.html, /暂未提供 简体中文 翻译/)
  assert.ok(zhDetail.html.includes(dataset.items[0].translations['zh-CN'].title))
  assert.match(resources['zh-CN/rss.xml'], /<language>zh-CN<\/language>/)
  assert.match(resources['sitemap.xml'], /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/)
  assert.match(resources['sitemap.xml'], /<xhtml:link rel="alternate" hreflang="zh-CN"/)
})

test('页脚左侧只链接到当前语言首页，版本和许可为纯文本', () => {
  const { pages } = buildAllLitePages(site, dataset, 'preview', { cssHref: '/app.css' })
  for (const { route, html } of pages) {
    const locale = site.site.supportedLocales.find(code => route.startsWith('/'+code+'/')) ?? site.site.defaultLocale
    const home = locale === site.site.defaultLocale ? '/' : '/'+locale+'/'
    const left = html.split('<footer class="site-footer">')[1]?.split('<div class="footer-links">')[0]
    assert.ok(left?.includes(`<a href="${home}"><strong>${site.brand.name}</strong></a>`), route)
    assert.equal(left.match(/<a\b/g)?.length, 1, route)
    assert.doesNotMatch(left, /A7s Builder/i, route)
  }
})

test('八种语言的模板、专题、下载配置与 canonical 相互对应', () => {
  const origin = 'https://starter.test'
  const live = { ...site, environment: 'production', noindex: false, allowIndexingInProduction: true,
    site: { ...site.site, url: origin } }
  const { pages, resources } = buildAllLitePages(live,dataset,'live',{cssHref:'/app.css'})
  const indexed=pages.filter(page=>page.route!=='/404.html')
  const routes=new Set(indexed.map(page=>page.route))
  assert.equal(routes.size,16*site.site.supportedLocales.length)
  assert.equal(new Set(indexed.map(p=>p.html.match(/<title>(.*?)<\/title>/)?.[1])).size,16*site.site.supportedLocales.length)
  for(const page of indexed){
    const path=page.route.replace(/^\/(zh-CN|ja|ko|de|es|fr|pt-BR)\//,'/')
    assert.ok(page.html.includes('rel="canonical" href="'+origin+page.route+'"'), page.route)
    assert.ok(resources['sitemap.xml'].includes('<loc>'+origin+page.route+'</loc>'))
    for(const lang of site.site.supportedLocales){
      const target=(lang==='en'?'':'/'+lang)+path
      assert.ok(routes.has(target))
      assert.ok(page.html.includes('hreflang="'+lang+'" href="'+origin+target+'"'),page.route)
    }
    if(path.startsWith('/collections/')){
      assert.doesNotMatch(page.html,/<script type="module"/)
      assert.ok((page.html.match(/data-skill-card/g)??[]).length>=2)
    }
  }
  for (const item of dataset.items){
    const file=item.name+'.json'
    const cfg=JSON.parse(readFileSync(resolve('public',file),'utf8'))
    assert.equal(cfg.environment,'preview')
    assert.equal(cfg.noindex,true)
    assert.equal(cfg.allowIndexingInProduction,false)
    for(const locale of site.site.supportedLocales){
      const prefix=locale==='en'?'':'/'+locale
      const html=pages.find(p=>p.route===prefix+'/templates/'+item.slug+'/').html
      assert.ok(html.includes('download="'+file+'"'))
      assert.ok(html.includes('data-demo="'+item.name+'"'))
      assert.ok(html.includes('--config examples/'+file))
      assert.ok(html.includes(locale==='en'?item.title:item.translations[locale].title))
      assert.doesNotMatch(html,/undefined|\/skills\//)
    }
  }
})

test('官网明确标注 Lite 来源，展示版本与教程、下载地址一致', () => {
  const version = 'v' + JSON.parse(readFileSync('package.json','utf8')).version
  const original = JSON.parse(readFileSync('starter.json','utf8'))
  assert.equal(original.template, 'lite')
  assert.equal(original.xiaoyiStarterVersion, '0.14.0')
  const { pages } = buildAllLitePages(site,dataset,'preview',{cssHref:'/site.css'})
  for (const lang of site.site.supportedLocales) {
    const prefix = lang===site.site.defaultLocale?'/':'/'+lang+'/'
    const html = pages.find(page=>page.route===prefix).html
    const credit=html.match(/<p class="built-with">(.*?)<\/p>/)?.[1]
    assert.ok(credit?.includes('XiaoYi Starter') && credit.includes('Lite'),lang)
    assert.match(credit, /<a href="https:\/\/github.com\/fxbin\/xiaoyi-starter\/tree\/main\/website"/)
    assert.ok(html.includes('/releases/tag/'+version+'"'))
    assert.ok(html.includes(' · '+version+' · MIT'))
    for(const example of ['app-invitation','tool-image']){
      assert.ok(html.includes('/blob/'+version+'/examples/'+example+'.json"'),lang)
    }
    assert.ok(pages.find(page=>page.route===prefix+'about/').html.includes('git clone --branch '+version+' '))
  }
  for(const item of dataset.items){
    assert.ok(item.source.endsWith('/blob/'+version+'/examples/'+item.name+'.json'))
    assert.ok(item.licenseSource.endsWith('/blob/'+version+'/LICENSE'))
  }
})
