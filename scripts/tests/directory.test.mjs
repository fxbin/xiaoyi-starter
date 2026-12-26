/**
 * [INPUT]: 母工程生成器、临时 Lite 站、网页片段与模拟本机模型。
 * [OUTPUT]: 核对语言词典、专题页面、可见性边界和审核冲突。
 * [POS]: 离线回归。使用临时文件，不连接外部服务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {planOrCreateSite} from '../lib/generator.mjs'
import {checkedAddress,extractMetadata,limitedText,resourceUrl,suggest} from '../lib/directory-import.mjs'
import {reviewer,draft} from '../lib/directory-review.mjs'
import {validateCollections} from '../lib/skills-loader.mjs'

const locales=['en','zh-CN','ja','ko','de','es','fr','pt-BR']
const sample={id:'notes',title:'Reading notes',summary:'Collect reading notes and organize a bibliography.',category:'Writing',url:'https://example.org/notes',tags:['reading']}
async function generate(t,name='directory') {
  const dir=mkdtempSync(join(tmpdir(),'xy-review-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const targetPath=join(dir,'site')
  await planOrCreateSite({configPath:`examples/${name}-eight.json`,targetPath,
    ...(name==='directory'?{dataPath:'examples/curated-data.json'}:{})})
  return targetPath
}
test('each generated static template provides eight complete UI and control dictionaries',async t=>{
  for (const name of ['directory','wiki','tool']) {
    const dir=await generate(t,name)
    const config=JSON.parse(readFileSync(join(dir,'site.config.json')))
    assert.deepEqual(config.site.supportedLocales,locales)
    const lib=file=>import(pathToFileURL(join(dir,'src/lib',file)).href)
    const messages=await lib('messages.ts')
    const dict=messages.LITE_MESSAGES??messages.TOOL_MESSAGES??messages.WIKI_MESSAGES
    const {controls}=await lib('controls.ts')
    const {languageMenu}=await lib('language-menu.ts')
    const tokens=text=>(text.match(/\{[\w-]+\}/g)??[]).sort()
    for(const code of locales) {
      for (const [src,copy] of [[dict.en,dict[code]],[controls('en'),controls(code)]]) {
        assert.deepEqual(Object.keys(copy).sort(),Object.keys(src).sort())
        for(const field in src) {
          assert.ok(copy[field].trim())
          assert.deepEqual(tokens(copy[field]),tokens(src[field]),code+' '+field)
        }
      }
      const menu=languageMenu(config,code,'/example/','Language')
      assert.equal(menu.match(/hreflang=/g).length,8)
      assert.equal(menu.match(/aria-current=/g).length,1)
      assert.match(menu,/\/pt-BR\/example\//)
    }
    config.site.supportedLocales=['en']
    assert.equal(languageMenu(config,'en','/','Language'),'')
    config.site.supportedLocales=['en','ko']
    assert.doesNotMatch(languageMenu(config,'en','/','Language'),/popover/)
    assert.equal(existsSync(join(dir,'scripts/directory-studio.mjs')),false)
  }
})
test('localized collections keep order, links, alternate languages, sitemap and related resources',async t=>{
  const root=await generate(t)
  const {data}=reviewer(root).state()
  const config=JSON.parse(readFileSync(join(root,'site.config.json')))
  Object.assign(config.site,{url:'https://fieldindex.org'})
  Object.assign(config,{environment:'production',noindex:false,allowIndexingInProduction:true})
  const {buildAllLitePages}=await import(pathToFileURL(join(root,'src/render/pages.ts')).href)
  const {pages,resources}=buildAllLitePages(config,data,'live',{cssHref:'/style.css'})
  const html=path=>pages.find(p=>p.route===path).html
  const group=html('/zh-CN/collections/first-site/')
  assert.match(group,/从零搭建第一个网站/)
  assert.match(group,/小乙建站模板[\s\S]*Markdown 指南/)
  assert.match(group,/hreflang="fr"/)
  assert.match(resources['sitemap.xml'],/de\/collections\/first-site\//)
  assert.match(html('/zh-CN/skills/xiaoyi-starter/'),/相关推荐[\s\S]*Markdown 指南/)
  assert.match(html('/zh-CN/'),/zh-CN\/collections\/first-site\//)
  const [collection]=data.collections
  for (const change of [{slug:'../private'},{itemIds:['void']},{itemIds:['mdn','mdn']}]) {
    assert.throws(()=>validateCollections([{...collection,...change}],data.items))
  }
})
test('URL extraction limits input and refuses credentials, literals, local addresses and mixed DNS',async()=>{
  for (const value of ['http://example.org','https://a:b@example.org','https://example.org:8000','https://[::1]/','https://127.1','https://my.local']) assert.throws(()=>resourceUrl(value))
  const resolve=async()=>[{address:'1.1.1.1'}]
  assert.equal(await checkedAddress('example.org',resolve),'1.1.1.1')
  for (const address of ['127.0.0.1','10.0.0.1','169.254.169.254','100.64.8.1','198.18.17.254','192.168.0.2','::1']) {
    await assert.rejects(checkedAddress('example.org',async()=>[...await resolve(),{address}]))
  }
  assert.deepEqual(extractMetadata('<title>backup</title><script>bad()</script><meta content="A &amp; B" property="og:title"><meta name=description content="Guide">'),{title:'A & B',summary:'Guide'})
  await assert.rejects(limitedText([Buffer.alloc(100)],99))
})
test('AI is opt-in and can only propose editorial fields for configured languages',async()=>{
  const site={supportedLocales:['en','fr'],defaultLocale:'en'}
  await assert.rejects(suggest('',sample,site),/model/)
  const reply={category:'Books',tags:['notes'],translations:{fr:{title:'Lecture',summary:'Notes de lecture.'}},url:'https://invalid.example',tested:true}
  const proposal=await suggest('mock',sample,site,async (url,options)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/generate')
    assert.equal(options.redirect,'error')
    assert.ok(!options.body.includes(sample.url))
    return Response.json({response:JSON.stringify(reply)})
  })
  const result=draft({...sample,...proposal})
  assert.equal(result.source,sample.url)
  assert.equal(result.tested,false)
  assert.equal(result.translations.fr.title,'Lecture')
  await assert.rejects(suggest('mock',sample,site,async()=>Response.json({response:'{"translations":{}}'})),/fr/)
})
test('approval writes only the reviewed revision, rejects stale edits and preserves private drafts',async t=>{
  const root=await generate(t)
  const db=reviewer(root)
  const file=join(root,'src/data/items.json')
  const initial=readFileSync(file,'utf8')
  const old=db.state()
  const change=(action,details)=>db.change({action,revision:db.state().revision,...details})
  const first=change('submit',{input:sample}).queue[0]
  assert.equal(readFileSync(file,'utf8'),initial)
  assert.throws(()=>db.change({action:'approve',key:first.key,revision:old.revision}),/变化/)
  change('reject',{key:first.key})
  assert.equal(readFileSync(file,'utf8'),initial)
  const {key}=change('submit',{input:sample}).queue[0]
  change('approve',{key})
  assert.throws(()=>change('approve',{key}))
  assert.equal(db.state().data.count,4)
  const conflict=change('submit',{input:sample}).queue[0]
  assert.throws(()=>change('approve',{key:conflict.key}),/重复/)
  const edit=change('submit',{input:{...sample,title:'Update'},targetId:sample.id}).queue[0]
  const data=db.state().data
  data.items.at(-1).title='Manual correction'
  writeFileSync(file,JSON.stringify(data))
  assert.throws(()=>change('approve',{key:edit.key}),/原文/)
  assert.equal(db.state().data.items.at(-1).title,'Manual correction')
})
