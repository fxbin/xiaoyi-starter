/**
 * [INPUT]: 站点目录与构建期 HTML。
 * [OUTPUT]: 每个工具可达，私人入口无索引，纯前端不引入分享服务。
 * [POS]: 在生成站独立运行，不访问外部服务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {buildAllToolPages} from '../src/render/static-pages.ts'
import config from '../site.config.json' with {type:'json'}
test('studio routes and privacy',()=>{
  const {pages,resources}=buildAllToolPages(config,'preview',{cssHref:'/style.css',appScript:'/main.js'})
  for(const page of config.studio.pages)assert(pages.find(p=>p.route==='/'+page.slug+'/')?.html.includes('/main.js'))
  assert(!pages.some(p=>p.html.includes('list-input')))
  assert(!resources['sitemap.xml'].includes('/open/'))
  assert(!resources['llms.txt'].includes('/open/'))
  assert.equal(existsSync('server/works.mjs'),config.template==='app')
  if(config.template==='app')assert.match(pages.find(p=>p.route==='/open/').html,/noindex, nofollow/)
})
