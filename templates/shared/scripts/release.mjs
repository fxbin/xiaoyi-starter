/**
 * [INPUT]: 独立站 Git HEAD、远端分支与正式站配置。
 * [OUTPUT]: 只读核对远端，按能力清单复验，再构建带提交标识的产物，冻结源码和静态文件摘要。
 * [POS]: 不代替授权的推送、迁移或部署。验收前可重查同一次构建。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { fingerprintFiles, siteInputs } from './ux-evidence.mjs'

const git = (...args) => execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
const run = name => execFileSync('pnpm',['run',name],{stdio:'inherit'})
const root=process.cwd()
const branch=process.env.RELEASE_BRANCH || 'main'
const out='dist-live'
const file='docs/internal/release.json'
function checkedSource() {
  git('check-ref-format','--branch',branch)
  if (git('rev-parse','--show-prefix')) throw Error('Run from the site repository root')
  if(git('status','--porcelain','--untracked-files=all')) throw Error('Uncommitted changes. Review the intended release first.')
  const revision=git('rev-parse','HEAD')
  const remote=git('ls-remote','--exit-code','origin','refs/heads/'+branch).split(/\s/)[0]
  if(remote!==revision) throw Error('Remote branch differs from HEAD. No push was attempted.')
  const inputs=siteInputs(root)
  const tracked=new Set(git('ls-files','-z').split('\0'))
  for(const key of Object.keys(inputs)) if(!tracked.has(key)) throw Error('Untracked release input: '+key)
  return {revision,branch,inputs}
}
const source=checkedSource()
if(process.argv.includes('--check')){
  const saved=JSON.parse(readFileSync(file,'utf8'))
  if(!isDeepStrictEqual(saved,{...source,files:fingerprintFiles(out,false)})) throw Error('Release snapshot differs from source or output')
}else{
  const baseline = existsSync('starter.json') && JSON.parse(readFileSync('starter.json', 'utf8'))
  // 组合检查已包含 verify:local，不能在清单缺失时降级。
  if (baseline?.composition || existsSync('capabilities.json')) {
    if (!existsSync('capabilities.json')) throw Error('Missing capabilities.json. Restore the site manifest before release.')
    run('verify:capabilities')
  } else {
    run('verify:local')
  }
  run('build:live')
  const path=out+'/index.html'
  const html=readFileSync(path,'utf8')
  if(!/<\/head>/i.test(html) || /name=["']xiaoyi-revision/i.test(html)) throw Error('Expected a single unstamped HTML head')
  writeFileSync(path,html.replace(/<\/head>/i,'<meta name="xiaoyi-revision" content="'+source.revision+'"></head>'))
  writeFileSync(out+'/revision.txt',source.revision+'\n',{flag:'wx'})
  run('deploy:check:live')
  if(!isDeepStrictEqual(checkedSource(),source)) throw Error('Sources changed during build')
  mkdirSync('docs/internal',{recursive:true})
  writeFileSync(file,JSON.stringify({...source,files:fingerprintFiles(out,false)},null,2)+'\n')
}
console.log(JSON.stringify({revision:source.revision,branch,manifest:file,scope:'build only'}))
