/**
 * [INPUT]: 回环 HTTP、临时 Git 仓库与隔离的静态构建。
 * [OUTPUT]: 检查公开页与私有页索引指令、版本混用、未同步提交和产物漂移。
 * [POS]: 使用本地 bare 仓库，不推送、不访问生产环境。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import {execFile,execFileSync} from 'node:child_process'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import test from 'node:test'
import {promisify} from 'node:util'
import {checkHome,livePolicy,disallowsSite} from '../../templates/shared/scripts/live-policy.mjs'

const scripts=resolve(import.meta.dirname,'../../templates/shared/scripts')
const sha='a'.repeat(40)
const config={template:'tool',environment:'production',noindex:false,allowIndexingInProduction:true,site:{url:'https://check.tools'}}
function scratch(t){
  const dir=mkdtempSync(join(tmpdir(),'xy-proof-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  writeFileSync(join(dir,'site.config.json'),JSON.stringify(config))
  return dir
}
test('reject robots in page or headers, allow crawler-specific blocks',()=>{
  for(const html of ['<META content="noindex,follow" NAME="Robots">',"<meta name='googlebot' content='NONE'>",'<meta name=robots content=noindex/>']){
    assert(checkHome(html,new Headers(),{}).length)
  }
  assert(checkHome('ok',new Headers({'X-Robots-Tag':'noindex'}),{}).length)
  assert.deepEqual(checkHome('<!--<meta name=robots content=noindex>-->',new Headers(),{}),[])
  assert(disallowsSite('User-agent: *\nDisallow: / # all'))
  assert(!disallowsSite('User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /'))
  assert.throws(()=>livePolicy(['--revision=bad'],true,false))
  assert.throws(()=>livePolicy(['--health-only','--revision='+sha],true,false))
})
test('check both revision marker and HTML, including cache skew',async t=>{
  const dir=scratch(t)
  let home=sha,revision=sha,robots='index'
  const server=createServer((req,res)=>{
    const data={'/':'<html><head><meta name="robots" content="'+robots+'"><meta name="xiaoyi-revision" content="'+home+'"></head></html>',
      '/sitemap.xml':'<urlset></urlset>','/robots.txt':'User-agent: *\nAllow: /','/revision.txt':revision}
    res.end(data[req.url] ?? '')
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  t.after(()=>server.close())
  const run=()=>promisify(execFile)(process.execPath,[join(scripts,'verify-live.mjs'),'--allow-local-test',
    '--origin=http://127.0.0.1:'+server.address().port,'--revision='+sha,'--json'],{cwd:dir})
  assert.equal(JSON.parse((await run()).stdout).scope,'revision')
  home='b'.repeat(40)
  await assert.rejects(run,e=>e.code===1 && e.stdout.includes('Homepage revision mismatch'))
  home=sha;revision='old'
  await assert.rejects(run,e=>e.code===1 && e.stdout.includes('Deployment revision mismatch'))
  revision=sha;robots='noindex'
  await assert.rejects(run,e=>e.code===1 && e.stdout.includes('HTML robots noindex'))
})
test('local release rejects dirty files, changed artifact and stale remote',t=>{
  const dir=scratch(t),cwd=join(dir,'repo')
  mkdirSync(cwd)
  const write=(name,data)=>writeFileSync(join(cwd,name),data)
  const env={...process.env,RELEASE_BRANCH:'main',GIT_ALLOW_PROTOCOL:'file',GIT_CONFIG_GLOBAL:'/dev/null'}
  const call=(cmd,...args)=>execFileSync(cmd,args,{cwd,env,stdio:'pipe',encoding:'utf8'})
  const git=(...args)=>call('git',...args)
  const run=(...args)=>call(process.execPath,'scripts/release.mjs',...args)
  mkdirSync(join(cwd,'scripts'))
  for(const name of ['release','ux-evidence'])copyFileSync(join(scripts,name+'.mjs'),join(cwd,'scripts',name+'.mjs'))
  write('.gitignore','dist-live/\ndocs/internal/\n')
  write('package.json',JSON.stringify({name:'release-test',private:true,scripts:{'verify:local':'node --version','build:live':'node runner.mjs','deploy:check:live':'node --version'}}))
  write('runner.mjs',`import fs from 'node:fs';fs.mkdirSync('dist-live');fs.writeFileSync('dist-live/index.html','<html><head></head></html>')`)
  git('init','-q','-b','main')
  git('config','user.email','qa@example.invalid')
  git('config','user.name','Local Test')
  git('add','--','package.json','.gitignore','runner.mjs','scripts/release.mjs','scripts/ux-evidence.mjs')
  git('commit','-qm','sample')
  git('clone','--bare','-q',cwd,join(dir,'bare'))
  git('remote','add','origin',join(dir,'bare'))
  run()
  const revision=git('rev-parse','HEAD').trim()
  assert.equal(readFileSync(join(cwd,'dist-live/revision.txt'),'utf8').trim(),revision)
  run('--check')
  write('dist-live/index.html','old')
  assert.throws(()=>run('--check'),/snapshot differs/)
  write('new.txt','new')
  assert.throws(()=>run('--check'),/Uncommitted/)
  git('add','new.txt')
  git('commit','-qm','local')
  assert.throws(()=>run('--check'),/Remote branch differs/)
})

test('私有入口要求通用禁止收录指令，不能仅屏蔽单个爬虫',async t=>{
  const dir=scratch(t)
  writeFileSync(join(dir,'site.config.json'),JSON.stringify({...config,template:'app'}))
  let html='',header=''
  const server=createServer((req,res)=>{
    if(req.url==='/open/' && header)res.setHeader('X-Robots-Tag',header)
    res.end(({'/':'<head></head>','/open/':html,'/api/works/health':'{"ok":true}',
      '/sitemap.xml':'<urlset></urlset>','/robots.txt':'User-agent: *\nAllow: /'})[req.url])
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  t.after(()=>server.close())
  const run=()=>promisify(execFile)(process.execPath,[join(scripts,'verify-live.mjs'),'--allow-local-test',
    '--origin=http://127.0.0.1:'+server.address().port,'--health-only','--json'],{cwd:dir})
  const privateResult=out=>JSON.parse(out).results.find(r=>r.id==='private')
  for(const [body,directive,ok] of [
    ['<meta name="googlebot" content="noindex">','',false],
    ['','bingbot: noindex',false],['','',false],
    ['<meta content="noindex, nofollow" name="ROBOTS">','',true],['','noindex, nofollow',true],
  ]){
    html=body
    header=directive
    if(ok)assert.deepEqual(privateResult((await run()).stdout).issues,[])
    else await assert.rejects(run,e=>e.code===1 && privateResult(e.stdout).issues.join()==='Private page indexable')
  }
})
