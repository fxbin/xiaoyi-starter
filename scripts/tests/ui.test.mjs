/**
 * [INPUT]: 设计目录、任务检索 CLI、构建指纹与临时报告。
 * [OUTPUT]: 验证双语匹配、应用与图片示例源码存在、无匹配退出码与评分降级。
 * [POS]: 只验证离线证据契约。视觉与交互由真实 Chrome 验收。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { currentEvidence, recordBuild, taskComplete } from '../../templates/shared/scripts/ux-evidence.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
const root=resolve(import.meta.dirname,'../..')
function run(args,status=0){
  const output=spawnSync(process.execPath,['scripts/ui.mjs',...args],{cwd:root,encoding:'utf8'})
  assert.equal(output.status,status,output.stderr)
  return JSON.parse(output.stdout)
}
test('设计示例按站型和中英文任务检索，空结果不推荐无关界面',()=>{
  const entries=run(['find'])
  assert.equal(new Set(entries.map(e=>e.id)).size,10)
  for(const entry of entries){
    const folder=entry.requires==='image'?'tool-image':['game','farm'].includes(entry.requires)?'wiki-'+entry.requires:entry.requires==='waffo'?'one-time':entry.template==='saas'?'saas-overlay':entry.template
    const src=entry.template==='saas'?entry.source.replace(/^src\//,''):entry.source
    assert.ok(existsSync(resolve(root,'templates',folder,src)),src)
    assert.ok(entry.avoid && entry.example && entry.verify && entry.states.length>=4)
  }
  for (const [query,id] of [['邀请函','invitation'],['海报','image'],['模拟经营','farm-wiki'],['种植日历','farm-wiki'],['游戏 Wiki','game-wiki'],['知识库搜索','search'],['恢复购买','restore'],['去重','clean'],['quote','quote'],['gallery','directory'],['profile','account']]) {
    assert.equal(run(['find',query])[0].id,id)
  }
  assert.deepEqual(run(['find','文章搜索','--template','lite'],1),[])
  assert.deepEqual(run(['find','unknownXYZ'],1),[])
})
test('自动分不能替代人工评价，缺少手机任务或变量失败扣分',t=>{
  const target=mkdtempSync(resolve(tmpdir(),'xy-ui-'))
  t.after(()=>rmSync(target,{recursive:true,force:true}))
  const dir=resolve(target,'docs/internal/ux')
  mkdirSync(dir,{recursive:true})
  mkdirSync(resolve(target,'dist'))
  writeFileSync(resolve(target,'dist/index.html'),'<main>ok</main>')
  writeFileSync(resolve(target,'starter.json'),JSON.stringify({generator:'xiaoyi-starter',template:'wiki',xiaoyiStarterVersion:'0.14.0'}))
  const config=resolve(target,'site.config.json')
  writeFileSync(config,JSON.stringify({template:'wiki'}))
  recordBuild(target)
  const report={evidence:currentEvidence(target),template:'wiki',ok:true,errors:[],tasks:[390,1440].map(width=>({width,searchRetry:true,reading:true})),
    viewports:[320,390,430,1280,1440,1920].map(width=>({width,overflow:0,first:90,headings:1,unnamed:0,ui:{issues:[],ratios:{a:5,b:6,c:7,d:9}}}))}
  const score=status=>{
    writeFileSync(resolve(dir,'report.json'),JSON.stringify(report))
    return run(['score','--target',target],status)
  }
  const good=score(0)
  assert.equal(good.earned,60)
  assert.equal(good.total,null)
  for(const [profile,required] of [['farm',['calendar','returns','gifts']],['game',['game','recipe']]]){
    writeFileSync(config,JSON.stringify({template:'wiki',wiki:{profile}}))
    assert.equal(score(1).earned,null)
    recordBuild(target)
    assert.equal(score(1).earned,null)
    report.evidence=currentEvidence(target)
    assert.equal(score(1).earned,35)
    for(const k of required) for(const task of report.tasks) task[k]=true
    assert.equal(score(0).earned,60)
    for(const task of report.tasks) for(const key of required){
      delete task[key]
      assert.equal(score(1).earned,35)
      task[key]=true
    }
  }
  const src=resolve(target,'src')
  mkdirSync(src)
  writeFileSync(resolve(src,'changed.ts'),'export {}')
  assert.equal(score(1).earned,null)
  rmSync(resolve(src,'changed.ts'))
  assert.equal(score(0).earned,60)
  const html=resolve(target,'dist/index.html')
  writeFileSync(html,'different')
  assert.equal(score(1).earned,null)
  recordBuild(target)
  assert.equal(score(1).earned,null)
  report.evidence=currentEvidence(target)
  assert.equal(score(0).earned,60)
  report.tasks.shift()
  assert.equal(score(1).earned,35)
  report.viewports[0].ui.issues.push('missing token')
  assert.equal(score(1).earned,25)
})
test('付费工具和两种 SaaS 首页不能借用普通站验收结果',()=>{
  assert.equal(taskComplete({template:'tool',mode:'paid'},{rows:10000,simulation:false}),false)
  assert.equal(taskComplete({template:'tool',mode:'paid'},{rows:10000,simulation:true}),true)
  assert.equal(taskComplete({template:'saas',mode:'quote'},{account:true}),false)
  assert.equal(taskComplete({template:'saas',mode:'account'},{account:true}),true)
})
