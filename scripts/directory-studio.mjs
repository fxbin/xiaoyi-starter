#!/usr/bin/env node
/**
 * [INPUT]: 本机 Lite 站目录和可选本地模型名。
 * [OUTPUT]: 仅回环地址可用的审核页面和同源 JSON 操作。
 * [POS]: 母工程手动运行。生成器不复制后台代码。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {extractMetadata,limitedText,metadata,suggest} from './lib/directory-import.mjs'
import {draft,reviewer} from './lib/directory-review.mjs'
const {values}=parseArgs({options:{target:{type:'string'},model:{type:'string'},port:{type:'string'}}})
if (!values.target) throw new Error('pnpm directory:studio --target ../my-directory [--model name]')
const db=reviewer(values.target)
const html=readFileSync(new URL('./studio/index.html',import.meta.url))
const js=readFileSync(new URL('./studio/editor.js',import.meta.url))
let origin
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'")
  if ('http://'+req.headers.host!==origin) return res.writeHead(403).end()
  if (req.method==='GET' && req.url==='/') return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(html)
  if (req.method==='GET' && req.url==='/editor.js') return res.writeHead(200,{'Content-Type':'text/javascript;charset=utf-8'}).end(js)
  if (req.url!=='/api' || req.method!=='POST' || req.headers.origin!==origin ||
      req.headers['content-type']!=='application/json') return res.writeHead(403).end()
  res.setHeader('Content-Type','application/json')
  try {
    const request=JSON.parse(await limitedText(req))
    const {action,input}=request
    if (action==='extract') return res.end(JSON.stringify(extractMetadata(input.fragment)))
    if (action==='metadata') return res.end(JSON.stringify(await metadata(input.url)))
    if (action==='suggest') {
      const fields=await suggest(values.model,input,db.state().site)
      const item=draft({...input,...fields})
      return res.end(JSON.stringify({tags:item.tags,category:item.category,translations:item.translations}))
    }
    const result=action==='state'?db.state():db.change(request)
    res.end(JSON.stringify({...result,model:values.model||''}))
  } catch(err) {
    res.writeHead(400).end(JSON.stringify({error:err.message}))
  }
})
server.listen(Number(values.port??0),'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port
  console.log('目录运营台 '+origin+'/')
})
