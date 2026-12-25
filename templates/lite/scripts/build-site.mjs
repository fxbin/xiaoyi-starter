#!/usr/bin/env node
/**
 * Static site generator for the Lite directory template.
 * Reads Vite build manifest, emits all HTML routes with strict per-page script budgets:
 * - `/` loads lightweight directory.js
 * - `/skills/<slug>/` loads minimal detail.js
 * - `/categories/*`, `/about/`, `/privacy/`, `/404.html` ship ZERO JavaScript.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildAllLitePages } from '../src/render/pages.ts'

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
const dataset = JSON.parse(readFileSync(resolve('src/data/items.json'), 'utf8'))

const cssEntry = manifest['src/styles/lite.css']
const dirEntry = manifest['src/client/directory.ts']
const detailEntry = manifest['src/client/detail.ts']

if (!cssEntry?.file) {
  console.error('[build-site] Missing CSS asset in Vite manifest.')
  process.exit(1)
}

const { pages, resources } = buildAllLitePages(site, dataset, mode, {
  cssHref: `/${cssEntry.file}`,
  directoryScript: dirEntry?.file ? `/${dirEntry.file}` : undefined,
  detailScript: detailEntry?.file ? `/${detailEntry.file}` : undefined,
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
  `[build-site] Generated ${pages.length} static HTML pages (${mode}) into ${live ? 'dist-live' : 'dist'}`,
)
