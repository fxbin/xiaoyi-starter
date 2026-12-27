/**
 * [INPUT]: Worker 运行时、显式的 APP_ORIGIN、DB 与 ASSETS 绑定。
 * [OUTPUT]: 在同源提供作品接口。出错不返回数据库内容。
 * [POS]: 只响应作品 API，静态资源与页面交给 ASSETS。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import site from '../site.config.json' with {type:'json'}
import { handleWork } from './works.mjs'
export default {
  async fetch(request,env) {
    if(!new URL(request.url).pathname.startsWith('/api/'))return env.ASSETS.fetch(request)
    try{
      if(env.APP_ORIGIN!==new URL(site.site.url).origin)throw Error('Origin mismatch')
      return await handleWork(request,env.DB,site.studio,env.APP_ORIGIN)
    }catch{
      return new Response('Unavailable',{status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}})
    }
  }
}
