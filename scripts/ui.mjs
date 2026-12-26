/**
 * [INPUT]: 双语任务关键词、组件目录、Chrome 报告或 npm 公开版本。
 * [OUTPUT]: 匹配的代码场景、可复核的评分项或版本差异。
 * [POS]: 母工程的只读设计工具。新站只需查阅同一份 JSON。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
const {positionals:[action,...terms],values}=parseArgs({
  options:{template:{type:'string'},target:{type:'string'}},allowPositionals:true,
})
const print=x=>console.log(JSON.stringify(x,null,2))
if(action==='find'){
  const {patterns}=JSON.parse(readFileSync(new URL('../templates/shared/docs/ui-patterns.json',import.meta.url)))
  const results=patterns.filter(p=>!values.template || p.template===values.template).map(p=>{
    const words=[p.id,p.template,...p.query.split(' ')]
    const query=terms.join(' ').toLowerCase()
    return {...p,matches:query?words.filter(w=>query.includes(w)):[]}
  }).filter(p=>!terms.length || p.matches.length).sort((a,b)=>b.matches.length-a.matches.length)
  print(results)
  if(!results.length) process.exitCode=1
} else if(action==='score'){
  if(!values.target) throw new Error('Provide --target <site>')
  const report=JSON.parse(readFileSync(resolve(values.target,'docs/internal/ux/report.json')))
  const views=[320,390,430,1280,1440,1920].map(w=>report.viewports.find(v=>v.width===w))
  const complete=views.every(Boolean)
  const tasks=[390,1440].every(w=>report.tasks.some(t=>t.width===w && (
    (report.template==='lite' && t.saved && t.recent) ||
    (report.template==='tool' && t.rows===10000) ||
    (report.template==='wiki' && t.searchRetry && t.reading) ||
    (report.template==='saas' && t.estimate && t.preview && t.printLayout)
  )))
  const checks=[
    ['六档无横向溢出',10,complete && views.every(v=>v.overflow<=1)],
    ['标题与首屏任务',10,complete && views.every(v=>v.headings===1 && v.first>=0 && v.first<844)],
    ['抽检对比度与变量',10,complete && views.every(v=>v.ui?.issues.length===0 && Object.keys(v.ui.ratios).length>=4)],
    ['按钮具名与运行错误',5,complete && report.errors.length===0 && views.every(v=>v.unnamed===0)],
    ['两档任务与恢复',25,report.ok===true && tasks],
  ]
  const earned=checks.reduce((n,[,points,pass])=>n+(pass?points:0),0)
  print({template:report.template,checks,earned,automaticMax:60,manualMax:40,total:null})
  if(earned!==60) process.exitCode=1
} else if(action==='upstream'){
  const packages=['@astryxdesign/core','@astryxdesign/theme-neutral','@astryxdesign/build']
  const versions=packages.map(name=>{
    const latest=JSON.parse(execFileSync('npm',['view',name,'version','--json','--registry=https://registry.npmjs.org/','--fetch-retries=0'],{timeout:15000,encoding:'utf8'}))
    return {name,reference:'0.7.36',latest,needsRetest:latest!=='0.7.36'}
  })
  print({versions,compatibility:'unverified'})
} else {
  console.error('Use find [terms] [--template name], score --target path, or upstream')
  process.exitCode=2
}
