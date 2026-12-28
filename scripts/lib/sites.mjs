/**
 * [INPUT]: 独立站版本清单、含 Commerce 的母工程文件指纹和站主确认的分期汇总。
 * [OUTPUT]: 登记外部站点、原型接续、归档、交付耗时、公共与站型改动、站点定制、广告及其他上线证据。
 * [POS]: 只读目标站；记录写入母工程的本机内部目录。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { existsSync, realpathSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { siteInputs, isSiteInput, validateReport } from '../../templates/shared/scripts/ux-evidence.mjs'
import { isInsideDir, listTemplateFiles, sha256Hex } from './template-files.mjs'
import { readSiteFile, syncOrPlanSite } from './sync.mjs'
import { STARTER_NAME, STARTER_VERSION, UPSTREAM_A7S } from './constants.mjs'
import { compare } from './releases.mjs'
import { isPlaceholderDomain } from '../../templates/shared/src/lib/site-config.ts'

export const root = resolve(import.meta.dirname, '../..')
export const internal = join(root, 'docs/internal/maintenance')
const codeRoots = ['scripts/lib', 'templates/shared', 'templates/commerce', 'templates/payments', 'templates/ads', 'templates/one-time']

function canonical(target) {
  if (!target) throw new Error('请传入 --target 站点目录')
  const path = resolve(target)
  const abs = existsSync(path) ? realpathSync(path) : join(realpathSync(dirname(path)), basename(path))
  if (isInsideDir(abs, root)) throw new Error('站点必须位于母工程外部')
  return abs
}

const templateRoots=['lite','wiki','tool','studio','tool-image','app','saas-overlay','wiki-game','wiki-farm'].map(name=>'templates/'+name)
async function snapshot(repo,folders) {
  const hashes = {}
  for (const folder of folders) {
    if(!existsSync(join(repo,folder))) continue
    for (const { full, rel } of await listTemplateFiles(join(repo, folder))) {
      if (/\.(mjs|js|css|tsx?|json|sql|svg|webp|png|jpe?g|woff2?)$/.test(rel) || /^content\/.+\.md$/.test(rel)) hashes[folder + '/' + rel] = sha256Hex(await readFile(full))
    }
  }
  return hashes
}

function difference(before,after) {
  const keys=new Set([...Object.keys(before),...Object.keys(after)])
  return [...keys].filter(k=>before[k]!==after[k]).sort()
}

// ---- 同步维护的文件用最近基线。其他站内文件保持创建时基线 ----
async function ownerChanges(target,site) {
  const layer=JSON.parse(await readSiteFile(target,site.a7s?'xiaoyi.overlay.json':'starter.json'))
  if(!layer.generatedFiles) return null
  const base={...layer.generatedFiles}
  for(const [key,hash] of Object.entries(layer.managedFiles ?? {})){
    if(isSiteInput(key)) base[key]=hash
  }
  return difference(base,siteInputs(target))
}

async function identify(target,record) {
  if(record?.adoption){
    if(!existsSync(target) || canonical(target)!==target) throw Error('接管目录已缺失或目标改变')
    const {template,host,environment,revision}=record.adoption
    return {target,template,host,environment,revision,external:true,name:basename(target),a7s:null}
  }
  const starter = await readSiteFile(target, 'starter.json')
  if (!starter) throw new Error('找不到 starter.json')
  const core = JSON.parse(starter)
  const overlay = core.generator === 'a7s-builder'
  const layer = overlay ? JSON.parse(await readSiteFile(target, 'xiaoyi.overlay.json') ?? 'null') : core
  if (overlay ? layer?.overlay !== STARTER_NAME : core.generator !== STARTER_NAME) throw new Error('未识别为 XiaoYi 站点')
  const template = overlay ? 'saas' : core.template
  const config = JSON.parse(await readSiteFile(target, 'site.config.json') ?? '{}')
  const url = overlay ? config.seo?.siteUrl : config.site?.url
  const publicSite = overlay ? layer : config
  const indexable = publicSite.environment === 'production' && publicSite.noindex === false &&
    publicSite.allowIndexingInProduction === true && (!overlay || config.testProtection === false)
  return {
    profile: config.wiki?.profile ?? config.studio?.profile ?? null,
    name: core.name ?? basename(target), target, template, version: layer.xiaoyiStarterVersion,
    sharedVersion: layer.sharedVersion ?? layer.xiaoyiStarterVersion,
    a7s: overlay ? core.version : null, source: overlay ? core.source : null,
    host: url ? new URL(url).hostname : null, environment: publicSite.environment, indexable,
  }
}

function text(value, key) {
  if (typeof value !== 'string' || !value.trim() || value.length > 240 || /[\r\n]/.test(value)) {
    throw new Error('缺少或无效的字段 ' + key)
  }
  return value.trim()
}

function date(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new Error('日期须为 YYYY-MM-DD')
  }
  return value
}

export function normalizeFeedback(raw, site, today = new Date().toISOString().slice(0, 10)) {
  if (site.environment !== 'production' || !site.host || isPlaceholderDomain('https://' + site.host) || raw.host !== site.host ||
    raw.environment !== 'production' || raw.qaExcluded !== true) {
    throw new Error('需要匹配域名的生产数据，并确认已排除 QA')
  }
  const start = date(raw.start)
  const end = date(raw.end)
  const launch = date(raw.liveFrom)
  if (start < launch || end < start || end > today) throw new Error('观察周期必须在上线之后且已经发生')
  const revision = text(raw.revision, 'revision')
  const values = { host: site.host, start, end, revision, liveFrom: launch, qaExcluded: true }
  const count = (v) => {
    if (!Number.isSafeInteger(v) || v < 0) throw new Error('指标须为非负整数，未知请省略整个分组')
    return v
  }
  if (raw.search) {
    const { source, clicks, impressions } = raw.search
    values.search = { source: text(source, 'search.source'), clicks: count(clicks), impressions: count(impressions) }
  }
  if (raw.usage) {
    const { source, event, completedUsers } = raw.usage
    values.usage = { source: text(source, 'usage.source'), event: text(event, 'usage.event'), completedUsers: count(completedUsers) }
  }
  if (raw.paid) {
    const { source, mode, customers, refundedOrders } = raw.paid
    if (mode !== 'live_customer') throw new Error('仅接受 live_customer，拒绝模拟、沙盒和自测')
    values.paid = { source: text(source, 'paid.source'), mode, customers: count(customers), refundedOrders: count(refundedOrders) }
  }
  if (raw.ads) {
    const { provider, source, impressions, revenueMicros, currency } = raw.ads
    if (!['adsense', 'adsterra'].includes(provider) || !/^[A-Z]{3}$/.test(currency)) throw new Error('请核对广告商和货币')
    values.ads = { provider, source: text(source, 'ads.source'), impressions: count(impressions),
      revenueMicros: count(revenueMicros), currency }
  }
  if (raw.feedback) {
    values.feedback = { source: text(raw.feedback.source, 'feedback.source'), responses: count(raw.feedback.responses),
      finding: text(raw.feedback.finding, 'feedback.finding') }
  }
  if (!values.search && !values.usage && !values.paid && !values.ads && !values.feedback) throw new Error('需要至少一组有来源的实测指标')
  return values
}

export async function saveLocal(file, data) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 })
  const tmp = file + '.' + randomUUID()
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  await rename(tmp, file)
}

// ---- 本机生命周期，只写登记。接续只改变源记录，避免双文件半完成。 ----
function externalInputs(target){
  return Object.fromEntries(Object.entries(siteInputs(target)).filter(([path])=>!path.endsWith('/AGENTS.md')))
}
async function lifecycle(action,{options,storage,record,file,now}){
  const target=record.target
  const result={action,target,applied:options.apply===true}
  if(action==='adopt'){
    if(record.adoption || record.startedAt || existsSync(join(target,'starter.json'))) throw Error('已有登记或原生模板站，拒绝覆盖')
    if(!existsSync(join(target,'package.json')))throw Error('外部项目需要 package.json')
    const files=externalInputs(target)
    if(!files['package.json'])throw Error('缺少可验证的项目清单')
    const host=text(options.host,'--host').toLowerCase()
    const environment=options.environment ?? 'preview'
    if(!/^[a-z0-9.-]+$/.test(host) || !['production','preview'].includes(environment) ||
       (environment==='production' && isPlaceholderDomain('https://'+host))) throw Error('请提供有效域名与环境')
    const revision=text(options.revision,'--revision')
    if(!/^[\w.-]{1,80}$/.test(revision))throw Error('无效版本')
    if(options.manifest){
      const lines=(await readFile(resolve(options.manifest),'utf8')).trimEnd().split(/\r?\n/)
      const matches=lines.every(row=>/^[a-f0-9]{64} {2}.+$/.test(row) && files[row.slice(66)]===row.slice(0,64))
      if(!matches || new Set(lines.map(row=>row.slice(66))).size!==Object.keys(files).length || lines.length!==Object.keys(files).length) throw Error('交付文件清单或摘要不一致')
    }
    const template=Object.keys(files).some(k=>/^next\.config\./.test(k))?'next':'external'
    record.adoption={at:now,template,host,environment,revision,files,manifestVerified:Boolean(options.manifest)}
    Object.assign(result,{template,host,revision,files:Object.keys(files).length,manifestVerified:Boolean(options.manifest)})
  }else{
    if(!existsSync(file))throw Error('请先登记项目')
    if(action==='promote'){
      const to=canonical(options.to)
      if(to===target)throw Error('接续目标不得与原型相同')
      const destFile=join(storage,'sites',sha256Hex(to)+'.json')
      const dest=existsSync(destFile)?JSON.parse(await readFile(destFile,'utf8')):{}
      if(dest.archivedAt)throw Error('目标已归档')
      await identify(to,dest)
      record.successor=to
      result.successor=to
    }
    record.archivedAt=now
  }
  if(result.applied)await saveLocal(file,record)
  return result
}

export async function recordSite(action, options, storage = internal, repo = root) {
  const target = canonical(options.target)
  const file = join(storage, 'sites', sha256Hex(target) + '.json')
  const now = new Date().toISOString()
  const record = existsSync(file) ? JSON.parse(await readFile(file)) : { target, observations: [] }
  if(record.target!==target)throw Error('登记路径不符')
  if(record.archivedAt)throw Error('该路径已归档。历史记录不会被覆盖')
  if(['adopt','archive','promote'].includes(action)){
    return lifecycle(action,{options,storage,record,file,now})
  }
  if (action === 'start') {
    if (record.startedAt || record.adoption) throw new Error('已有起点，已保留原始记录')
    record.goal = text(options.goal, '--goal')
    record.startedAt = now
    record.baseline = await snapshot(repo,codeRoots)
    record.templates = await snapshot(repo,templateRoots)
  } else if (action === 'ready') {
    if(record.adoption) throw Error('外部项目使用接管清单和自己的验收记录')
    if (!record.startedAt || record.ready) throw new Error('需要已开始且未完成的建站记录')
    const site = await identify(target,record)
    const proof = await readFile(resolve(text(options.evidence, '--evidence')))
    if (!proof.length) throw new Error('验收证据为空')
    const artifact = site.a7s ? '.cloudflare/output/v1/workers/default/bundle/index.js' : 'dist/index.html'
    if (!(await readSiteFile(target, artifact))?.length) throw new Error('缺少实际构建产物 ' + artifact)
    const browserEvidence=options.evidence.toLowerCase().endsWith('.json')
    if(browserEvidence){
      const result=validateReport(target,JSON.parse(proof))
      if(result.earned!==60) throw new Error('浏览器验收未通过')
    }
    // 旧登记将 SaaS 计入公共目录。按旧口径比对，未采集的列留空。
    const sharedRoots=record.templates ? codeRoots : [...codeRoots,'templates/saas-overlay']
    const changed=difference(record.baseline,await snapshot(repo,sharedRoots))
    const templateChanges=record.templates ? difference(record.templates,await snapshot(repo,templateRoots)) : null
    const family=site.a7s ? 'saas-overlay' : site.template
    const templateChanged=templateChanges?.filter(k=>k.startsWith('templates/'+family+'/') ||
      (['image','invitation','custom'].includes(site.profile) && k.startsWith('templates/studio/'))) ?? null
    const profileChanged=templateChanges?.filter(k=>site.profile && k.startsWith('templates/'+site.template+'-'+site.profile+'/')) ?? null
    const custom=await ownerChanges(target,site)
    const report = await syncOrPlanSite({ targetPath: target, overlay: Boolean(site.a7s) })
    record.ready = { at: now, seconds: Math.round((Date.parse(now) - Date.parse(record.startedAt)) / 1000),
      templateFiles:templateChanged?.length ?? null, templateChanged,
      profileFiles:profileChanged?.length ?? null, profileChanged,
      customFiles:custom?.length ?? null, custom,
      evidenceType:browserEvidence ? 'browser' : 'manual',
      sharedFiles: changed.length, changed, evidence: basename(options.evidence), evidenceHash: sha256Hex(proof),
      siteOverrides: [...report.localModified, ...report.conflict].map(item => item.path) }
    delete record.baseline
    delete record.templates
  } else if (action === 'feedback') {
    const observation = normalizeFeedback(JSON.parse(await readFile(text(options.input, '--input'))), await identify(target,record))
    const prior = record.observations.find(row => row.start === observation.start && row.end === observation.end &&
      row.revision === observation.revision)
    if (prior) {
      for (const key of Object.keys(observation)) {
        if (prior[key] !== undefined && JSON.stringify(prior[key]) !== JSON.stringify(observation[key])) {
          throw new Error('同一版本同一周期已有不同记录，已保留原始值')
        }
      }
      Object.assign(prior, observation)
    } else record.observations.push(observation)
    record.observations.sort((a, b) => a.end.localeCompare(b.end))
  } else throw new Error('未知登记操作')
  await saveLocal(file, record)
  const { baseline, templates, adoption, ...result } = record
  if(adoption)result.external=true
  return result
}

export async function inventory(parent = dirname(root), storage = internal) {
  const entries = new Map()
  const dir = join(storage, 'sites')
  for (const file of existsSync(dir) ? await readdir(dir) : []) {
    if (!/^[a-f0-9]{64}\.json$/.test(file)) continue
    const row = JSON.parse(await readFile(join(dir, file)))
    entries.set(row.target, row)
  }
  for (const folder of await readdir(realpathSync(parent), { withFileTypes: true })) {
    if (!folder.isDirectory() || folder.name.startsWith('.')) continue
    const path = join(realpathSync(parent), folder.name)
    if (existsSync(join(path, 'starter.json')) && !entries.has(path)) entries.set(path, {})
  }
  const sites = []
  for (const [target, record] of entries) {
    if(record.archivedAt)continue
    const timing = { startedAt: record.startedAt ?? null, goal: record.goal ?? null, ready: record.ready ?? null,
      latest: record.observations?.at(-1) ?? null, periods: record.observations?.length ?? 0 }
    try {
      const site = await identify(target,record)
      const previous=[...entries.values()].filter(row=>row.successor===target).map(row=>row.target)
      if(site.external){
        const custom=difference(record.adoption.files,externalInputs(target))
        sites.push({...site,...timing,previous,custom,files:Object.keys(record.adoption.files).length,
          recommended:custom.length?'核对接管后差异':'外部站点，只读跟踪'})
        continue
      }
      const plan = await syncOrPlanSite({ targetPath: target, overlay: Boolean(site.a7s) })
      const notes = []
      if (site.a7s && ('v' + site.a7s !== UPSTREAM_A7S.tag || site.source !== UPSTREAM_A7S.commit)) {
        notes.push('核对 A7s 官方升级预演及来源')
      }
      if (plan.conflict.length || plan.legacy || plan.removedInTemplate.length) notes.push('人工复核差异')
      if (plan.fastForward.length) notes.push(site.a7s ? '可预演叠加同步' : '可预演共享同步')
      if (compare(site.sharedVersion, STARTER_VERSION) > 0) notes.push('目标版本较新，禁止降级')
      const changes = {
        ...plan.summary, modules: plan.modules,
        fastForwardPaths: plan.fastForward.map(item => item.path),
        conflictPaths: plan.conflict.map(item => item.path),
        localPaths: plan.localModified.map(item => item.path),
        removedPaths: plan.removedInTemplate,
      }
      sites.push({ ...site, ...timing, previous, changes, recommended: notes.join('，') || '保持' })
    } catch (error) {
      sites.push({ target, ...timing, error: error.message, recommended: '待核对' })
    }
  }
  return sites
}
