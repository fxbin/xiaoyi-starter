import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { detectTrafficChannel, filterProductionEvents, sanitizeEventPayload } from '../src/lib/analytics.ts'
import { TOOL_MESSAGE_KEYS, TOOL_MESSAGES } from '../src/lib/messages.ts'
import { isPlaceholderDomain } from '../src/lib/site-config.ts'
import { cleanTextList, DEFAULT_CLEAN_OPTIONS, SAMPLE_TEXT } from '../src/lib/text-cleaner.ts'
import { buildAllToolPages } from '../src/render/static-pages.ts'

const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))

test('acceptance fixture: 5 lines produce exact 3 lines (Apple, 梨, apple)', () => {
  const res = cleanTextList(SAMPLE_TEXT, DEFAULT_CLEAN_OPTIONS)
  assert.equal(SAMPLE_TEXT, ' Apple \n\n梨\nApple\napple')
  assert.equal(res.outputText, 'Apple\n梨\napple')
  assert.deepEqual(res.outputLines, ['Apple', '梨', 'apple'])
  assert.equal(res.stats.inputLines, 5)
  assert.equal(res.stats.outputLines, 3)
  assert.equal(res.stats.trimmedCount, 1)
  assert.equal(res.stats.removedEmptyCount, 1)
  assert.equal(res.stats.removedDuplicateCount, 1)
  assert.equal(res.stats.hasInput, true)
  assert.equal(res.stats.hasOutput, true)
  assert.equal(res.diffRows[3].firstSeenLine, 1)
})

test('preserves UTF-8 Chinese, emoji, and first-occurrence order across CRLF input', () => {
  const input = ' 梨 🍐 \r\n🚀\r\n\r\n🚀\r\n梨 🍐\r\napple'
  const res = cleanTextList(input)
  assert.equal(res.outputText, '梨 🍐\n🚀\napple')
  const utf8Bytes = new TextEncoder().encode(res.outputText)
  assert.equal(new TextDecoder('utf-8').decode(utf8Bytes), res.outputText)
})

test('supports disabling case sensitivity, deduplication, trimming, and empty removal', () => {
  const insensitive = cleanTextList(SAMPLE_TEXT, { ...DEFAULT_CLEAN_OPTIONS, caseSensitive: false })
  assert.equal(insensitive.outputText, 'Apple\n梨')
  assert.equal(insensitive.stats.removedDuplicateCount, 2)

  const keepDupes = cleanTextList(SAMPLE_TEXT, { ...DEFAULT_CLEAN_OPTIONS, deduplicate: false })
  assert.equal(keepDupes.outputText, 'Apple\n梨\nApple\napple')

  const keepEmpty = cleanTextList(SAMPLE_TEXT, { ...DEFAULT_CLEAN_OPTIONS, removeEmpty: false })
  assert.equal(keepEmpty.outputText, 'Apple\n\n梨\napple')

  const noTrim = cleanTextList(' a \na', { ...DEFAULT_CLEAN_OPTIONS, trimLines: false })
  assert.equal(noTrim.outputText, ' a \na')
})

test('empty and whitespace-only input report hasInput=false and empty output', () => {
  const empty = cleanTextList('')
  assert.equal(empty.stats.hasInput, false)
  assert.equal(empty.stats.hasOutput, false)
  assert.equal(empty.outputText, '')

  const spaces = cleanTextList('   \n  \n')
  assert.equal(spaces.stats.hasInput, false)
  assert.equal(spaces.stats.hasOutput, false)
  assert.equal(spaces.outputText, '')
})

test('analytics sanitizer blocks any user text/content keys and isolates test traffic', () => {
  const sanitized = sanitizeEventPayload({
    inputLines: 5,
    outputLines: 3,
    text: 'Apple\n梨',
    input: ' Apple ',
    output: 'Apple',
    clipboard: 'secret',
  })
  assert.deepEqual(sanitized, { inputLines: 5, outputLines: 3 })
  assert.equal(detectTrafficChannel('live', { hostname: '127.0.0.1', search: '' }, false), 'test')
  assert.equal(detectTrafficChannel('preview', { hostname: 'tool.org', search: '' }, false), 'preview')
  assert.equal(
    filterProductionEvents([
      { name: 'tool_processed', timestamp: '', trafficChannel: 'test', isTestTraffic: true, payload: {} },
      { name: 'copy_succeeded', timestamp: '', trafficChannel: 'production', isTestTraffic: false, payload: {} },
    ]).length,
    1,
  )
})

test('static privacy and 404 pages ship zero JavaScript; home has readable fallback', () => {
  const { pages, resources } = buildAllToolPages(site, 'preview', {
    cssHref: '/assets/app.css',
    appScript: '/assets/app.js',
  })
  const home = pages.find((p) => p.route === '/')
  const privacy = pages.find((p) => p.route === '/privacy/')
  const notFound = pages.find((p) => p.route === '/404.html')
  assert.ok(home && privacy && notFound)
  assert.match(home.html, /<h1[^>]*>/)
  assert.match(home.html, /Apple/)
  assert.match(home.html, /梨/)
  assert.doesNotMatch(privacy.html, /<script\s+type="module"/i)
  assert.doesNotMatch(notFound.html, /<script\s+type="module"/i)
  assert.match(resources['robots.txt'], /Disallow:\s*\//)
  assert.equal(isPlaceholderDomain('https://listtidy.example'), true)

  if (existsSync(resolve('dist/index.html'))) {
    assert.match(readFileSync(resolve('dist/index.html'), 'utf8'), /content="noindex, nofollow"/)
  }
})

test('emits WebApplication free offer JSON-LD, PNG OG metadata, and mode-aware security headers', () => {
  const preview = buildAllToolPages(site, 'preview', { cssHref: '/assets/app.css', appScript: '/assets/app.js' })
  assert.match(preview.resources._headers, /X-Content-Type-Options:\s*nosniff/)
  assert.match(preview.resources._headers, /X-Robots-Tag:\s*noindex,\s*nofollow/)

  const live = buildAllToolPages(
    {
      ...site,
      environment: 'production',
      noindex: false,
      allowIndexingInProduction: true,
      site: { ...site.site, url: 'https://real-tool.org' },
    },
    'live',
    { cssHref: '/assets/app.css', appScript: '/assets/app.js' },
  )
  assert.match(live.resources._headers, /X-Content-Type-Options:\s*nosniff/)
  assert.doesNotMatch(live.resources._headers, /X-Robots-Tag:\s*noindex/)
  const liveHome = live.pages.find((p) => p.route === '/')
  assert.ok(liveHome)
  assert.match(liveHome.html, /"isAccessibleForFree":true/)
  assert.match(liveHome.html, /"price":"0"/)
  assert.match(liveHome.html, /"@type":"WebSite"/)
  assert.match(liveHome.html, /"@type":"Organization"/)
  assert.match(liveHome.html, /property="og:image" content="https:\/\/real-tool\.org\/og-card\.png"/)
  assert.match(liveHome.html, /property="og:image:width" content="1200"/)
  assert.match(liveHome.html, /property="og:image:height" content="630"/)
  assert.match(liveHome.html, /rel="apple-touch-icon"/)
  assert.match(liveHome.html, /rel="manifest"/)

  const blocked = buildAllToolPages(
    {
      ...site,
      environment: 'production',
      noindex: false,
      allowIndexingInProduction: true,
      site: { ...site.site, url: 'https://real-tool.org' },
      seo: { ...site.seo, aiCrawlers: 'block' },
    },
    'live',
    { cssHref: '/assets/app.css', appScript: '/assets/app.js' },
  )
  assert.match(blocked.resources['robots.txt'], /User-agent:\s*GPTBot[\s\S]*Disallow:\s*\//)
  const notFound = blocked.pages.find((p) => p.route === '/404.html')
  assert.ok(notFound)
  assert.match(notFound.html, /href="\/privacy\/"/)
})

test('TOOL_MESSAGES maintains exact key parity across en, zh-CN, and ja', () => {
  for (const loc of ['en', 'zh-CN', 'ja']) {
    const keys = Object.keys(TOOL_MESSAGES[loc]).sort()
    assert.deepEqual(keys, [...TOOL_MESSAGE_KEYS].sort(), `Key mismatch in TOOL_MESSAGES.${loc}`)
  }
})

test('multi-locale tool site emits literal /zh-CN/ and /ja/ folders with 0-JS privacy pages and symmetric hreflang', () => {
  const multiToolSite = {
    ...site,
    environment: 'production',
    noindex: false,
    allowIndexingInProduction: true,
    site: { url: 'https://multi-tool.org', defaultLocale: 'en', supportedLocales: ['en', 'zh-CN', 'ja'] },
    locales: {
      'zh-CN': { tool: { heroTitle: '批量整理与去重文本列表' } },
      ja: { tool: { heroTitle: 'テキストリストを整理・重複除去' } },
    },
  }
  const { pages, resources } = buildAllToolPages(multiToolSite, 'live', {
    cssHref: '/assets/app.css',
    appScript: '/assets/app.js',
  })
  const enHome = pages.find((p) => p.outputFile === 'index.html')
  const zhHome = pages.find((p) => p.outputFile === 'zh-CN/index.html')
  const jaHome = pages.find((p) => p.outputFile === 'ja/index.html')
  const zhPrivacy = pages.find((p) => p.outputFile === 'zh-CN/privacy/index.html')
  const jaPrivacy = pages.find((p) => p.outputFile === 'ja/privacy/index.html')
  assert.ok(enHome && zhHome && jaHome && zhPrivacy && jaPrivacy)

  assert.match(zhHome.html, /批量整理与去重文本列表/)
  assert.match(jaHome.html, /テキストリストを整理・重複除去/)
  assert.match(enHome.html, /hreflang="zh-CN" href="https:\/\/multi-tool\.org\/zh-CN\/"/)
  assert.match(enHome.html, /hreflang="ja" href="https:\/\/multi-tool\.org\/ja\/"/)
  assert.match(zhHome.html, /hreflang="en" href="https:\/\/multi-tool\.org\/"/)
  assert.match(jaHome.html, /property="og:locale:alternate" content="zh_CN"/)
  assert.doesNotMatch(zhPrivacy.html, /<script\s+type="module"/i)
  assert.doesNotMatch(jaPrivacy.html, /<script\s+type="module"/i)
  assert.match(resources['sitemap.xml'], /<xhtml:link rel="alternate" hreflang="ja"/)
})
