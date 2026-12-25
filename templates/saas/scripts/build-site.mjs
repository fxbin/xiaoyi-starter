#!/usr/bin/env node
/**
 * Static build emitter for the SaaS template.
 * - /, /pricing/, /privacy/, /terms/, and /404.html ship ZERO JavaScript.
 * - /login/ and /app/ load the compiled React 19 + Base UI workspace bundle and stay noindex.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildAllSaasPages } from '../src/render/static-pages.ts'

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

const appEntry = manifest['src/main.tsx']
if (!appEntry?.file || !appEntry.css?.length) {
  console.error('[build-site] Missing app JS or CSS asset in Vite manifest.')
  process.exit(1)
}

const { pages, resources } = buildAllSaasPages(site, mode, {
  cssHref: `/${appEntry.css[0]}`,
  appScript: `/${appEntry.file}`,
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
  `[build-site] Generated ${pages.length} static SaaS HTML pages (${mode}) into ${live ? 'dist-live' : 'dist'}`,
)
