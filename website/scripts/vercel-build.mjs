/**
 * [INPUT]: Vercel 环境、分支和官网独立依赖。
 * [OUTPUT]: release/public 内通过静态检查的站点，打印构建与检查用时。
 * [POS]: 仅生产主分支允许收录。其他环境使用预览模式。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const live=process.env.VERCEL_ENV==='production'
if(live) {
  assert.equal(process.env.VERCEL_GIT_COMMIT_REF,'main','Production requires main')
  assert.match(process.env.VERCEL_GIT_COMMIT_SHA??'',/^[a-f0-9]{40}$/)
}
const run=(file,args)=>execFileSync(file,args,{stdio:'inherit'})
const start=performance.now()
run('npm',['run',live?'build:live':'build'])
const built=performance.now()
run('npm',['run',live?'deploy:check:live':'launch:check'])
run(process.execPath,['scripts/stage-vercel.mjs','release',...(live?[]:['--preview'])])
console.log(JSON.stringify({live,buildMs:Math.round(built-start),checkAndStageMs:Math.round(performance.now()-built)}))
