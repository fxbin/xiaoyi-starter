/**
 * [INPUT]: 已生成 Lite 站、操作员提交的草稿和看到的版本指纹。
 * [OUTPUT]: 私有待审记录。批准后原子替换站点目录数据。
 * [POS]: 只修改通用资源和专题。技能卡片、站点配置和发布流程独立。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash,randomUUID } from 'node:crypto'
import { existsSync,mkdirSync,readFileSync,realpathSync,renameSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateCard,validateCollections } from './skills-loader.mjs'
import { resourceUrl } from './directory-import.mjs'

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
function save(file,value) {
  const temp=file+'.'+randomUUID()
  writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600})
  renameSync(temp,file)
}

export function draft(input) {
  const {id,url,title,summary,check,category,tags,translations}=input
  if (typeof id!=='string' || id.length>120 || !/^[a-z0-9][a-z0-9./_-]*$/i.test(id)) throw new Error('请填写稳定的英文或数字 ID')
  return validateCard({id,kind:'resource',url:resourceUrl(url).href,title,summary,category,tags,translations,
    check:check?.trim() || summary},0)
}

export function reviewer(path) {
  const root=realpathSync(path)
  const info=read(join(root,'starter.json'))
  if (info.generator!=='xiaoyi-starter' || info.template!=='lite') throw new Error('请选择已生成的 Lite 目录站')
  const dataFile=join(root,'src/data/items.json')
  const queueFile=join(root,'docs/internal/directory-review.json')
  if (!readFileSync(join(root,'.gitignore'),'utf8').split(/\r?\n/).some(line=>/^\/?docs\/internal\/?$/.test(line.trim()))) {
    throw new Error('请在目标站 .gitignore 保留 docs/internal/')
  }
  for(const part of ['docs','docs/internal', 'docs/internal/directory-review.json','src/data/items.json']) {
    const dest=join(root,part)
    if (existsSync(dest) && realpathSync(dest)!==dest) throw new Error('拒绝通过符号链接写入')
  }
  function state() {
    const {site,brand}=read(join(root,'site.config.json'))
    const data=read(dataFile)
    const queue=existsSync(queueFile)?read(queueFile):[]
    return {site,name:brand.name,data,queue,revision:hash([site,data,queue])}
  }
  function change({action,revision,input,key,targetId}) {
    const current=state()
    if (revision!==current.revision) throw new Error('内容已变化，请刷新并重新核对')
    const {queue,data}=current
    const now=new Date().toISOString()
    const row=queue.find(r=>r.key===key && r.status==='pending')
    if (action==='submit') {
      if (key && !row) throw new Error('待审记录不存在')
      const target=row?row.targetId:targetId
      const collection=row?row.collection:input.kind==='collection'
      const before=collection?data.collections?.find(g=>g.slug===target):data.items.find(i=>i.id===target)
      if (target && (!before || (!collection && before.kind!=='resource'))) throw new Error('仅可纠正已有通用资源或专题')
      if (row && row.base!==hash(before??null)) throw new Error('原文已变更，请退回后重建')
      const item=collection?validateCollections([input],data.items)[0]:draft(input)
      if (target && target!==(collection?item.slug:item.id)) throw new Error('纠错须保留原 ID')
      const next={key:key||randomUUID(),targetId:target||'',collection,item,base:hash(before??null),status:'pending',updated:now}
      if (row) Object.assign(row,next)
      else queue.unshift(next)
    } else if (row && ['approve','reject'].includes(action)) {
      if (action==='approve') {
        const {item,collection,targetId:id}=row
        if (collection) data.collections??=[]
        const list=collection?data.collections:data.items
        const index=id?list.findIndex(r=>(collection?r.slug:r.id)===id):-1
        if (hash(list[index]??null)!==row.base) throw new Error('原文已变更，请退回后重建')
        if (collection) validateCollections([item],data.items)
        else {
          resourceUrl(item.source)
          if (list.some((r,i)=>i!==index && (r.id===item.id || r.source===item.source))) throw new Error('资源 ID 或网址重复')
        }
        if (list.some((r,i)=>i!==index && r.slug===item.slug)) throw new Error('路径重复')
        if (index===-1) list.push(item)
        else list[index]=item
        data.count=data.items.length
        data.asOf=now.slice(0,10)
        data.isSampleDataset=data.items.some(r=>r.isSample)
        if (!data.isSampleDataset) data.originLabel=`Local directory (${data.count} entries)`
        save(dataFile,data)
        row.status='approved'
      } else row.status='rejected'
      row.updated=now
    } else throw new Error('无效操作或已审核')
    mkdirSync(join(root,'docs/internal'),{recursive:true})
    save(queueFile,queue)
    return state()
  }
  return {state,change}
}
