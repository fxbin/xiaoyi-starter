/**
 * [INPUT]: 已构建的无商业功能 Wiki 预览、静态资源和各语言搜索索引。
 * [OUTPUT]: 独立离线目录。将根链接改为相对文件，并内嵌本地搜索索引。
 * [POS]: 只读 dist，结果写入每次新建的内部目录，不进入发布流水线。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync,copyFileSync} from 'node:fs'
import {join,dirname,relative,resolve,sep} from 'node:path'
import {escapeHtml} from '../src/lib/seo.ts'

const site=JSON.parse(readFileSync('site.config.json','utf8'))
if(site.template!=='wiki' || site.environment!=='preview' || site.features?.ads || site.features?.payments || site.metrics?.enabled) throw new Error('Offline export requires a standalone Wiki preview')
const src=resolve('dist')
const read=rel=>readFileSync(join(src,rel),'utf8')
if(!read('index.html').includes('data-env="preview"')) throw new Error('Run pnpm build first')
mkdirSync('docs/internal',{recursive:true})
const out=mkdtempSync('docs/internal/offline-')
function convert(file) {
  const prefix=('../'.repeat(file.split(sep).length-1) || './')
  const local=url=>url.replace(/^\/(?!\/)([^?#]*)/,(_,path)=>prefix+path+(!path || path.endsWith('/')?'index.html':''))
  if(file.endsWith('.css')) return read(file).replace(/url\((["']?)(\/(?!\/)[^"')]+)\1\)/g,(_,q,url)=>'url('+q+local(url)+q+')')
  return read(file)
    .replace(/(href|src)="(\/(?!\/)[^"]*)"/g,(_,attr,url)=>attr+'="'+local(url)+'"')
    .replaceAll('<script type="module" src=', '<script defer src=')
    .replace(/data-wiki-search data-search-index="(\/[a-zA-Z0-9/-]*search-index\.json)"/g,(_,index)=>{
      const entries=JSON.parse(read(index.slice(1)))
      for (const item of entries) item.href=local(item.href)
      return 'data-wiki-search data-offline-index="'+escapeHtml(JSON.stringify(entries))+'"'
    })
}
for(const entry of readdirSync(src,{recursive:true,withFileTypes:true})) {
  const file=relative(src,join(entry.parentPath,entry.name))
  if(!entry.isFile() || file.split(sep).some(part=>part.startsWith('.'))) continue
  const target=join(out,file)
  mkdirSync(dirname(target),{recursive:true})
  if(/\.(html|css)$/.test(file)) writeFileSync(target,convert(file))
  else copyFileSync(join(src,file),target)
}
console.log(resolve(out,'index.html'))
