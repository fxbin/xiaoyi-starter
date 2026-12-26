/**
 * [INPUT]: 双语任务关键词、组件目录、当前站点指纹、Chrome 报告或 npm 公开版本。
 * [OUTPUT]: 匹配的代码场景、可复核的评分项或版本差异。
 * [POS]: 母工程的只读设计工具。新站只需查阅同一份 JSON。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { validateReport } from '../templates/shared/scripts/ux-evidence.mjs'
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
  try {
    const root=resolve(values.target)
    const result=validateReport(root,JSON.parse(readFileSync(resolve(root,'docs/internal/ux/report.json'))))
    print(result)
    if(result.earned!==60) process.exitCode=1
  } catch(error) {
    print({earned:null,total:null,error:error.message})
    process.exitCode=1
  }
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
