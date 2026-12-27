/**
 * [INPUT]: 主工程版本、固定的 A7s 提交与用户主目录。
 * [OUTPUT]: 提供版本、缓存目录与轻量站验收和发布核对命令。
 * [POS]: 建站和升级共享版本约束，不跟随上游分支浮动。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

export const STARTER_NAME = 'xiaoyi-starter'
export const STARTER_VERSION = '0.16.0'
export const PREVIOUS_A7S = { tag: 'v1.7.1', commit: '2ccced65ad15c97893a10dc23f6fb96a271747d0' }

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

export const SUPPORTED_TEMPLATES = new Set(['lite', 'wiki', 'tool', 'app', 'saas'])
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
  'payment:check': 'node scripts/operations.mjs payment',
  'ads:check': 'node scripts/operations.mjs ads',
  'analytics:check': 'node scripts/operations.mjs analytics',
  'launch:check': 'node scripts/check-site.mjs --mode preview --dir dist && node scripts/operations.mjs launch',
  'ux:check': 'node scripts/ux-check.mjs',
  'verify:local': ['lint','test','build','launch:check','budget:check','security:scan','ux:check'].map(name=>'pnpm run '+name).join(' && '),
  preview: 'node scripts/preview.mjs --dir dist',
  'preview:live': 'node scripts/preview.mjs --dir dist-live --mode live',
  'deploy:check': 'node scripts/check-site.mjs --mode preview --dir dist',
  'deploy:check:live': 'node scripts/check-site.mjs --mode live --dir dist-live',
  'budget:check': 'node scripts/bundle-budget.mjs',
  'security:scan': 'node .agents/skills/security-scan/scripts/scan.mjs',
  'design:use': 'node scripts/design.mjs use',
  'design:compile': 'node scripts/design.mjs compile',
  'brand:assets': 'node scripts/generate-brand-assets.mjs',
  'release:prepare': 'node scripts/release.mjs',
  'release:check': 'node scripts/release.mjs --check',
  'verify:live': 'node scripts/verify-live.mjs',
  'indexnow:init': 'node scripts/init-indexnow.mjs',
  'seo:indexnow': 'node scripts/submit-indexnow.mjs',
}
