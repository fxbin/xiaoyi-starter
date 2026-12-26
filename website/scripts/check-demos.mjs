/**
 * [INPUT]: 运行中的本站回环地址、六份预览配置、桌面与手机视口。
 * [OUTPUT]: 八语演示、下载、复制和专题跳转的本地检查结果。
 * [POS]: 在 verify:local 后单独执行。只访问本机并拒绝第三方请求。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {currentEvidence} from './ux-evidence.mjs'

const origin=process.argv[2]??'http://127.0.0.1:4287'
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
const out='docs/internal/demos'
mkdirSync(out,{recursive:true})
const evidence=currentEvidence(process.cwd())
const {items}=JSON.parse(readFileSync('src/data/items.json','utf8'))
const browser=await chromium.launch({channel:'chrome'})
const results=[],errors=[]
try {
 for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,permissions:['clipboard-read','clipboard-write']})
  await ctx.route('**/*',route=>{
   const u=route.request().url()
   if(u.startsWith(origin+'/') || u.startsWith('blob:'))return route.continue()
   errors.push('Unexpected network request')
   return route.abort()
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(4000)
  page.on('pageerror',err=>errors.push(err.message))
  const go=async path=>{
   const response=await page.goto(origin+path,{waitUntil:'load'})
   assert.equal(response.status(),200)
   assert.ok((await page.locator('meta[name=robots]').getAttribute('content')).includes('noindex'))
   await page.evaluate(()=>document.fonts.ready)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path)
  }
  for(const locale of JSON.parse(readFileSync('site.config.json','utf8')).site.supportedLocales){
   const home=locale==='en'?'/':'/'+locale+'/'
   await go(home)
   const capture=async name=>page.screenshot({path:`${out}/${name}-${locale}-${width}.png`,animations:'disabled'})
   await capture('home')
   await page.locator('.language-trigger').click()
   assert.equal(await page.locator('#language-options a:visible').count(),8)
   assert.equal(await page.locator('#language-options [aria-current]').getAttribute('lang'),locale)
   await capture('menu')
   await page.keyboard.press('Escape')
   assert.ok(await page.locator('#language-options').isHidden())
   assert.equal(await page.locator('.card-title').count(),6)
   const filter=page.locator('[data-search-input]')
   await filter.fill('markdown')
   assert.equal(await page.locator('.card-title:visible').count(),1)
   await filter.fill('')
   assert.equal(await page.locator('.groups a').count(),3)
   for(const link of await page.locator('.groups a').evaluateAll(links=>links.map(a=>a.getAttribute('href')))){
    await go(link)
    assert.ok(await page.locator('.card-title').count()>=2)
   }
   await go(home+'about/')
   for(const item of items){
    await go(home+'templates/'+item.slug+'/')
    assert.equal(await page.locator('h1').textContent(),item.translations?.[locale]?.title??item.title)
    const form=page.locator('[data-demo]')
    const text=async()=>form.locator('output').textContent()
    if(item.name==='directory'){
     await form.locator('select').selectOption('code')
     assert.equal(await form.locator('li:visible').count(),2)
     await capture('directory')
    }else if(item.name==='wiki'){
     await form.locator('input').fill('Markdown')
     assert.equal(await form.locator('details:visible').count(),1)
     await form.locator('summary:visible').click()
     assert.ok(await form.locator('details[open]').isVisible())
    }else if(item.name==='tool-i18n'){
     await form.locator('textarea').fill('  Kyoto\n京都\n\n Kyoto ')
     assert.equal(await text(),'Kyoto\n京都')
     const dl=page.waitForEvent('download')
     await form.locator('button').click()
     assert.equal(readFileSync(await (await dl).path(),'utf8'),'Kyoto\n京都')
    }else if(item.name==='saas-app'){
     await form.locator('input[name=hours]').fill('3')
     assert.match(await text(),/225/)
    }else if(item.name==='wiki-game'){
     await form.locator('[name=qty]').fill('5')
     assert.deepEqual(await form.locator('[data-unit]').allTextContents(),['10','15'])
     await form.locator('[type=checkbox]').first().check()
     assert.match(await text(),/1 \/ 2/)
    }else if(item.name==='wiki-farm'){
     await form.locator('input').fill('20')
     assert.match(await text(),/25, 28/)
     await form.locator('input').fill('29')
     assert.doesNotMatch(await text(),/25, 28/)
    }
    const dl=page.waitForEvent('download')
    await page.locator('a[data-download-link]').click()
    const file=await dl
    assert.equal(file.suggestedFilename(),item.name+'.json')
    assert.deepEqual(readFileSync(await file.path()),readFileSync('public/'+item.name+'.json'))
    await page.locator('[data-copy-id]').click()
    await page.waitForFunction(()=>document.querySelector('[data-copy-id]')?.dataset.copied==='true')
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await page.locator('.setup pre').textContent())
    if(item.name==='directory'){
      const target=locale==='en'?'de':'en'
      await page.locator('.language-trigger').click()
      await page.locator('#language-options a[lang="'+target+'"]').click()
      await page.waitForURL(origin+(target==='en'?'/':'/de/')+'templates/'+item.slug+'/')
      assert.equal(await page.locator('html').getAttribute('lang'),target)
    }
    results.push([width,locale,item.name])
   }
  }
  await ctx.close()
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(evidence,currentEvidence(process.cwd()))
 writeFileSync(out+'/report.json',JSON.stringify({evidence,results,errors},null,2))
 console.log('Verified interactive demos and downloads:',results.length)
}finally{await browser.close()}
