#!/usr/bin/env node
/**
 * Generate a unique 32-hex IndexNow verification key file under public/.
 * Refuses preview, noindex, or placeholder-domain sites unless --force is passed.
 * Reuses an existing valid key instead of silently rotating it.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const force = process.argv.includes('--force')
const sitePath = resolve(process.cwd(), 'site.config.json')
const publicDir = resolve(process.cwd(), 'public')

function isNonPublicUrl(raw) {
  if (!raw) return true
  try {
    const parsed = new URL(raw)
    const host = parsed.hostname.toLowerCase()
    return (
      parsed.protocol !== 'https:' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'example.com' ||
      host === 'example.org' ||
      host === 'example.net' ||
      host === 'your-domain.com' ||
      host.endsWith('.example') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost') ||
      host.endsWith('.invalid')
    )
  } catch {
    return true
  }
}

if (!force && existsSync(sitePath)) {
  const site = JSON.parse(readFileSync(sitePath, 'utf8'))
  if (site.environment !== 'production' || site.noindex === true || site.allowIndexingInProduction === false) {
    console.error(
      '[indexnow] Refused: site is preview, private, or noindex. Switch site.config.json to production with noindex: false (or pass --force for testing).',
    )
    process.exit(1)
  }
  if (isNonPublicUrl(site.site?.url)) {
    console.error(
      `[indexnow] Refused: placeholder or non-HTTPS domain "${site.site?.url ?? ''}". Set a real https:// production domain first (or pass --force).`,
    )
    process.exit(1)
  }
}

mkdirSync(publicDir, { recursive: true })

const existing = readdirSync(publicDir).filter((file) => /^[0-9a-f]{32}\.txt$/i.test(file))
if (existing.length > 1) {
  console.error(`[indexnow] Found multiple key files in public/: ${existing.join(', ')}. Keep only one.`)
  process.exit(1)
}
if (existing.length === 1) {
  const expected = existing[0].replace(/\.txt$/i, '')
  const content = readFileSync(join(publicDir, existing[0]), 'utf8').trim()
  if (content !== expected) {
    console.error(`[indexnow] Existing key file public/${existing[0]} content mismatch.`)
    process.exit(1)
  }
  console.log(`[indexnow] Keeping existing key file: public/${existing[0]}`)
  process.exit(0)
}

const key = randomBytes(16).toString('hex')
const dest = join(publicDir, `${key}.txt`)
writeFileSync(dest, key, { flag: 'wx', encoding: 'utf8' })
console.log(`[indexnow] Created unique key file: public/${key}.txt`)
