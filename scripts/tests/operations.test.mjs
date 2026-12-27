/**
 * [INPUT]: 模拟许可、临时数据库和目录数据。
 * [OUTPUT]: 验证统计边界、资源协议、产品事件与设计选项。
 * [POS]: 本地单元测试，不访问外部服务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import metrics from '../../templates/shared/scripts/outcome-worker.mjs'
import { loadDirectoryDataset } from '../lib/skills-loader.mjs'
import { validateAndNormalizeConfig } from '../lib/config-schema.mjs'

const read = path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8')
test('汇总只接受同源固定事件，禁止输入、订单和测试环境',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(read('templates/shared/scripts/metrics.sql'))
  const origin='https://site.invalid'
  const env={CHANNEL:'production',SITE_ORIGIN:origin,REVISION:'demo',METRICS:{
    prepare(sql){ return {bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})} },
  }}
  const send=(body,host=origin,mode='production')=>metrics.fetch(new Request(origin+'/api/outcomes',{
    method:'POST',body,headers:{origin:host,'content-length':String(body.length)},
  }),{...env,CHANNEL:mode})
  for(const event of ['payment_succeeded','query=private','article_yes extra','tool_processed']) assert.equal((await send(event)).status,400)
  assert.equal((await send('page_view','https://other.invalid')).status,400)
  assert.equal((await send('page_view',origin,'preview')).status,503)
  for(let i=0;i<2;i++) assert.equal((await send('copy_succeeded')).status,204)
  assert.equal(db.prepare('SELECT total FROM outcomes').get().total,2)
})
test('未授权不统计，授权后按页面去重，撤回后停止',()=>{
  const window=new EventTarget()
  const location=new URL('https://site.invalid/?q=private')
  const sent=[]
  const document={currentScript:{dataset:{origin:location.origin}},documentElement:{dataset:{env:'live'}},querySelector:()=>null}
  runInNewContext(read('templates/shared/scripts/consent-bridge.js'),{window,document,Event})
  runInNewContext(read('templates/shared/scripts/outcomes.js'),{window,document,location,navigator:{},fetch:async(url,opts)=>sent.push([url,opts.body])})
  const fire=detail=>window.dispatchEvent(new CustomEvent('xiaoyi:outcome',{detail}))
  let change
  window.xiaoyiConsent.connect({openPreferences(){},subscribe:callback=>{change=callback}})
  fire('page_view')
  change({ads:true})
  assert.equal(sent.length,0)
  change({metrics:true})
  fire('article_no')
  fire('article_no')
  fire('secret')
  change({})
  fire('checkout_started')
  assert.deepEqual(sent,[['/api/outcomes','page_view'],['/api/outcomes','article_no']])
})
test('通用目录按来源域名显示，拒绝非 HTTPS 资源', t=>{
  const dir=mkdtempSync(join(tmpdir(),'xy-data-'))
  t.after(()=>rmSync(dir,{force:true,recursive:true}))
  const path=join(dir,'catalog.json')
  const load=url=>{
    writeFileSync(path,JSON.stringify({items:[{kind:'resource',id:'one',category:'Type',title:'Readable type',summary:'Fonts',url}]}))
    return loadDirectoryDataset({explicitDataPath:path}).items[0]
  }
  assert.equal(load('https://type.invalid/').repository,'type.invalid')
  assert.throws(()=>load('file:///private/test'))
})
test('设计方向、静态统计与部署版本必须匹配',()=>{
  const raw=JSON.parse(read('examples/text-tool.json'))
  assert.throws(()=>validateAndNormalizeConfig({...raw,theme:{direction:'unknown'}},'tool'),/direction/)
  assert.throws(()=>validateAndNormalizeConfig({...raw,metrics:{enabled:true}},'tool'),/revision/)
})

test('创作事件须经同意并在客户端、服务端双重登记，正文不得成为事件',async()=>{
  const window=new EventTarget()
  const location=new URL('https://site.invalid/')
  const sent=[]
  const document={currentScript:{dataset:{origin:location.origin,events:'product_opened'}},documentElement:{dataset:{env:'live'}}}
  runInNewContext(read('templates/shared/scripts/outcomes.js'),{window,document,location,navigator:{},fetch:async(_,opts)=>sent.push(opts.body)})
  const signal=detail=>window.dispatchEvent(new CustomEvent('xiaoyi:outcome',{detail}))
  signal('product_opened')
  window.xiaoyiMetricsConsent=true
  signal('product_opened')
  signal('product_opened')
  signal('product_other')
  signal({name:'product_opened',body:'text'})
  assert.deepEqual(sent,['product_opened'])
  const seen=[]
  const env={CHANNEL:'production',SITE_ORIGIN:location.origin,REVISION:'rc',METRICS:{
    prepare(){return {bind:(...args)=>({run:()=>seen.push(args)})}}
  }}
  const send=()=>metrics.fetch(new Request(location.origin+'/api/outcomes',{method:'POST',
    body:sent[0],headers:{origin:location.origin,'content-length':String(sent[0].length)}}),env)
  assert.equal((await send()).status,400)
  env.PRODUCT_EVENTS='product_opened'
  assert.equal((await send()).status,204)
  assert.deepEqual(seen[0].slice(1),['rc','product_opened'])
})
