/**
 * [INPUT]: 临时站点、隔离缓存与四种静态依赖组合。
 * [OUTPUT]: 检查模板资料隔离、依赖冻结、目标路径、同步语义与冷缓存预演。
 * [POS]: 用临时目录复现首次建站及跨站同步边界。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { planOrCreateSite } from '../lib/generator.mjs'
import { listTemplateFiles } from '../lib/template-files.mjs'
import { syncOrPlanSite } from '../lib/sync.mjs'

const root = resolve(import.meta.dirname, '../..')
const config = (name) => join(root, 'examples', name + '.json')

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'xy-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('SaaS 首次预演不克隆、不写缓存、不把局部结果当成完整预演', (t) => {
  const home = scratch(t)
  const target = join(home, 'preview')
  const result = execFileSync(process.execPath, [
    join(root, 'scripts/create-site.mjs'), '--template', 'saas',
    '--target', target, '--config', config('saas-app'), '--plan',
  ], { env: { ...process.env, HOME: home, XIAOYI_A7S_SOURCE: '', GIT_ALLOW_PROTOCOL: 'file' }, stdio: 'pipe' })
  const plan = JSON.parse(result)
  assert.equal(plan.planScope, 'overlay-only')
  assert.equal(plan.a7sPlan, null)
  assert.equal(existsSync(join(home, '.cache/xiaoyi-starter')), false)
  assert.equal(existsSync(target), false)
})

test('生成站带匹配的锁文件，离线冻结检查覆盖全部依赖组合', async (t) => {
  const base = scratch(t)
  for (const [template, name] of [['lite', 'directory'], ['wiki', 'wiki'], ['tool', 'text-tool']]) {
    for (const withPayments of [null, 'waffo', 'dodo']) {
      const targetPath = join(base, template + '-' + (withPayments ?? 'free'))
      await planOrCreateSite({ template, configPath: config(name), targetPath, withPayments, sampleOnly: true })
      const lock = join(targetPath, 'pnpm-lock.yaml')
      const before = readFileSync(lock)
      execFileSync('pnpm', ['install', '--lockfile-only', '--frozen-lockfile', '--offline', '--ignore-scripts'], {
        cwd: targetPath, stdio: 'pipe',
      })
      assert.deepEqual(readFileSync(lock), before)
    }
  }
})

test('四个模板在写入前拒绝父目录指向母工程的目标', async (t) => {
  const base = scratch(t)
  symlinkSync(root, join(base, 'alias'), 'dir')
  for (const [template, name] of [['lite', 'directory'], ['wiki', 'wiki'], ['tool', 'text-tool'], ['saas', 'saas-app']]) {
    await assert.rejects(planOrCreateSite({
      template, configPath: config(name), targetPath: join(base, 'alias', 'nested', 'site'), plan: true,
    }), /inside the starter/)
  }
})

test('同步保留本地删除，拒绝无归属清单、文件链接和父目录链接', async (t) => {
  const base = scratch(t)
  const targetPath = join(base, 'site')
  const apply = () => syncOrPlanSite({ targetPath, apply: true })
  await planOrCreateSite({ template: 'tool', configPath: config('text-tool'), targetPath })
  const rel = 'scripts/dev-ports.mjs'
  const dest = join(targetPath, rel)
  rmSync(dest)
  const report = await apply()
  assert.equal(report.summary.applied, 0)
  assert.equal(report.localModified[0].path, rel)
  assert.equal(existsSync(dest), false)
  const marker = join(targetPath, 'starter.json')
  const initial = JSON.parse(readFileSync(marker))
  writeFileSync(marker, JSON.stringify({ ...initial, generator: 'other' }))
  await assert.rejects(apply(), /XiaoYi static/)
  writeFileSync(marker, JSON.stringify(initial))
  const external = join(base, 'outside')
  mkdirSync(external)
  const other = join(external, 'dev-ports.mjs')
  writeFileSync(other, 'keep')
  symlinkSync(other, dest)
  await assert.rejects(apply(), /Unsafe sync file/)
  rmSync(join(targetPath, 'scripts'), { recursive: true })
  symlinkSync(external, join(targetPath, 'scripts'), 'dir')
  await assert.rejects(apply(), /Unsafe sync directory/)
  assert.equal(readFileSync(other, 'utf8'), 'keep')
})

test('模板预演与实际生成均排除内部资料、凭证和数据库', async t => {
  const dir = scratch(t)
  const repo = join(dir, 'fixture')
  const target = join(dir, 'site')
  mkdirSync(repo)
  for (const folder of ['scripts','templates']) {
    cpSync(join(root,folder),join(repo,folder),{recursive:true,filter:path=>!/[\\/]docs[\\/]internal$/i.test(path)})
  }
  symlinkSync(join(root,'node_modules'),join(repo,'node_modules'),'junction')
  const layer = join(repo,'templates','app')
  for (const file of ['docs/internal/item.json','nested/Docs/Internal/item.json','private.PEM','data.sqlite-wal','local.db','DEV.Secrets.JSON','.ENV.local','docs/internal-guide.md']) {
    mkdirSync(dirname(join(layer,file)),{recursive:true})
    writeFileSync(join(layer,file),'fixture')
  }
  for(const prefix of ['Docs/Internal','nested/docs/internal','Docs\\Internal','nested\\docs\\internal']){
    assert.deepEqual(await listTemplateFiles(layer,prefix),[])
  }
  const run=(...extra)=>JSON.parse(execFileSync(process.execPath,[join(repo,'scripts/create-site.mjs'),
    '--config',config('app-invitation'),'--target',target,...extra],{encoding:'utf8'}))
  const plan=run('--plan')
  assert.equal(existsSync(target),false)
  assert.deepEqual(plan.files.filter(f=>/item\.json|private\.PEM|data\.sqlite-wal|local\.db|DEV\.Secrets\.JSON|\.ENV\.local|internal-guide/.test(f)),['docs/internal-guide.md'])
  assert.equal(run().writtenCount,plan.files.length)
  for(const f of plan.files)assert(existsSync(join(target,f)),f)
})
