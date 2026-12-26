/**
 * [INPUT]: 通过检查的正式或预览构建、许可文件与空的暂存路径。
 * [OUTPUT]: Vercel 纯静态 public 和路由配置，不含工程源码或本机证据。
 * [POS]: 为 Git 和手动发布分别暂存，预览不发布验证文件。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {copyFileSync,mkdirSync,readFileSync,readdirSync,writeFileSync,lstatSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import assert from 'node:assert/strict'

const preview=process.argv.includes('--preview')
const root=resolve(preview?'dist':'dist-live')
const stage=resolve(process.argv[2] || '')
const site=JSON.parse(readFileSync('site.config.json','utf8'))
assert.equal(site.environment,'production')
assert.equal(site.noindex,false)
assert.equal(site.site.url,'https://xiaoyi-starter.vercel.app')
const home=readFileSync(join(root,'index.html'),'utf8')
assert.equal(home.includes('noindex'),preview)
if (!preview) assert.ok(home.includes(`rel="canonical" href="${site.site.url}/"`))
mkdirSync(stage)
const output=join(stage,'public')
function copy(source,name){
  assert.ok(lstatSync(source).isFile(),name)
  const dest=join(output,name)
  mkdirSync(dirname(dest),{recursive:true})
  copyFileSync(source,dest)
}
const files=readdirSync(root,{recursive:true})
for(const name of files){
  if(name==='_headers' || name.startsWith('.vite/')) continue
  if(preview && /^[a-f0-9]{32}\.txt$/.test(name)) continue
  const source=join(root,name)
  if(lstatSync(source).isDirectory()) continue
  assert.ok(!name.startsWith('.') && !name.includes('/.') && !name.includes('internal/'),name)
  assert.match(name,/\.(?:html|js|css|woff2|png|svg|json|txt|webmanifest|xml)$/)
  copy(source,name)
}
copy('LICENSE','LICENSE.txt')
const fonts='src/assets/fonts/LICENSES'
for(const file of readdirSync(fonts).filter(f=>f.endsWith('-OFL.txt'))) copy(join(fonts,file),'licenses/'+file)
const policy=readFileSync(join(root,'_headers'),'utf8').trim().split(/\n\s*\n/)[0].split('\n').slice(1)
const headers=policy.map(line=>{
  const [key,...parts]=line.trim().split(':')
  return {key,value:parts.join(':').trim()}
})
assert.ok(headers.some(h=>h.key==='X-Frame-Options'))
assert.equal(headers.some(h=>h.key==='X-Robots-Tag'),preview)
const config={framework:null,outputDirectory:'public',trailingSlash:true,headers:[
  {source:'/(.*)',headers},
  {source:'/assets/(.*)',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]}
]}
const rules=JSON.parse(readFileSync('vercel.json','utf8'))
if(!preview) {
  assert.deepEqual(config.headers,rules.headers,'Vercel security and cache headers drifted')
  const revision=process.env.VERCEL_GIT_COMMIT_SHA
  if(revision){
    assert.match(revision,/^[a-f0-9]{40}$/)
    writeFileSync(join(output,'revision.txt'),revision)
  }
}
writeFileSync(join(stage,'vercel.json'),JSON.stringify(config,null,2)+'\n')
console.log('静态站暂存完成',stage)
