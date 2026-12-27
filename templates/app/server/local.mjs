/**
 * [INPUT]: 回环 HTTP 请求、生成站配置、SQLite 文件或测试内存库。
 * [OUTPUT]: 将 Node 请求转换为 Fetch 请求，复用 D1 的 SQL 调用形式。
 * [POS]: 仅本地预览。不会打开线上数据库。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync,readFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { handleWork } from './works.mjs'

export function openStore(memory) {
  if(!memory)mkdirSync('.local-data',{recursive:true,mode:0o700})
  const db=new DatabaseSync(memory?':memory:':'.local-data/works.sqlite')
  db.exec(readFileSync('migrations/0001_works.sql','utf8'))
  return {close:()=>db.close(),prepare(sql){
    const stmt=db.prepare(sql)
    const call=(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})
    return {...call(),bind:call}
  }}
}
export function localHandler(memory){
  const db=openStore(memory)
  const {studio}=JSON.parse(readFileSync('site.config.json','utf8'))
  return async(req,res)=>{
    const host='127.0.0.1:'+req.socket.localPort
    if (req.headers.host!==host) {res.writeHead(400);res.end();return}
    const origin='http://'+host
    const request=new Request(origin+req.url,{method:req.method,headers:req.headers,
      ...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})})
    const result=await handleWork(request,db,studio,origin)
    res.writeHead(result.status,Object.fromEntries(result.headers))
    res.end(await result.text())
  }
}
