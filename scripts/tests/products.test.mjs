/**
 * [INPUT]: 临时独立站、预览任务与外部项目校验清单。
 * [OUTPUT]: 复核工具分流、静态输出边界、接管和归档。
 * [POS]: 母工程回归。测试只在临时目录写入。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {realpathSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {planOrCreateSite} from '../lib/generator.mjs'
import {syncOrPlanSite} from '../lib/sync.mjs'
import {validateAndNormalizeConfig} from '../lib/config-schema.mjs'
import {inventory,recordSite} from '../lib/sites.mjs'
import {siteInputs,taskComplete,currentEvidence,recordBuild} from '../../templates/shared/scripts/ux-evidence.mjs'

function scratch(t){
  const dir=mkdtempSync(join(tmpdir(),'xy-studio-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return realpathSync(dir)
}
const config=key=>join(import.meta.dirname,'../../examples',key+'.json')
const read=path=>JSON.parse(readFileSync(path,'utf8'))

test('Tool and App generate outside the repo with independent verification',async t=>{
  const dir=scratch(t)
  for(const [kind,template] of [['tool-image','tool'],['app-invitation','app']]){
    const targetPath=join(dir,kind)
    const options={template,configPath:config(kind),targetPath}
    const plan=await planOrCreateSite({...options,plan:true})
    assert.equal(existsSync(targetPath),false)
    const created=await planOrCreateSite(options)
    assert.equal(plan.files.length,created.writtenCount)
    for(const f of plan.files)assert(existsSync(join(targetPath,f)),f)
    assert(!plan.files.some(f=>/TextCleanerApp|text-cleaner/.test(f)))
    assert.equal(plan.files.includes('server/works.mjs'),template==='app')
    assert.equal(read(join(targetPath,'site.config.json')).privacy.dataStaysLocal,template==='tool')
    assert.equal((await syncOrPlanSite({targetPath})).summary.conflict,0)
    for(const [bin,args] of [['pnpm',['install','--frozen-lockfile','--lockfile-only','--offline','--ignore-scripts']],
      [process.execPath,['--test','tests/*.test.mjs']]]){
      execFileSync(bin,args,{cwd:targetPath,stdio:'pipe'})
    }
    mkdirSync(join(targetPath,'dist'))
    writeFileSync(join(targetPath,'dist/index.html'),'example')
    recordBuild(targetPath)
    const state=currentEvidence(targetPath)
    assert.equal(taskComplete(state,{rows:10000,simulation:false}),false)
    const required={profile:state.profile,...Object.fromEntries(state.task.checks.map(k=>[k,true]))}
    assert(taskComplete(state,required))
    delete required[state.task.checks[0]]
    assert(!taskComplete(state,required))
    writeFileSync(join(targetPath,'tests/primary.mjs'),'// changed')
    assert.throws(()=>currentEvidence(targetPath),/Preview changed/)
  }
})
test('custom tasks use site-owned evidence and named completion checks',()=>{
  const raw=read(config('tool-image'))
  for(const ext of ['jpg','webp','png']){
    raw.tool.downloadFilename='portrait.'+ext
    assert.equal(validateAndNormalizeConfig(raw).siteConfig.studio.downloadFilename,'portrait.'+ext)
  }
  raw.tool.profile='custom'
  raw.tool.task={checks:['rendered','delivered'],selector:'#custom'}
  const {studio}=validateAndNormalizeConfig(raw).siteConfig
  assert(taskComplete({template:'tool',profile:studio.profile,task:studio.task},{profile:'custom',rendered:true,delivered:true}))
  for(const override of [{pages:[]},{pages:[raw.tool.pages[0],raw.tool.pages[0]]},{events:{edited:'private_example'}},
    {task:{checks:[]}},{profile:'unknown'},{downloadFilename:'../note.png'}]){
    assert.throws(()=>validateAndNormalizeConfig({...raw,tool:{...raw.tool,...override}}))
  }
  assert.throws(()=>validateAndNormalizeConfig(raw,'tool',{withPayments:'waffo'}))
  const app=read(config('app-invitation'))
  assert.throws(()=>validateAndNormalizeConfig({...app,privacy:{dataStaysLocal:true}}))
})
test('adoption checks full manifest, links history and never rewrites the site',async t=>{
  const dir=scratch(t),storage=join(dir,'local'),parent=join(dir,'sites')
  const target=join(parent,'live'),proto=join(parent,'proto')
  const cmd=(action,args)=>recordSite(action,args,storage,dir)
  mkdirSync(join(target,'app'),{recursive:true})
  writeFileSync(join(target,'package.json'),'{}')
  writeFileSync(join(target,'next.config.ts'),'export default {}')
  writeFileSync(join(target,'app/page.tsx'),'hello')
  writeFileSync(join(target,'.env'),'local')
  const files=siteInputs(target)
  assert.equal(Object.keys(files).length,3)
  const manifest=join(dir,'manifest')
  const opts={target,host:'site.invalid',revision:'v1',manifest}
  writeFileSync(manifest,'bad')
  await assert.rejects(cmd('adopt',opts))
  writeFileSync(manifest,Object.entries(files).map(([k,v])=>v+'  '+k).join('\n'))
  assert(!(await cmd('adopt',opts)).applied)
  assert(!existsSync(storage))
  await cmd('adopt',{...opts,apply:true})
  assert.deepEqual(siteInputs(target),files)
  assert(!existsSync(join(target,'starter.json')))
  await cmd('start',{target:proto,goal:'share a card'})
  await assert.rejects(cmd('promote',{target:proto,to:proto,apply:true}))
  await cmd('promote',{target:proto,to:target,apply:true})
  const [row]=await inventory(parent,storage)
  assert.deepEqual(row.previous,[proto])
  assert.deepEqual(row.custom,[])
  writeFileSync(join(target,'app/page.tsx'),'updated')
  assert.deepEqual((await inventory(parent,storage))[0].custom,['app/page.tsx'])
  await cmd('archive',{target,apply:true})
  assert.deepEqual(await inventory(parent,storage),[])
  assert.equal(readdirSync(join(storage,'sites')).length,2)
  assert(existsSync(join(target,'app/page.tsx')))
})
