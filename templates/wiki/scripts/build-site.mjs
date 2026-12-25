#!/usr/bin/env node
/**
 * Static site generator for the Wiki template.
 * Compiles Markdown articles, bidirectional wikilinks, backlinks, TOC,
 * search-index.json, RSS 2.0, sitemap.xml, robots.txt, llms.txt, and _headers.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { loadWikiContent } from '../src/lib/wiki-loader.ts'
import { buildAllWikiPages } from '../src/render/pages.ts'

const live = process.argv.includes('--live')
const mode = live ? 'live' : 'preview'
const outDir = resolve(process.cwd(), live ? 'dist-live' : 'dist')
const manifestPath = join(outDir, '.vite', 'manifest.json')

if (!existsSync(manifestPath)) {
  console.error(`[build-site] Vite manifest not found at ${manifestPath}`)
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))

const cssEntry = manifest['src/styles/wiki.css']
const searchEntry = manifest['src/client/wiki-search.ts']

if (!cssEntry?.file) {
  console.error('[build-site] Missing wiki CSS asset in Vite manifest.')
  process.exit(1)
}

const wikiData = loadWikiContent(
  resolve('content'),
  site.site.defaultLocale,
  site.site.supportedLocales,
)
const { pages, resources } = buildAllWikiPages(site, wikiData, mode, {
  cssHref: `/${cssEntry.file}`,
  searchScript: searchEntry?.file ? `/${searchEntry.file}` : undefined,
})

for (const page of pages) {
  const dest = join(outDir, page.outputFile)
  mkdirSync(dirname(dest), { recursive: true })
  writeFileSync(dest, page.html, 'utf8')
}

for (const [filename, content] of Object.entries(resources)) {
  const dest = join(outDir, filename)
  mkdirSync(dirname(dest), { recursive: true })
  if (filename === '_headers' && existsSync(dest)) {
    const existing = readFileSync(dest, 'utf8')
    writeFileSync(dest, `${content}\n${existing}`, 'utf8')
  } else {
    writeFileSync(dest, content, 'utf8')
  }
}

console.log(
  `[build-site] Generated ${pages.length} static wiki HTML pages (${mode}) into ${live ? 'dist-live' : 'dist'}`,
)
