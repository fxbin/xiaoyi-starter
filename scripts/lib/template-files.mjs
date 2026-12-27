/**
 * [INPUT]: 读取静态模板与 SaaS 叠加目录、路径与文件内容。
 * [OUTPUT]: 提供版本核对脚本、商业文件与迁移清单、叠加文件、目录判断和基线摘要。
 * [POS]: 建站与站点同步共用一份排除规则，排除内部资料、数据库和凭证。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import { isAbsolute, join, posix, relative, sep } from 'node:path'

export function isInsideDir(candidate, parent) {
  const rel = relative(parent, candidate)
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}

const ALLOWED_DOT_DIRS = new Set(['.agents', '.github'])
export const UNMANAGED_SHARED_FILES = new Set(['src/styles/design-tokens.css'])

export function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

export async function listTemplateFiles(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true })
  const results = []
  for (const entry of entries) {
    const rel = prefix ? posix.join(prefix, entry.name) : entry.name
    if (
      /(?:^|[\\/])docs[\\/]internal(?:[\\/]|$)/i.test(rel) ||
      /\.(?:secrets\.json|pem|p12|pfx|key|(?:sqlite3?|db)(?:-wal|-shm|-journal)?)$/i.test(entry.name) ||
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'dist-live' ||
      entry.name === '.DS_Store' ||
      entry.name === '.git' ||
      entry.name === 'AGENTS.md' ||
      (entry.isDirectory() && entry.name.startsWith('.') && !ALLOWED_DOT_DIRS.has(entry.name)) ||
      /^\.(?:env|dev\.vars)/i.test(entry.name)
    ) {
      continue
    }
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...(await listTemplateFiles(full, rel)))
    } else if (entry.isFile()) {
      results.push({ rel, full })
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel))
}

// 只有逐文件复制的资源能快进。站点配置、商户、密钥、品牌和上游测试保留人工复核。
export const overlayPaths = [
  'src/styles/motion.css',
  'scripts/submit-indexnow-core.mjs',
  'scripts/xiaoyi-indexnow.mjs',
  'scripts/xiaoyi-verify-live.mjs',
  'scripts/live-policy.mjs',
  'scripts/xiaoyi-geo-check.mjs',
  'docs/xiaoyi-saas-guide.md',
  'docs/ui-system.md',
  'docs/ui-patterns.json',
  'docs/new-site-intake.md',
]

export function overlayFiles(root) {
  return overlayPaths.map((rel) => {
    const source = rel.includes('xiaoyi-') ? 'templates/saas-overlay' : 'templates/shared'
    return { rel, full: join(root, rel === 'docs/new-site-intake.md' ? '' : source, rel) }
  })
}

// 生成与同步只认同一份启用清单。数据库迁移和密钥示例留给站主复核。
export async function commercialFiles(root, site) {
  const modules = []
  const provider = site.features?.payments && site.payments?.provider
  if (provider) modules.push('payments')
  if (site.template === 'tool' && provider === 'waffo') modules.push('one-time')
  if (site.features?.ads && site.ads) modules.push('ads')
  const files = []
  for (const name of modules) {
    for (const file of await listTemplateFiles(join(root, 'templates', name))) {
      if (provider !== 'waffo' && ['scripts/setup-waffo.mjs', 'src/lib/payments/waffo.ts'].includes(file.rel)) continue
      files.push({ ...file, module: name, manual: file.rel.startsWith('migrations/') })
    }
  }
  return { modules, files }
}
