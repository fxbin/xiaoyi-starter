#!/usr/bin/env node
/**
 * Generate a unique 32-hex IndexNow verification key file under public/.
 * Reuses an existing valid key instead of silently rotating it.
 */
import { randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const publicDir = resolve(process.cwd(), 'public')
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
