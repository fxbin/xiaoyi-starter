#!/usr/bin/env node
/**
 * [INPUT]: Vite 资源清单、站点配置、六份示例的目录数据。
 * [OUTPUT]: 八语模板、专题和订阅源，记录预览指纹。
 * [POS]: 连接静态渲染器、部署文件和本地浏览器检查。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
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
