#!/usr/bin/env node
/**
 * [INPUT]: 读取生成站配置、叠加清单与本机文件。
 * [OUTPUT]: 报告首页占位、定价、收录策略、按选配核对迁移文件、品牌资产和忽略规则的差异。
 * [POS]: SaaS 本地预检，不请求生产服务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
/**
 * Zero-network XiaoYi hygiene & GEO release checker for A7s Builder v1.8.0 Commerce sites.
 * Verifies:
 * - starter.json (generator === 'a7s-builder') and xiaoyi.overlay.json
 * - All 15 immutable A7s commerce migrations (0001..0015) exist
 * - public/og-card.png (1200x630 PNG < 1 MB), public/apple-touch-icon.png (180x180 PNG), manifest.webmanifest
 * - .gitignore covers docs/internal/, .dev.vars, .env*, and *.secrets.json
 * - Production domain hygiene & IndexNow key file parity
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const EXPECTED_MIGRATIONS = [
  '0001_identity.sql',
  '0002_billing.sql',
  '0003_dodo_portal.sql',
  '0004_account_settings.sql',
  '0005_resources.sql',
  '0006_auth_and_audit.sql',
  '0007_integrity_and_verification.sql',
  '0008_consistency_and_hardening.sql',
  '0009_admin_platform.sql',
  '0010_admin_agent_control_plane.sql',
  '0011_redeem_and_invoices.sql',
  '0012_disputes_signup_bonus_and_view_as.sql',
  '0013_read_path_indexes.sql',
  '0014_account_scoped_balance_view.sql',
  '0015_payment_settlement.sql',
]

function parsePngDimensions(filePath) {
  const buf = readFileSync(filePath)
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_MAGIC)) return null
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length,
  }
}

function isPlaceholderUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return true
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:') return true
    const host = url.hostname.toLowerCase()
    return (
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

const root = process.cwd()
const errors = []

const starterPath = resolve(root, 'starter.json')
const overlayPath = resolve(root, 'xiaoyi.overlay.json')
const sitePath = resolve(root, 'site.config.json')
const gitignorePath = resolve(root, '.gitignore')
const publicDir = resolve(root, 'public')

if (!existsSync(starterPath)) {
  errors.push('Missing starter.json (expected A7s Builder provenance).')
} else {
  const starter = JSON.parse(readFileSync(starterPath, 'utf8'))
  if (starter.generator !== 'a7s-builder') {
    errors.push(`Expected starter.json generator "a7s-builder", got "${starter.generator}".`)
  }
  if (!starter.version) {
    errors.push('starter.json missing version field.')
  }
}

let overlay = {}
if (!existsSync(overlayPath)) {
  errors.push('Missing xiaoyi.overlay.json.')
} else {
  overlay = JSON.parse(readFileSync(overlayPath, 'utf8'))
}

let site = {}
if (!existsSync(sitePath)) {
  errors.push('Missing site.config.json.')
} else {
  site = JSON.parse(readFileSync(sitePath, 'utf8'))
}

// Verify all 15 immutable A7s commerce migrations exist
const migrationsDir = resolve(root, 'commerce', 'migrations')
if (overlay.backend==='a7s-builder' && overlay.a7sModules?.length===0) {
  if (existsSync(migrationsDir)) errors.push('Unexpected Commerce migrations in base site.')
} else if (!existsSync(migrationsDir)) {
  errors.push('Missing commerce/migrations directory (expected A7s Commerce module).')
} else {
  for (const filename of EXPECTED_MIGRATIONS) {
    if (!existsSync(join(migrationsDir, filename))) {
      errors.push(`Missing A7s Commerce migration: commerce/migrations/${filename}`)
    }
  }
}

// Verify raster PNG brand assets & manifest
const ogPath = join(publicDir, 'og-card.png')
if (!existsSync(ogPath)) {
  errors.push('Missing public/og-card.png (1200x630).')
} else {
  const info = parsePngDimensions(ogPath)
  if (info?.width !== 1200 || info.height !== 630) {
    errors.push(`public/og-card.png must be 1200x630 PNG (found ${info ? `${info.width}x${info.height}` : 'invalid'}).`)
  } else if (info.bytes > 1024 * 1024) {
    errors.push(`public/og-card.png exceeds 1 MB (${info.bytes} bytes).`)
  }
}

const touchPath = join(publicDir, 'apple-touch-icon.png')
if (!existsSync(touchPath)) {
  errors.push('Missing public/apple-touch-icon.png (180x180).')
} else {
  const info = parsePngDimensions(touchPath)
  if (info?.width !== 180 || info.height !== 180) {
    errors.push(`public/apple-touch-icon.png must be 180x180 PNG (found ${info ? `${info.width}x${info.height}` : 'invalid'}).`)
  }
}

const manifestPath = join(publicDir, 'manifest.webmanifest')
if (!existsSync(manifestPath)) {
  errors.push('Missing public/manifest.webmanifest.')
} else {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (!manifest.name || !Array.isArray(manifest.icons) || manifest.icons.length === 0) {
      errors.push('public/manifest.webmanifest must define name and non-empty icons array.')
    }
  } catch {
    errors.push('public/manifest.webmanifest is not valid JSON.')
  }
}

// Verify .gitignore hygiene including docs/internal/
if (!existsSync(gitignorePath)) {
  errors.push('Missing .gitignore.')
} else {
  const gitignore = readFileSync(gitignorePath, 'utf8')
  for (const [label, pattern] of [
    ['docs/internal/', /^docs\/internal\/$/m],
    ['.dev.vars', /^\.dev\.vars\b/m],
    ['.env*', /^\.env\b|^\.env\*/m],
    ['*.secrets.json', /^\*\.secrets\.json$/m],
  ]) {
    if (!pattern.test(gitignore)) {
      errors.push(`.gitignore missing required ignore rule "${label}".`)
    }
  }
}

// Production hygiene checks
const publicSite = overlay.environment === 'production' && overlay.noindex === false && overlay.allowIndexingInProduction === true
if (site.testProtection !== !publicSite) {
  errors.push('site.config.json testProtection must match the overlay indexing policy.')
}
if (!publicSite && (site.seo?.siteUrl || overlay.indexNow?.enabled)) {
  errors.push('Protected sites require an empty seo.siteUrl and IndexNow disabled.')
}
if (publicSite) {
  const route = join(process.cwd(),'src/routes/index.tsx')
  const copy = join(process.cwd(),'src/product-home.json')
  if (!existsSync(route) || readFileSync(route,'utf8').includes('component: BuildingPlaceholder')) errors.push('Replace the placeholder homepage.')
  if (existsSync(copy) && JSON.parse(readFileSync(copy)).pricing === 'See available plans in your account.' &&
      !JSON.parse(readFileSync(copy)).demo) errors.push('Confirm product pricing in product-home.json before release.')
  if (isPlaceholderUrl(site.seo?.siteUrl)) {
    errors.push(
      `Production overlay requires a real https:// seo.siteUrl in site.config.json (got "${site.seo?.siteUrl ?? ''}").`,
    )
  }
  if (/\bLaunch Studio\b/i.test(String(site.seo?.siteName ?? ''))) {
    errors.push('Production site.config.json still contains default "Launch Studio" brand name.')
  }
}

// IndexNow key file parity when enabled
if (overlay.indexNow?.enabled === true) {
  const keys = existsSync(publicDir)
    ? readdirSync(publicDir).filter((file) => /^[0-9a-f]{32}\.txt$/i.test(file))
    : []
  if (keys.length !== 1) {
    errors.push(`IndexNow enabled requires exactly 1 <32-hex>.txt file in public/ (found ${keys.length}).`)
  } else {
    const expected = keys[0].replace(/\.txt$/i, '')
    const actual = readFileSync(join(publicDir, keys[0]), 'utf8').trim()
    if (actual !== expected) {
      errors.push(`IndexNow key file public/${keys[0]} body does not match filename.`)
    }
  }
}

if (errors.length > 0) {
  console.error(`[xiaoyi-geo-check] FAILED (${errors.length} issue${errors.length === 1 ? '' : 's'}):`)
  for (const err of errors) {
    console.error(`  - ${err}`)
  }
  process.exit(1)
}

console.log(
  `[xiaoyi-geo-check] PASSED · A7s starter.json, selected module migrations, indexing policy, PNG brand assets, .gitignore & IndexNow policy verified.`,
)
