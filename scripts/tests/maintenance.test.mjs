/**
 * [INPUT]: 外部临时站、模拟汇总和本地 Git 快照。
 * [OUTPUT]: 覆盖叠加清单相等性、版本异常、叠加层升级、归属、指标和周报降级。
 * [POS]: 母工程离线测试。真实 A7s 跨版演练由 upstream:verify 执行。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { PREVIOUS_A7S, UPSTREAM_A7S, STARTER_VERSION } from '../lib/constants.mjs'
import { compare, releaseStatus, classify, version } from '../lib/releases.mjs'
import { checkDatabase, checkFreshOverlay, rehearse } from '../lib/rehearsal.mjs'
import { overlayFiles, sha256Hex } from '../lib/template-files.mjs'
import { syncOrPlanSite } from '../lib/sync.mjs'
import { planOrCreateSite } from '../lib/generator.mjs'
import { inventory, normalizeFeedback, recordSite, root } from '../lib/sites.mjs'
import { renderReport, weekly } from '../lib/weekly.mjs'

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'xy-maint-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function overlaySite(t, legacy = false) {
  const targetPath = temp(t)
  const inventory = {}
  for (const { rel, full } of overlayFiles(root)) {
    const data = readFileSync(full)
    const path = join(targetPath, rel)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, data)
    inventory[rel] = sha256Hex(data)
  }
  const file = join(targetPath, 'xiaoyi.overlay.json')
  const core = join(targetPath, 'starter.json')
  const data = { overlay: 'xiaoyi-starter', backend: 'a7s-builder-commerce', xiaoyiStarterVersion: '0.9.0',
    overlayFiles: Object.keys(inventory), managedFiles: legacy ? undefined : inventory }
  writeFileSync(file, JSON.stringify(data))
  writeFileSync(core, JSON.stringify({ generator: 'a7s-builder', version: '1.8.0', source: UPSTREAM_A7S.commit }))
  return { targetPath, data, file, core, sync: (apply = false) => syncOrPlanSite({ targetPath, apply, overlay: true }) }
}

test('正式版本按数字比较，标签变动和倒退均不算新版本', () => {
  assert.equal(compare('v1.10.1', '1.9.8'), 1)
  assert.throws(() => version('v9.0.0-rc.1'))
  assert.throws(() => version('../main'))
  assert.equal(releaseStatus(UPSTREAM_A7S).status, 'current')
  assert.equal(releaseStatus(PREVIOUS_A7S).status, 'behind-pin')
  assert.equal(releaseStatus({ ...UPSTREAM_A7S, commit: 'bad' }).status, 'tag-mismatch')
  assert.equal(releaseStatus({ tag: 'v99.0.0' }).status, 'available')
  const { groups } = classify(['modules/commerce/commerce/migrations/0002_billing.sql', 'src/auth.ts', 'src/styles/tokens.css'])
  for (const key of ['payments', 'migrations', 'identity', 'static']) assert.equal(groups[key].length, 1)
})

test('演练拒绝同版、降级、远程数据库和非测试环境', async () => {
  for (const to of [UPSTREAM_A7S, PREVIOUS_A7S]) await assert.rejects(rehearse({ from: UPSTREAM_A7S, to }))
  const report = { location: 'local', mode: 'test', origin: 'http://127.0.0.1:5173',
    histories: [{ table: 'd1_migrations', applied: ['a'], pending: ['b'] }] }
  assert.deepEqual(checkDatabase(report), ['b'])
  for (const bad of [{ location: 'remote' }, { mode: 'live' }, { origin: 'https://site.com' }, { histories: [] }]) {
    assert.throws(() => checkDatabase({ ...report, ...bad }))
  }
})

test('叠加层仅快进未改动的资源，保留冲突、上游清单和站主配置', async (t) => {
  const { targetPath, data, file, core, sync } = overlaySite(t)
  const conf = join(targetPath, 'site.config.json')
  writeFileSync(conf, 'owner')
  const base = readFileSync(core)
  const [first, second] = Object.keys(data.managedFiles)
  for (const rel of [first, second]) data.managedFiles[rel] = sha256Hex('old')
  writeFileSync(file, JSON.stringify(data))
  writeFileSync(join(targetPath, first), 'old')
  writeFileSync(join(targetPath, second), 'local')
  const preview = await sync()
  assert.equal(preview.summary.conflict, 1)
  assert.equal(preview.summary.fastForward, 1)
  assert.equal(readFileSync(join(targetPath, first), 'utf8'), 'old')
  assert.deepEqual((await sync(true)).applied, [first])
  assert.equal(readFileSync(join(targetPath, second), 'utf8'), 'local')
  assert.deepEqual(readFileSync(core), base)
  assert.equal(readFileSync(conf, 'utf8'), 'owner')
  assert.equal(JSON.parse(readFileSync(file)).sharedVersion, undefined)
  assert.equal((await sync()).summary.fastForward, 0)
  await assert.rejects(syncOrPlanSite({ targetPath, apply: true }), /a7s-builder/)
})

test('演练逐路径核对全量叠加清单，同数替换、遗留条目或基线漂移都失败', async t=>{
  const {sync,targetPath}=overlaySite(t)
  const plan=await sync()
  const expected=overlayFiles(root).map(x=>x.rel)
  assert.deepEqual(checkFreshOverlay(plan),expected)
  assert.throws(()=>checkFreshOverlay({...plan,unchangedPaths:['other.md',...expected.slice(1)]}))
  assert.throws(()=>checkFreshOverlay({...plan,removedInTemplate:['old.md']}))
  assert.throws(()=>checkFreshOverlay({...plan,baselineUpdates:[expected[0]]}))
  rmSync(join(targetPath,expected[0]))
  const missing=await sync()
  assert.throws(()=>checkFreshOverlay(missing))
})

test('旧版叠加层没有哈希时仅认领相同文件，重复应用不恢复本地删除', async (t) => {
  const { targetPath, file, sync } = overlaySite(t, true)
  const rel = 'src/styles/motion.css'
  rmSync(join(targetPath, rel))
  assert.equal((await sync(true)).baselineUpdates.length, overlayFiles(root).length - 1)
  assert.equal((await sync(true)).summary.conflict, 1)
  assert.ok(!existsSync(join(targetPath, rel)))
  const updated = JSON.parse(readFileSync(file))
  updated.sharedVersion = '99.0.0'
  writeFileSync(file, JSON.stringify(updated))
  await assert.rejects(sync(true), /降级/)
})

test('记录首个可用版本，统计公共代码修改，重复录入不覆盖', async (t) => {
  const parent = temp(t)
  const target = join(parent, 'site')
  const storage = join(parent, 'records')
  const repo = join(parent, 'fixture')
  for (const dir of ['scripts/lib', 'templates/shared', 'templates/payments', 'templates/one-time', 'templates/ads', 'templates/saas-overlay']) {
    mkdirSync(join(repo, dir), { recursive: true })
  }
  const record = (action, extra = {}) => recordSite(action, { target, ...extra }, storage, repo)
  await record('start', { goal: '下载结果' })
  assert.equal(existsSync(target), false)
  await assert.rejects(record('start', { goal: '其他任务' }), /已有起点/)
  await planOrCreateSite({ template: 'tool', targetPath: target, configPath: join(root, 'examples/text-tool.json') })
  const evidence = join(parent, 'proof.md')
  writeFileSync(evidence, '浏览器测试记录')
  await assert.rejects(record('ready', { evidence }), /构建产物/)
  mkdirSync(join(target, 'dist'))
  writeFileSync(join(target, 'dist/index.html'), '<main>test</main>')
  writeFileSync(join(repo, 'templates/shared/test.ts'), 'export {}')
  for (const folder of ['ads', 'one-time']) writeFileSync(join(repo, 'templates', folder, 'test.js'), 'export {}')
  const result = await record('ready', { evidence })
  assert.equal(result.ready.sharedFiles, 3)
  assert.equal(result.ready.evidenceType,'manual')
  assert.equal(result.ready.customFiles,0)
  assert.ok(result.ready.seconds >= 0)
  await assert.rejects(record('ready', { evidence }))
  const rows = await inventory(parent, storage)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].version, STARTER_VERSION)
  assert.equal(rows[0].latest, null)
  const report = await weekly({ root: parent }, storage, () => { throw new Error('offline') })
  assert.match(readFileSync(report.report, 'utf8'), /offline/)
  assert.equal(report.status, 'unknown')
})

test('生产反馈按站点、部署与区间区分，未知不补零，拒绝 QA 与自付', () => {
  const site = { host: 'demo.tools', environment: 'production' }
  const input = { ...site, qaExcluded: true, liveFrom: '2026-01-01', start: '2026-01-01', end: '2026-01-07',
    revision: 'v1', search: { clicks: 0, impressions: 10, source: 'GSC' } }
  const ok = normalizeFeedback(input, site, '2026-01-08')
  const ads={provider:'adsense',source:'Ads',impressions:32,revenueMicros:450000,currency:'USD'}
  assert.match(renderReport({at:'2026-01-08',sites:[{ ...site,latest:normalizeFeedback({...input,ads},site,'2026-01-08') }]}),/32 \/ 0.45 USD/)
  assert.throws(()=>normalizeFeedback({...input,ads:{...ads,revenueMicros:-1}},site,'2026-01-08'))
  assert.equal(ok.search.clicks, 0)
  assert.equal(ok.paid, undefined)
  for (const invalid of [{ host: 'other.tools' }, { qaExcluded: false }, { environment: 'preview' },
    { start: '2025-10-11' }, { end: '2026-02-30' }, { end: '2030-01-01' },
    { paid: { source: 'provider', customers: 1, refundedOrders: 0, mode: 'live_self_test' } }]) {
    assert.throws(() => normalizeFeedback({ ...input, ...invalid }, site, '2026-01-08'))
  }
  assert.match(renderReport({ at: '2026-01-08', sites: [{ ...site, latest: ok }] }), /10 \/ 0/)
})

test('同一周期可补录不同分组，重复不累计、冲突保留原始值', async (t) => {
  const parent = temp(t)
  const target = join(parent, 'prod')
  const storage = join(parent, 'internal')
  const input = join(parent, 'metrics.json')
  mkdirSync(target)
  writeFileSync(join(target, 'starter.json'), JSON.stringify({
    generator: 'xiaoyi-starter', template: 'tool', xiaoyiStarterVersion: STARTER_VERSION,
    managedFiles: { 'scripts/preview.mjs': sha256Hex('example') },
  }))
  writeFileSync(join(target, 'site.config.json'), JSON.stringify({
    environment: 'production', site: { url: 'https://demo.tools' }, noindex: false, allowIndexingInProduction: true,
  }))
  const submit = async (group) => {
    writeFileSync(input, JSON.stringify({
      host: 'demo.tools', environment: 'production', qaExcluded: true, liveFrom: '2025-05-01',
      start: '2025-06-01', end: '2025-06-07', revision: 'release-1', ...group,
    }))
    return recordSite('feedback', { target, input }, storage)
  }
  const paid = { source: '商户核对', mode: 'live_customer', customers: 1, refundedOrders: 0 }
  await submit({ paid })
  await submit({ paid })
  await submit({ usage: { source: '站点统计', event: 'result', completedUsers: 8 } })
  await assert.rejects(submit({ paid: { ...paid, customers: 2 } }), /保留原始值/)
  const [site] = await inventory(parent, storage)
  assert.equal(site.periods, 1)
  assert.equal(site.latest.usage.completedUsers, 8)
  assert.equal(site.latest.paid.customers, 1)
})

test('新版本提醒不把路径分类当成迁移或推广许可', async (t) => {
  const dir = temp(t)
  const release = releaseStatus({ tag: 'v2.0.0', commit: UPSTREAM_A7S.commit, url: UPSTREAM_A7S.repo })
  const result = await weekly({ root: dir }, dir, () => release)
  assert.equal(result.status, 'available')
  assert.equal(result.changed, 0)
  assert.match(readFileSync(result.report, 'utf8'), /本次未运行跨版本演练/)
})

test('公共、站型、选用的行业和站内改动分开统计，拒绝过期报告',async t=>{
  const parent=temp(t),repo=join(parent,'starter'),storage=join(parent,'records'),target=join(parent,'site')
  const put=(dir,name,text)=>{
    const path=join(dir,name)
    mkdirSync(join(path,'..'),{recursive:true})
    writeFileSync(path,text)
    return path
  }
  const file=put(repo,'templates/wiki/src/page.ts','one')
  put(repo,'templates/wiki-farm/content/a.md','one')
  const record=(action,extra)=>recordSite(action,{target,...extra},storage,repo)
  await record('start',{goal:'查看当季作物'})
  await planOrCreateSite({template:'wiki',configPath:join(root,'examples/wiki-farm.json'),targetPath:target})
  put(repo,'templates/shared/util.js','x')
  put(repo,'templates/wiki-farm/content/a.md','two')
  put(repo,'templates/wiki-game/content/b.md','unrelated')
  put(repo,'templates/saas-overlay/src/app.ts','unrelated')
  rmSync(file)
  put(target,'src/local.ts','local')
  put(target,'src/client/profile.ts','custom')
  rmSync(join(target,'public/almanac.webp'))
  put(target,'dist/index.html','test')
  put(target,'.dev.vars','ignored')
  put(target,'docs/internal/notes.md','ignored')
  const evidence=put(parent,'report.json','{}')
  await assert.rejects(record('ready',{evidence}),/Preview changed/)
  const result=await record('ready',{evidence:put(parent,'manual.md','manual')})
  const {sharedFiles,templateFiles,profileFiles,customFiles,custom}=result.ready
  assert.deepEqual([sharedFiles,templateFiles,profileFiles,customFiles],[1,1,1,3])
  assert.deepEqual(custom,['public/almanac.webp','src/client/profile.ts','src/local.ts'])
  const sites=await inventory(parent,storage)
  assert.match(renderReport({at:'2026-12-26',sites}),/1 \/ 1 \/ 1 \/ 3/)
})
