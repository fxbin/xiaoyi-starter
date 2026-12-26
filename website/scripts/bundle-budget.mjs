#!/usr/bin/env node
/**
 * Client-side static closure bundle budget checker (adapted from A7s Builder v1.8.0 bundle-budget.mjs).
 * Zero cf-bin dependency: reads Vite .vite/manifest.json directly for static Lite & Tool sites.
 *
 * Usage:
 *   pnpm budget:check
 *   node scripts/bundle-budget.mjs --dir dist-live --max-kb 35
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

function getArg(name, fallback) {
  const idx = process.argv.indexOf(name)
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  const eq = process.argv.find((arg) => arg.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  return fallback
}

const outDir = resolve(process.cwd(), getArg('--dir', 'dist'))
const manifestPath = join(outDir, '.vite', 'manifest.json')
const sitePath = resolve(process.cwd(), 'site.config.json')
const site = existsSync(sitePath) ? JSON.parse(readFileSync(sitePath, 'utf8')) : {}
const defaultMaxKb = site.template === 'lite' || site.template === 'wiki' ? 35 : 140
const maxBytes = (Number(getArg('--max-kb', String(process.env.BUNDLE_HOME_GZIP_KB ?? defaultMaxKb))) || defaultMaxKb) * 1024

if (!existsSync(manifestPath) || !statSync(manifestPath).isFile()) {
  console.error(`[budget-check] Missing Vite manifest: ${manifestPath}. Run pnpm build first.`)
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

function collectClosure(startKeys) {
  const visited = new Set()
  const queue = [...startKeys]
  while (queue.length > 0) {
    const key = queue.shift()
    if (!key || visited.has(key) || !manifest[key]) continue
    visited.add(key)
    const entry = manifest[key]
    for (const dep of Array.isArray(entry.imports) ? entry.imports : []) {
      if (!visited.has(dep) && manifest[dep]) queue.push(dep)
    }
  }
  return [...visited].sort()
}

function gzipSizeOf(relFile) {
  const abs = join(outDir, relFile)
  if (!existsSync(abs) || !statSync(abs).isFile()) return 0
  return gzipSync(readFileSync(abs), { level: 9 }).byteLength
}

const entryKeys =
  site.template === 'lite'
    ? ['src/styles/lite.css', 'src/client/directory.ts'].filter((k) => manifest[k])
    : site.template === 'wiki'
      ? ['src/styles/wiki.css', 'src/client/wiki-search.ts'].filter((k) => manifest[k])
      : Object.keys(manifest).filter((k) => manifest[k]?.isEntry)

if (entryKeys.length === 0) {
  console.error('[budget-check] No entry chunks found in manifest.')
  process.exit(1)
}

const closureKeys = collectClosure(entryKeys)
const measuredFiles = new Set()
const details = []
let totalGzipBytes = 0

for (const key of closureKeys) {
  const entry = manifest[key]
  if (typeof entry.file === 'string' && !measuredFiles.has(entry.file)) {
    measuredFiles.add(entry.file)
    const bytes = gzipSizeOf(entry.file)
    totalGzipBytes += bytes
    details.push({ file: entry.file, gzipBytes: bytes })
  }
  for (const cssFile of Array.isArray(entry.css) ? entry.css : []) {
    if (measuredFiles.has(cssFile)) continue
    measuredFiles.add(cssFile)
    const bytes = gzipSizeOf(cssFile)
    totalGzipBytes += bytes
    details.push({ file: cssFile, gzipBytes: bytes })
  }
}

for (const item of details) {
  console.log(`  - ${item.file}: ${(item.gzipBytes / 1024).toFixed(2)} KB gzip`)
}
console.log(
  `[budget-check] Home static closure: ${(totalGzipBytes / 1024).toFixed(2)} KB gzip across ${details.length} files (budget: ${(maxBytes / 1024).toFixed(0)} KB)`,
)

if (totalGzipBytes > maxBytes) {
  console.error(
    `[budget-check] FAILED: ${totalGzipBytes} B exceeds budget ${maxBytes} B (${(maxBytes / 1024).toFixed(0)} KB).`,
  )
  process.exit(1)
}

console.log('[budget-check] PASSED')
