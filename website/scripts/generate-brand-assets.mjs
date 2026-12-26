#!/usr/bin/env node
/**
 * Regenerate public brand assets (favicon.svg, og-card.svg, og-card.png,
 * apple-touch-icon.png, manifest.webmanifest) offline from site.config.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { generateBrandAssets } from './brand-assets.mjs'

const sitePath = resolve(process.cwd(), 'site.config.json')
const publicDir = resolve(process.cwd(), 'public')
const site = JSON.parse(readFileSync(sitePath, 'utf8'))

const assets = generateBrandAssets(site)
mkdirSync(publicDir, { recursive: true })
for (const [filename, content] of Object.entries(assets)) {
  writeFileSync(join(publicDir, filename), content)
}

console.log(
  `[brand:assets] Generated ${Object.keys(assets).length} assets in public/ (og-card.png ${assets['og-card.png'].length} bytes, apple-touch-icon.png ${assets['apple-touch-icon.png'].length} bytes)`,
)
