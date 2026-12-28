/**
 * [INPUT]: 站点配置、源码、公开资源和本地预览产物。
 * [OUTPUT]: 含能力清单、Commerce 后端与应用迁移的源码摘要、预览指纹、任务要求与提供给评分器的证据。
 * [POS]: 构建、浏览器和母工程共用。仅证明本机快照一致性。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const digest = data => createHash('sha256').update(data).digest('hex')
const json = path => JSON.parse(readFileSync(path,'utf8'))
const folders = new Set(['app-migrations','src','public','content','scripts','integrations','commerce','media','migrations','tests','app','components','lib','neon-migrations','server','pages','styles'])
const rootFiles = new Set(['capabilities.json','site.config.json','product.config.json','package.json','pnpm-lock.yaml','tsconfig.json',
  'cloudflare.config.ts','vite.config.ts','index.html','DESIGN.md','next.config.ts','next.config.js','next.config.mjs','open-next.config.ts','wrangler.jsonc','wrangler.toml','wrangler.json','pnpm-workspace.yaml','neon.ts','eslint.config.mjs'])

export function isSiteInput(key) {
  if(key==='commerce-server') return true
  if(key.startsWith('commerce-server/')) key=key.slice('commerce-server/'.length)
  const parts=key.split('/')
  return (rootFiles.has(key) || folders.has(parts[0])) &&
    !parts.some(p=>p.startsWith('.') || p==='node_modules' || p.endsWith('.secrets.json')) &&
    !key.endsWith('/routeTree.gen.ts') && !/\.(?:pem|key|p12|pfx|sqlite|sqlite3|db)$/i.test(key)
}

export function fingerprintFiles(root,inputs) {
  const files=[]
  function visit(dir, prefix) {
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      const key=prefix+entry.name
      if(inputs && !isSiteInput(key)) continue
      const full=join(dir,entry.name)
      if(entry.isSymbolicLink()) throw new Error('Cannot verify linked input: '+key)
      if(entry.isDirectory()) visit(full,key+'/')
      else if(entry.isFile()) files.push([key,digest(readFileSync(full))])
    }
  }
  visit(root,'')
  return Object.fromEntries(files.sort(([a],[b])=>a<b?-1:a>b?1:0))
}

export const siteInputs = root => fingerprintFiles(root,true)

function targetState(root) {
  const starter=json(join(root,'starter.json'))
  const site=json(join(root,'site.config.json'))
  const saas=starter.generator==='a7s-builder'
  const template=saas?'saas':starter.template
  if(!saas && (starter.generator!=='xiaoyi-starter' || site.template!==template)) throw new Error('Site manifest mismatch')
  const manifest=saas?json(join(root,'xiaoyi.overlay.json')):starter
  const studio=saas?undefined:site.studio
  const profile=studio?.profile ?? (template==='wiki' ? site.wiki?.profile ?? 'default' : 'default')
  if(studio || template==='app'){
    if(!(template==='tool' ? ['image','custom'].includes(profile) : template==='app' && profile==='invitation')) throw new Error('Unknown studio profile')
    const required=studio?.task?.checks
    const contrast=studio?.task?.contrast
    if(typeof studio.task?.selector!=='string' || !studio.task.selector.trim() ||
      !Array.isArray(contrast) || contrast.length!==4 || new Set(contrast).size!==4 ||
      !contrast.every(k=>typeof k==='string' && k.trim())) throw new Error('Invalid studio selectors')
    if(!Array.isArray(required) || !required.length || !required.every(k=>typeof k==='string' && /^[a-z][a-z0-9_]{1,39}$/.test(k)) || site.features?.payments) throw new Error('Invalid studio task')
  }else if(!['default','farm','game'].includes(profile)) throw new Error('Unknown Wiki profile')
  const paid=template==='tool' && site.features?.payments===true && site.payments?.provider==='waffo'
  const mode=saas ? (json(join(root,'src/product-home.json')).demo==='quote'?'quote':'account') : paid?'paid':'standard'
  const version=manifest.sharedVersion ?? manifest.xiaoyiStarterVersion
  if(!version) throw new Error('Missing starter version')
  const inputs=digest(JSON.stringify([starter,manifest,siteInputs(root)]))
  if(!saas && !existsSync(join(root,'dist/index.html'))) throw new Error('Missing preview. Run pnpm build')
  const build=saas?null:digest(JSON.stringify(fingerprintFiles(join(root,'dist'),false)))
  return {schema:1,template,profile,mode,version,inputs,build,...(studio?{task:studio.task}:{})}
}

export function recordBuild(root) {
  const state=targetState(root)
  const dir=join(root,'docs/internal/ux')
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'build.json'),JSON.stringify(state,null,2)+'\n')
}

export function currentEvidence(root) {
  const state=targetState(root)
  if(state.template!=='saas'){
    const path=join(root,'docs/internal/ux/build.json')
    if(!existsSync(path) || !isDeepStrictEqual(json(path),state)) throw new Error('Preview changed. Run pnpm build and pnpm ux:check')
  }
  return state
}

export function taskComplete(state,t) {
  if(state.template==='app' && !state.task)return false
  if(state.task){
    const minimum=state.template==='app' ? ['created','opened','isolated','revoked'] :
      state.profile==='image' ? ['edited','exported','reset'] : []
    return t.profile===state.profile && state.task.checks.length>0 &&
      [...minimum,...state.task.checks].every(k=>Object.hasOwn(t,k) && t[k]===true)
  }
  if(state.template==='wiki'){
    if(t.searchRetry!==true || t.reading!==true) return false
    if(state.profile==='farm') return t.calendar===true && t.returns===true && t.gifts===true
    if(state.profile==='game') return t.game===true && t.recipe===true
    return state.profile==='default'
  }
  if(state.template==='lite') return t.saved===true && t.recent===true
  if(state.template==='tool') return t.rows===10000 && t.simulation===(state.mode==='paid')
  if(state.template==='saas') return state.mode==='quote'?
    t.estimate===true && t.preview===true && t.printLayout===true:t.account===true
  return false
}

export function validateReport(root,report) {
  const state=currentEvidence(root)
  if(report.template!==state.template || !isDeepStrictEqual(state,report.evidence)) throw new Error('Report does not match current site. Run ux:check')
  if(!['viewports','tasks','errors'].every(k=>Array.isArray(report[k]))) throw new Error('Incomplete UI report')
  const views=[320,390,430,1280,1440,1920].map(w=>report.viewports.find(v=>v?.width===w))
  const complete=report.viewports.length===6 && views.every(Boolean)
  const tasks=[390,1440].every(w=>{
    const matches=report.tasks.filter(t=>t?.width===w)
    return matches.length===1 && taskComplete(state,matches[0])
  })
  const checks=[
    ['六档无横向溢出',10,complete && views.every(v=>Number.isFinite(v.overflow) && v.overflow<=1)],
    ['标题与首屏任务',10,complete && views.every(v=>v.headings===1 && Number.isFinite(v.first) && v.first>=0 && v.first<844)],
    ['抽检对比度与变量',10,complete && views.every(v=>Array.isArray(v.ui?.issues) && !v.ui.issues.length && Object.keys(v.ui.ratios ?? {}).length>=4 && Object.values(v.ui.ratios).every(r=>Number.isFinite(r) && r>=3))],
    ['按钮具名与运行错误',5,complete && report.errors.length===0 && views.every(v=>v.unnamed===0)],
    ['两档任务与恢复',25,report.ok===true && tasks],
  ]
  const earned=checks.reduce((n,[,points,pass])=>n+(pass?points:0),0)
  return {template:state.template,profile:state.profile,mode:state.mode,checks,earned,automaticMax:60,manualMax:40,total:null}
}
