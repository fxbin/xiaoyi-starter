import { homedir } from 'node:os'
import { join } from 'node:path'

export const STARTER_NAME = 'xiaoyi-starter'
export const STARTER_VERSION = '0.9.0'

export const UPSTREAM_A7S = {
  repo: 'https://github.com/A7s-AI/a7s-builder',
  tag: 'v1.8.0',
  commit: '88de6702858e4d7497622851ee4fbb059d715b75',
  baselineCommit: 'ddb68a8481de28420d6924ce92cbcd31a6006758',
  mode: 'trimmed-core',
}

export const A7S_ALLOWED_MODULES = new Set([
  'commerce',
  'marketing',
  'sandbox',
  'credit-packs',
  'media',
  'image',
  'video',
  'tts',
  'agent-api',
  'a7s',
])

export const DEFAULT_A7S_CACHE_DIR = join(
  homedir(),
  '.cache',
  'xiaoyi-starter',
  `a7s-builder-${UPSTREAM_A7S.commit.slice(0, 12)}`,
)

export const SUPPORTED_TEMPLATES = new Set(['lite', 'wiki', 'tool', 'saas'])
export const SUPPORTED_PRESETS = new Set([
  'vercel',
  'apple',
  'claude',
  'airbnb',
  'supabase',
  'wise',
  'ibm',
  'clickhouse',
  'posthog',
  'resend',
  'editorial-paper',
  'design-md',
  'designbookmark',
])
export const SUPPORTED_THEME_MODES = new Set(['light', 'dark', 'system'])
export const SUPPORTED_ENVIRONMENTS = new Set(['preview', 'production'])

export const REQUIRED_SITE_SCRIPTS = {
  preview: 'node scripts/preview.mjs --dir dist',
  'preview:live': 'node scripts/preview.mjs --dir dist-live --mode live',
  'deploy:check': 'node scripts/check-site.mjs --mode preview --dir dist',
  'deploy:check:live': 'node scripts/check-site.mjs --mode live --dir dist-live',
  'budget:check': 'node scripts/bundle-budget.mjs',
  'security:scan': 'node .agents/skills/security-scan/scripts/scan.mjs',
  'design:use': 'node scripts/design.mjs use',
  'design:compile': 'node scripts/design.mjs compile',
  'brand:assets': 'node scripts/generate-brand-assets.mjs',
  'verify:live': 'node scripts/verify-live.mjs',
  'indexnow:init': 'node scripts/init-indexnow.mjs',
  'seo:indexnow': 'node scripts/submit-indexnow.mjs',
}
