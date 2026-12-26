/**
 * [INPUT]: 固定 A7s 提交、GitHub 正式发布或本地 Git 对象。
 * [OUTPUT]: 核对标签提交，列出受影响文件、站点类型与迁移风险。
 * [POS]: 只读取发行信息和目录树，不执行候选版本脚本。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_A7S_CACHE_DIR, PREVIOUS_A7S, UPSTREAM_A7S } from './constants.mjs'

export function git(dir, ...args) {
  return execFileSync('git', ['--no-optional-locks', '-C', dir, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000,
    maxBuffer: 16 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trimEnd()
}

export function version(tag) {
  if (!/^v?(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})$/.test(tag)) {
    throw new Error('请提供正式版本号，如 v1.8.0')
  }
  return String(tag).replace(/^v/, '')
}

export function compare(a, b) {
  const x = version(a).split('.').map(Number)
  const y = version(b).split('.').map(Number)
  return Math.sign(x[0] - y[0] || x[1] - y[1] || x[2] - y[2])
}

export function releaseRef(tag) {
  const name = 'v' + version(tag)
  const ref = 'refs/tags/' + name
  const lines = git(import.meta.dirname, 'ls-remote', '--tags', UPSTREAM_A7S.repo, ref, ref + '^{}')
  const refs = new Map(lines.split('\n').map(line => line.split('\t').reverse()))
  const commit = refs.get(ref + '^{}') ?? refs.get(ref)
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('官方仓库没有可核对的发行标签 ' + name)
  return { tag: name, commit }
}

export function releaseStatus(latest) {
  const delta = compare(latest.tag, UPSTREAM_A7S.tag)
  let status = 'current'
  if (delta > 0) status = 'available'
  else if (delta < 0) status = 'behind-pin'
  else if (latest.commit !== UPSTREAM_A7S.commit) status = 'tag-mismatch'
  return { status, pinned: { tag: UPSTREAM_A7S.tag, commit: UPSTREAM_A7S.commit }, latest }
}

export function checkRelease() {
  const raw = execFileSync('curl', ['-q', '--fail', '--silent', '--show-error', '--max-time', '25',
    '--retry', '1', '--proto', '=https', 'https://api.github.com/repos/A7s-AI/a7s-builder/releases/latest'],
  { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] })
  const data = JSON.parse(raw)
  if (data.draft !== false || data.prerelease !== false) throw new Error('未取得正式发布')
  const latest = releaseRef(data.tag_name)
  return releaseStatus({ ...latest, url: UPSTREAM_A7S.repo + '/releases/tag/' + latest.tag, published: data.published_at })
}

export function resolveRelease(tag) {
  const name = 'v' + version(tag)
  const known = [PREVIOUS_A7S, UPSTREAM_A7S].find(v => v.tag === name)
  return known ? { tag: name, commit: known.commit } : releaseRef(name)
}

export function classify(paths) {
  const rules = {
    migrations: /(^|\/)migrations\/.*\.sql$/i,
    payments: /payment|billing|ledger|checkout|refund|dispute|settlement|webhook|waffo|stripe|dodo/i,
    identity: /auth|permission|session|rbac|identity|security|admin/i,
    bridge: /^scripts\/|package\.json$|lock\.yaml$|cloudflare|vite\.config|e2e-commerce|site\.config/i,
    static: /design|tokens|style|fonts|asset-headers|dev-ports|security-scan|components\/ui|seo\./i,
  }
  const groups = Object.fromEntries(Object.entries(rules).map(([name, re]) => [name, paths.filter(p => re.test(p))]))
  const critical = groups.migrations.length + groups.identity.length + groups.payments.length
  let advice = '按需求选取改动'
  if (groups.bridge.length) advice = '优先验证生成、构建与升级接口'
  if (critical) advice = '优先复核数据、权限或交易影响，暂缓生产升级'
  if (!paths.length) advice = '没有文件差异'
  return { groups, advice }
}

export function releaseDiff(from, to, source = DEFAULT_A7S_CACHE_DIR) {
  let repo = source
  let temp
  const has = (sha) => {
    try { return existsSync(repo) && git(repo, 'rev-parse', '--verify', sha + '^{commit}') === sha }
    catch { return false }
  }
  try {
    if (!has(from.commit) || !has(to.commit)) {
      temp = mkdtempSync(join(tmpdir(), 'xy-diff-'))
      repo = temp
      git(repo, 'init', '--bare', '-q')
      git(repo, 'fetch', '--quiet', '--no-tags', '--depth=1', '--filter=blob:none', UPSTREAM_A7S.repo, from.commit, to.commit)
    }
    const paths = git(repo, 'diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-only',
      '-z', from.commit, to.commit, '--').split('\0').filter(Boolean)
    return { from, to, count: paths.length, paths, ...classify(paths),
      compareUrl: UPSTREAM_A7S.repo + '/compare/' + from.commit + '...' + to.commit }
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true })
  }
}
