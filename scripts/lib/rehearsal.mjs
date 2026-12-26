/**
 * [INPUT]: 受管文件清单、两个固定提交、官方升级工具、临时 Commerce 站与本地 D1。
 * [OUTPUT]: 报告旧站升级、版本和迁移核对、新站构建、叠加层合并项。
 * [POS]: 只操作自己生成的临时站，不接受现有站路径和远程数据库参数。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { DEFAULT_A7S_CACHE_DIR, UPSTREAM_A7S } from './constants.mjs'
import { git, version, compare } from './releases.mjs'
import { planOrCreateA7sSaasSite } from './a7s-saas.mjs'
import { validateAndNormalizeConfig } from './config-schema.mjs'
import { syncOrPlanSite } from './sync.mjs'
import { overlayPaths, sha256Hex } from './template-files.mjs'

const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
function checkout(base, name, release, source) {
  const dir = join(base, name)
  if (existsSync(source)) {
    git(base, 'clone', '-q', '--no-checkout', '--local', '--no-hardlinks', resolve(source), dir)
    git(dir, 'remote', 'set-url', 'origin', UPSTREAM_A7S.repo)
  } else {
    git(base, 'clone', '-q', '--filter=blob:none', '--no-checkout', '--no-tags', UPSTREAM_A7S.repo, dir)
  }
  try { git(dir, 'rev-parse', '--verify', release.commit + '^{commit}') }
  catch { git(dir, 'fetch', '--no-tags', 'origin', release.commit) }
  git(dir, 'checkout', '-q', '--detach', release.commit)
  assert.equal(git(dir, 'rev-parse', 'HEAD'), release.commit)
  assert.equal(json(join(dir, 'package.json')).version, version(release.tag))
  return dir
}

function migrations(site) {
  const dir = join(site, 'commerce/migrations')
  return readdirSync(dir).filter(name => name.endsWith('.sql')).sort()
    .map(name => [name, sha256Hex(readFileSync(join(dir, name)))])
}

export function checkDatabase(report) {
  assert.equal(report.location, 'local')
  assert.equal(report.mode, 'test')
  assert.match(report.origin, /^http:\/\/127\.0\.0\.1:\d+$/)
  assert.ok(report.histories.some(item => item.table === 'd1_migrations' && item.applied.length))
  return report.histories.flatMap(item => item.pending)
}

export function checkFreshOverlay(plan) {
  assert.equal(plan.layer, 'overlay')
  assert.equal(plan.mode, 'plan')
  assert.equal(plan.legacy, false, '新站缺少叠加层基线')
  assert.deepEqual([...plan.unchangedPaths].sort(), [...overlayPaths].sort(), '新站叠加文件与清单不一致')
  for (const key of ['baselineUpdates','fastForward','conflict','localModified','removedInTemplate','applied']) {
    assert.deepEqual(plan[key], [], '新站叠加层存在差异 ' + key)
  }
  return plan.unchangedPaths
}

export async function rehearse({ from, to, source = DEFAULT_A7S_CACHE_DIR, mock = false }) {
  if (compare(from.tag, to.tag) >= 0) throw new Error('必须从较早版本向更新的正式版演练')
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'xiaoyi-upgrade-')))
  const home = join(base, 'home')
  mkdirSync(home)
  const isolatedBrowsers=join(homedir(),'.cache','xiaoyi-starter','ms-playwright')
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: base, CI: '1',
    COREPACK_HOME: process.env.COREPACK_HOME || join(homedir(), '.cache/node/corepack'),
    PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ||
      (existsSync(isolatedBrowsers) ? isolatedBrowsers :
        join(homedir(), process.platform === 'darwin' ? 'Library/Caches' : '.cache', 'ms-playwright')),
  }
  const run = (cwd, cmd, ...args) => {
    const result = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout: 420000, maxBuffer: 32 * 1024 * 1024 })
    if (result.status !== 0) {
      const lines=[result.error?.message,result.stderr,result.stdout].filter(Boolean).join('\n').split('\n')
      const reason=lines.find(line=>/Error:|Executable doesn't exist|ENOENT/.test(line))
      if(mock && lines.some(line=>line.includes('Executable doesn') || (line.includes('chromium') && line.includes('ENOENT')))) {
        throw new Error('缺少匹配的 Chromium。请按 docs/maintenance.md 的模拟交易环境说明安装，或设置 PLAYWRIGHT_BROWSERS_PATH。')
      }
      const detail=(reason ? reason.slice(0,350)+'\n':'') + lines.join('\n').slice(-700)
      throw new Error(([cmd, ...args].join(' ')+' 失败\n'+detail).replaceAll(base,'<临时目录>'))
    }
    return result.stdout
  }
  const install = (cwd) => {
    const store = spawnSync('pnpm', ['store', 'path'], { cwd, encoding: 'utf8', timeout: 20000 })
    const args = store.status === 0 ? ['--store-dir', resolve(store.stdout.trim(), '..')] : []
    run(cwd, 'pnpm', 'install', '--frozen-lockfile', '--prefer-offline', ...args)
  }
  const stage = text => console.error('[verify] ' + text)
  try {
    stage('准备隔离检出 ' + from.tag + ' → ' + to.tag)
    const next = checkout(base, 'next', to, source)
    const old = checkout(base, 'old', from, next)
    const site = join(base, 'previous-site')
    const fresh = join(base, 'fresh-site')
    const upgrade = (path, ...args) => JSON.parse(run(path, process.execPath,
      join(next, 'scripts/upgrade.mjs'), '--target', path, ...args, '--json'))
    stage('初始化旧站和独立本地测试库')
    run(old, process.execPath, 'scripts/create.mjs', '--target', site, '--name', 'proof-site', '--modules', 'commerce')
    assert.equal(json(join(site, 'starter.json')).source, from.commit)
    const owner = readFileSync(join(site, 'src/routes/index.tsx'))
    const before = migrations(site)
    install(site)
    run(site, process.execPath, 'commerce/local.mjs', '--migrate-only')
    stage('执行官方预演并核对旧迁移')
    const plan = upgrade(site, '--plan')
    assert.equal(plan.fromVersion, version(from.tag))
    assert.equal(plan.toVersion, version(to.tag))
    assert.deepEqual(plan.conflicts, [])
    assert.deepEqual(plan.needsAgentMerge, [], '旧站需要手工合并，停止自动演练')
    const expected = migrations(join(next, 'modules/commerce'))
    assert.deepEqual(expected.slice(0, before.length), before, '历史迁移文件不再匹配')
    const applied = upgrade(site, '--apply-safe')
    assert.deepEqual(applied.needsAgentMerge, [])
    assert.deepEqual(migrations(site), expected)
    assert.deepEqual(readFileSync(join(site, 'src/routes/index.tsx')), owner)
    install(join(next, 'template'))
    install(site)
    stage('核对本地 D1 并验证迁移后的版本和类型')
    const preview = upgrade(site, '--migrate', '--local')
    const pending = checkDatabase(preview)
    const migrated = upgrade(site, '--migrate', '--local', '--yes')
    const checked = upgrade(site, '--verify', '--local')
    for (const result of [migrated, checked]) {
      assert.equal(result.database, preview.database)
      assert.equal(result.origin, preview.origin)
      checkDatabase(result)
    }
    assert.deepEqual(checkDatabase(checked), [])
    assert.equal(checked.verified, true)
    assert.equal(checked.status, 'complete')
    assert.equal(checked.version, version(to.tag))
    assert.equal(json(join(site, 'starter.json')).source, to.commit)
    run(site, 'pnpm', 'run', 'build')
    stage('生成 XiaoYi 新站，验证叠加层和上游兼容性')
    const config = validateAndNormalizeConfig(json(resolve(import.meta.dirname, '../../examples/saas-app.json')), 'saas')
    await planOrCreateA7sSaasSite({ ...config, targetPath: fresh, a7sSource: next, release: { ...UPSTREAM_A7S, ...to } })
    assert.deepEqual(migrations(fresh), expected)
    assert.equal(json(join(fresh, 'starter.json')).source, to.commit)
    const sync = await syncOrPlanSite({ targetPath: fresh, overlay: true })
    const verifiedOverlay = checkFreshOverlay(sync)
    const overlayPlan = upgrade(fresh, '--plan')
    assert.deepEqual(overlayPlan.conflicts, [])
    const manual = overlayPlan.needsAgentMerge.map(item => typeof item === 'string' ? item : item.path ?? item.file)
    install(fresh)
    const tests = ['typecheck', 'security:scan', 'xiaoyi:check', 'test:core', 'build']
    if (mock) tests.push('test:e2e:commerce:mock')
    for (const script of tests) {
      stage(script)
      run(fresh, 'pnpm', 'run', script)
    }
    return { from, to, upgrade: checked.status, safeFiles: applied.written.length, ownerPreserved: true,
      localD1: { previous: before.length, current: expected.length, pendingBefore: pending, pendingAfter: [] },
      tests, verifiedOverlay, overlayManualMerge: manual, readyForAutomaticPromotion: false,
      recommendation: manual.length ? '演练通过，升级前仍须复核手工合并项' : '演练通过，等待人工决定是否更新锁定版本' }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}
