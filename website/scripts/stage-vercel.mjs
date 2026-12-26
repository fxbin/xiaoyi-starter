/**
 * [INPUT]: 已通过上线检查的 dist-live、许可文件与空的暂存路径。
 * [OUTPUT]: Vercel 纯静态 public 和路由配置，不含工程源码或本机证据。
 * [POS]: 在正式构建和 CLI 上传之间隔离工作目录。此脚本不执行发布。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {copyFileSync,mkdirSync,readFileSync,readdirSync,writeFileSync,lstatSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import assert from 'node:assert/strict'

const root=resolve('dist-live')
const stage=resolve(process.argv[2] || '')
const site=JSON.parse(readFileSync('site.config.json','utf8'))
assert.equal(site.environment,'production')
assert.equal(site.noindex,false)
assert.equal(site.site.url,'https://xiaoyi-starter.vercel.app')
const home=readFileSync(join(root,'index.html'),'utf8')
assert.ok(home.includes(`rel="canonical" href="${site.site.url}/"`))
assert.ok(!home.includes('noindex'))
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
assert.ok(!headers.some(h=>h.key==='X-Robots-Tag'))
const config={framework:null,outputDirectory:'public',trailingSlash:true,headers:[
  {source:'/(.*)',headers},
  {source:'/assets/(.*)',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]}
]}
writeFileSync(join(stage,'vercel.json'),JSON.stringify(config,null,2)+'\n')
console.log('静态站暂存完成',stage)
