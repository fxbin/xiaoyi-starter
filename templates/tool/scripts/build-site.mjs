#!/usr/bin/env node
/**
 * [INPUT]: Vite 清单、配置和站型预渲染函数。
 * [OUTPUT]: 独立页面、静态资源与索引文件。
 * [POS]: 文本工具、图片工具和 App 共用构建入口。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 * Static build emitter for the Tool template.
 * - `/` ships pre-rendered HTML fallback + React interactive workbench
 * - `/privacy/` and `/404.html` ship ZERO JavaScript
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildAllToolPages } from '../src/render/static-pages.ts'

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

const { pages, resources } = buildAllToolPages(site, mode, {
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
  `[build-site] Generated ${pages.length} static HTML pages (${mode}) into ${live ? 'dist-live' : 'dist'}`,
)
