/**
 * [INPUT]: 本机预览指纹、独立站产物、Chrome 与 Playwright。
 * [OUTPUT]: 剪贴板并发、创作任务、跨会话交付、六档视口截图、纯色对比度、游戏合成、农场收成、送礼与基线比对。
 * [POS]: 隔离浏览器禁止外部请求，付费仅使用本地模拟。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { currentEvidence, taskComplete } from './ux-evidence.mjs'
import { inspectUI } from './ui-audit.mjs'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { target:{type:'string'}, origin:{type:'string'}, baseline:{type:'boolean'}, themes:{type:'boolean'} } })
const root = resolve(values.target || '.')
const starter = JSON.parse(readFileSync(join(root,'starter.json')))
const template = starter.generator==='a7s-builder' ? 'saas' : starter.template
assert.ok(['wiki','tool','app','lite','saas'].includes(template))
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const out=join(root,'docs/internal/ux')
mkdirSync(out,{recursive:true})
const evidence=currentEvidence(root)
const paid=evidence.mode==='paid'
let server
async function start() {
  if (template==='saas') {
    assert.match(values.origin ?? '',/^http:\/\/127\.0\.0\.1:\d+\/?$/,'Provide a local --origin')
    return new URL(values.origin).origin+'/'
  }
  assert.ok(existsSync(join(root,'dist/index.html')),'Run pnpm build first')
  server=spawn(process.execPath,['scripts/preview.mjs','--port',paid?'4295':'0',...(paid?['--local-payments']:[]),...(template==='app'?['--app','--ephemeral']:[])],{cwd:root})
  return new Promise((ok,fail)=>{
    const timer=setTimeout(()=>fail(new Error('Preview timed out')),10000)
    server.on('exit',()=>{clearTimeout(timer);fail(new Error('Preview closed'))})
    server.stdout.on('data',buf=>{
      const url=String(buf).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
      if(url){clearTimeout(timer);ok(url)}
    })
  })
}
const report={template,evidence,viewports:[],tasks:[],errors:[],changed:[]}
const pending=[]
const hash=data=>createHash('sha256').update(data).digest('hex')
async function capture(page,name) {
  await page.evaluate(()=>document.fonts.ready)
  const file=join(out,name+'.png')
  const base=join(out,name+'.baseline.png')
  const png=await page.screenshot({path:file,animations:'disabled',caret:'hide'})
  if(values.baseline) pending.push([file,base])
  else if(existsSync(base) && hash(readFileSync(base))!==hash(png)) report.changed.push(name)
}
// 只在独立测试页模拟延迟。不要读取系统剪贴板。
async function checkClipboard(page,width) {
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      readText:()=>new Promise(resolve=>{window.finishPaste=resolve}),
      writeText:()=>new Promise(resolve=>{window.finishCopy=resolve}),
    }})
  })
  try {
    await page.fill('#list-input','Original')
    await page.click('[data-action=paste]')
    await page.fill('#list-input','Edited')
    await page.evaluate(()=>window.finishPaste('Earlier'))
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    assert.equal(await page.inputValue('#list-input'),'Edited')
    if(width<861) await page.click('.jump-result')
    await page.click('.pane-actions [data-action=copy]')
    if(width<861) await page.locator('.pane-switch button').first().click()
    await page.fill('#list-input','Changed')
    await page.evaluate(()=>window.finishCopy())
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    assert.equal(await page.locator('.pane-actions [data-action=copy]').getAttribute('data-copied'),'false')
    await page.click('[data-action=paste]')
    await page.evaluate(()=>window.finishPaste('Fresh'))
    await page.waitForFunction(()=>document.querySelector('#list-input').value==='Fresh')
    await page.click('[data-undo]')
    assert.equal(await page.inputValue('#list-input'),'Changed')
  } finally {
    await page.evaluate(()=>{
      delete navigator.clipboard
      delete window.finishPaste
      delete window.finishCopy
    })
  }
}

async function tool(page,width) {
  await checkClipboard(page,width)
  const result=page.locator('#list-output')
  const sample='Ada\nAda\n李'
  await page.fill('#list-input',sample)
  await page.click('[data-action=clear]')
  assert.equal(await page.inputValue('#list-input'),'')
  await page.click('[data-undo]')
  assert.equal(await page.inputValue('#list-input'),sample)
  if(width<861) await page.click('.jump-result')
  assert.equal(await result.inputValue(),'Ada\n李')
  const [txt]=await Promise.all([page.waitForEvent('download'),page.click('.pane-actions [data-action=download]')])
  assert.equal(readFileSync(await txt.path(),'utf8').replace(/^\uFEFF/,''),'Ada\n李')
  if(width<861) await page.locator('.pane-switch button').first().click()
  const top=[]
  for(const n of [100,1000,10000]){
    await page.locator('#list-input').evaluate((el,count)=>{
      const rows=Array.from({length:count},(_,i)=>'Line '+i).join('\n')
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,rows)
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },n)
    await page.waitForFunction(count=>document.querySelector('#list-output').value.endsWith('Line '+(count-1)),n)
    assert.equal(await page.locator('tbody tr').count(),25)
    if(paid) top.push(await page.locator('[data-action=checkout]').evaluate(e=>Math.round(e.getBoundingClientRect().top+scrollY)))
  }
  if(paid) assert.ok(Math.max(...top)-Math.min(...top)<60,'Checkout moved with list length')
  await page.locator('.diff-nav button').last().click()
  assert.equal(await page.locator('tbody td').first().textContent(),'26')
  if(width<861) await page.locator('.pane-switch button').last().click()
  assert.ok(await result.isVisible())
  assert.equal((await result.inputValue()).split('\n').length,10000)
  await capture(page,'output-'+width)
  if(paid){
    const panel=page.locator('[data-pass]')
    await panel.locator('[data-action=checkout]').click()
    await panel.getByText('Simulate payment',{exact:true}).click()
    const download=panel.locator('[data-action=download]')
    await download.waitFor()
    const token=await panel.locator('[data-recovery]').inputValue()
    assert.equal(token.length,64)
    const [file]=await Promise.all([page.waitForEvent('download'),download.click()])
    assert.match(readFileSync(await file.path(),'utf8'),/Line 9999/)
    await page.reload()
    await download.waitFor()
    assert.ok(await download.isDisabled())
    await page.evaluate(()=>localStorage.clear())
    await page.reload()
    await panel.locator('[data-safe] summary').click()
    await panel.locator('[data-recovery]').fill(token)
    await panel.locator('[data-restore]').click()
    await download.waitFor()
    await panel.getByText('Simulate refund',{exact:true}).click()
    await download.waitFor({state:'hidden'})
  }
  report.tasks.push({width,rows:10000,checkoutTop:top,simulation:paid})
}
async function crafting(page,width) {
  const filter=page.locator('[data-group]').nth(1)
  await filter.click()
  const group=await filter.getAttribute('data-group')
  const cards=page.locator('.game-entry:visible')
  assert.ok(await cards.count()>0)
  assert.ok(await cards.evaluateAll((els,k)=>els.every(el=>el.dataset.kind===k),group))
  await page.locator('[data-group]').first().click()
  const plan=page.locator('[data-plan]:visible')
  const increase=plan.locator('[data-step="1"]')
  await increase.click()
  const units=await plan.locator('[data-unit]').evaluateAll(els=>els.map(el=>Number(el.dataset.unit)))
  assert.deepEqual(await plan.locator('b').allTextContents(),units.map(n=>'× '+n*2))
  await plan.locator('input').first().check()
  if(await page.locator('[data-recipe]').count()){
    await page.selectOption('[data-recipe]',{index:1})
    assert.equal(await plan.locator('output').innerText(),'1')
    await page.selectOption('[data-recipe]',{index:0})
  }
  await page.reload()
  await increase.waitFor()
  assert.equal(await plan.locator('output').innerText(),'2')
  assert.ok(await plan.locator('input').first().isChecked())
  await page.locator('#craft').evaluate(el=>el.scrollIntoView({block:'center'}))
  await capture(page,'craft-'+width)
  const link=plan.locator('.ingredient a').first()
  const title=(await link.innerText()).trim()
  await link.click()
  await page.locator('.game-facts').waitFor()
  assert.equal(await page.locator('h1').innerText(),title)
  assert.ok(await page.locator('.uses a').count()>0)
  await capture(page,'material-'+width)
  await page.goBack()
  await increase.click()
  assert.ok(!await plan.locator('input').first().isChecked())
  for(const box of await plan.locator('input').all()) await box.check()
  assert.equal(await plan.locator('[data-progress]').innerText(),'Ready to craft')
  await plan.locator('[data-reset]').click()
  assert.equal(await plan.locator('output').innerText(),'1')
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
}
async function farming(page,width){
  const crop=k=>page.locator('[data-crop="'+k+'"]')
  const selectDay=n=>page.locator('[data-day="'+n+'"]').click()
  await selectDay(5)
  await crop('strawberry').locator('button').click()
  assert.deepEqual(await page.locator('.picking').allTextContents(),['12','16','20','24','28'])
  assert.equal(await crop('strawberry').locator('td').last().innerText(),'160g')
  await crop('carrot').locator('button').click()
  await page.uncheck('[data-replant]')
  assert.equal(await crop('carrot').locator('td').last().innerText(),'18g')
  await page.check('[data-replant]')
  assert.equal(await crop('carrot').locator('td').last().innerText(),'90g')
  await selectDay(24)
  assert.deepEqual(await page.locator('.picking').allTextContents(),['28'])
  await page.reload()
  await page.locator('[data-day="24"][aria-pressed="true"]').waitFor()
  assert.equal(await crop('carrot').locator('button').getAttribute('aria-pressed'),'true')
  await selectDay(25)
  assert.equal(await crop('carrot').locator('td').first().innerText(),'Too late')
  await page.locator('[data-season="3"]').click()
  assert.ok(await page.locator('.fallow').isVisible())
  await page.locator('[data-season="1"]').click()
  await selectDay(1)
  assert.ok(await crop('corn').isVisible())
  await page.locator('.prices').evaluate(el=>el.scrollIntoView({block:'center'}))
  await capture(page,'comparison-'+width)
  await page.locator('#gifts').evaluate(el=>el.scrollIntoView({block:'start'}))
  await capture(page,'gifts-'+width)
  await page.selectOption('[data-gift]','corn')
  assert.equal(await page.locator('[data-person]:visible').count(),1)
  await page.locator('[data-person="otis"] h3 a').click()
  await page.locator('.farm-facts a[href*="/corn/"]').click()
  await page.locator('.farm-facts a[href*="?crop=corn"]').click()
  await page.locator('[data-crop="corn"] [aria-pressed=true]').waitFor()
  await page.locator('.brand-link').click()
  await page.locator('#wiki-search-input').waitFor()
}
async function wiki(page,width) {
  const farm=await page.locator('[data-farm]').count()>0
  if(farm) await farming(page,width)
  const game=await page.locator('[data-game]').count()>0
  const recipe=await page.locator('[data-plan]').count()>0
  assert.equal(game,evidence.profile==='game','Wrong Wiki page')
  assert.equal(farm,evidence.profile==='farm','Wrong Wiki page')
  if(game && recipe) await crafting(page,width)
  await page.route('**/search-index.json',route=>route.abort(),{times:1})
  await page.fill('#wiki-search-input','test')
  await page.locator('[data-search-results] button').click()
  await page.locator('.search-count').waitFor()
  await page.fill('#wiki-search-input','__missing_84713__')
  await page.locator('.search-empty').waitFor()
  await page.locator('[data-search-results] button').click()
  assert.equal(await page.inputValue('#wiki-search-input'),'')
  const index=await page.evaluate(async()=> (await (await fetch(document.querySelector('[data-wiki-search]').dataset.searchIndex)).json())[0])
  await page.fill('#wiki-search-input',index.title)
  await page.locator('.search-result-item').first().waitFor()
  await page.locator('#wiki-search-input').press('ArrowDown')
  if(game){
    const covered=await page.locator('[data-search-results]').evaluate(list=>{
      const area=list.getBoundingClientRect()
      const icons=Array.from(document.querySelectorAll('.game-grid svg'))
      return icons.some(icon=>{
        const r=icon.getBoundingClientRect()
        const x=r.left+r.width/2, y=r.top+r.height/2
        return x>area.left && x<area.right && y>area.top && y<Math.min(innerHeight,area.bottom) && !list.contains(document.elementFromPoint(x,y))
      })
    })
    assert.equal(covered,false,'An icon covers a search result')
  }
  await capture(page,'search-'+width)
  assert.equal(await page.locator('.search-result-item:focus').count(),1)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[data-search-results]').isVisible(),false)
  await page.locator('#wiki-search-input').press('Escape')
  await page.fill('#wiki-search-input',index.title)
  await page.locator('.search-result-item').first().waitFor()
  await page.locator('#wiki-search-input').press('Enter')
  await page.locator('.wiki-prose').waitFor()
  await page.locator('[data-reading] summary').click()
  const buttons=page.locator('[data-reading] button')
  for(const btn of await buttons.all()) await btn.click()
  assert.ok(await page.locator('.wiki-prose.large.narrow').count())
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await capture(page,'article-'+width)
  await page.locator('[data-helpful] button').first().click()
  assert.equal(await page.locator('[data-helpful] button').count(),0)
  report.tasks.push({width,searchRetry:true,reading:true,...(game?{game:true,recipe}:{}),...(farm?{calendar:true,returns:true,gifts:true}:{})})
}
async function lite(page,width) {
  const category=page.locator('[data-category-pill]').nth(1)
  await category.click()
  assert.equal(await category.getAttribute('aria-current'),'true')
  await page.locator('[data-category-pill]').first().click()
  await page.locator('.favorite').first().click()
  const actions=page.locator('[data-view-controls] button')
  await actions.nth(1).click()
  assert.equal(await page.locator('[data-skill-card]:visible').count(),1)
  await actions.last().click()
  assert.equal(await page.locator('.compact-list').count(),1)
  await capture(page,'saved-'+width)
  await page.fill('[data-search-input]','__xy_missing_9876__')
  await page.locator('[data-empty-clear]').click()
  await page.locator('.card-title a').first().click()
  await page.locator('[data-detail-page]').waitFor()
  await page.goBack()
  await actions.nth(2).click()
  assert.equal(await page.locator('[data-skill-card]:visible').count(),1)
  report.tasks.push({width,saved:true,recent:true})
}
let browser
try {
  const url=await start()
  browser=await chromium.launch({channel:process.env.XY_BROWSER ?? 'chrome'})
  for(const width of [320,390,430,1280,1440,1920]) {
    const ctx=await browser.newContext({viewport:{width,height:width<800?844:900},isMobile:width<800,hasTouch:width<800,reducedMotion:'reduce'})
    const page=await ctx.newPage()
    page.setDefaultTimeout(16000)
    page.on('pageerror',e=>report.errors.push(e.name))
    await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
    await page.goto(url,{waitUntil:'domcontentloaded'})
    const task=evidence.task?.selector ?? {tool:'#list-input',wiki:'#wiki-search-input',lite:'[data-skill-card]',saas:'.xy-product h1'}[template]
    await page.locator(task).first().waitFor()
    await page.waitForLoadState(template==='saas' ? 'networkidle' : 'load')
    await page.evaluate(()=>document.fonts.ready)
    if(template==='saas'){
      const copy=JSON.parse(readFileSync(join(root,'src/product-home.json')))
      assert.equal(await page.locator('.xy-product h1').textContent(),copy.title,'Unexpected local SaaS preview')
    }
    if(paid) await page.locator('[data-action=checkout]:enabled').waitFor()
    if (template==='tool' && !evidence.task) await page.locator('[data-export-slot][data-ready]').waitFor({state:'attached'})
    const data=await page.evaluate(sel=>({
      width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,
      first:Math.round(document.querySelector(sel).getBoundingClientRect().top),
      headings:document.querySelectorAll('h1').length,
      unnamed:[...document.querySelectorAll('button')].filter(el=>el.offsetWidth>0 && !el.textContent.trim() && !el.ariaLabel && !el.title).length,
      loadMs:Math.round(performance.now()),
    }),task)
    data.ui=await inspectUI(page,template,evidence.task?.contrast)
    report.viewports.push(data)
    await capture(page,'home-'+width)
    assert.deepEqual(data.ui.issues,[],JSON.stringify(data))
    assert.ok(data.overflow<=1 && data.first<844 && data.headings===1 && !data.unnamed,JSON.stringify(data))
    if(values.themes && [390,1440].includes(width)) {
      const surface=page.locator(template==='saas'?'.xy-product':'html')
      const original=await surface.getAttribute('data-direction')
      const mode=await surface.getAttribute('data-theme')
      report.themes ??= []
      for(const direction of ['utility','editorial','gallery','professional','playful','premium']) {
        for(const variant of template==='saas'?['product']:['light','dark']) {
          await surface.evaluate((el,[d,m])=>{
            el.dataset.direction=d
            if(m!=='product') el.dataset.theme=m
          },[direction,variant])
          await page.evaluate(()=>document.fonts.ready)
          const ui=await inspectUI(page,template,evidence.task?.contrast)
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
          report.themes.push({width,variant,overflow,...ui})
          await capture(page,[direction,variant,width].join('-'))
        }
      }
      await surface.evaluate((el,[d,m])=>{
        el.dataset.direction=d
        if(m) el.dataset.theme=m
      },[original,mode])
    }
    if([390,1440].includes(width)){
      if(evidence.task){
        const { exercise }=await import(pathToFileURL(join(root,'tests/primary.mjs')).href)
        const checks=await exercise({page,width,url,root,browser})
        const results=Object.fromEntries(evidence.task.checks.map(k=>[k,checks?.[k]===true]))
        report.tasks.push({...results,width,profile:evidence.profile})
      }else if(template==='tool') await tool(page,width)
      if(template==='wiki') await wiki(page,width)
      if(template==='lite') await lite(page,width)
      if(template==='saas' && evidence.mode==='account'){
        await page.locator('.xy-start a[href="/sign-in"]').waitFor()
        await page.locator('.xy-cover a[href="/sign-up"]').focus()
        assert.ok(await page.locator('.xy-cover a[href="/sign-up"]:focus').count())
        await page.locator('#faq summary').first().click()
        assert.ok(await page.locator('#faq details[open] a[href="/account/support"]').isVisible())
        report.tasks.push({width,account:true})
      }
      if(template==='saas' && evidence.mode==='quote'){
        const hours=page.locator('#estimate input[type=number]').first()
        await hours.fill('-1')
        assert.ok(await page.locator('.quote-buttons .xy-action').isDisabled())
        await hours.fill('3')
        await page.waitForFunction(()=>document.querySelector('output')?.textContent.includes('225.00'))
        await page.locator('#estimate input').first().fill('Sample Studio')
        const toggle=page.locator('.quote-buttons .xy-action')
        await toggle.click()
        assert.ok(await page.locator('.quote-fields').isHidden())
        assert.equal(await page.locator('.quote-readout h2').innerText(),'Sample Studio')
        await capture(page,'preview-'+width)
        await toggle.click()
        assert.equal(await hours.inputValue(),'3')
        await page.evaluate(()=>{window.print=()=>{document.title='Print requested'}})
        await page.locator('.quote-buttons button').last().click()
        assert.equal(await page.title(),'Print requested')
        await page.emulateMedia({media:'print'})
        assert.ok(await page.locator('.quote-fields').isHidden())
        assert.ok(await page.locator('.quote-readout').isVisible())
        await capture(page,'print-'+width)
        report.tasks.push({width,estimate:true,preview:true,printLayout:true})
      }
    }
    await ctx.close()
  }
  assert.deepEqual(currentEvidence(root),evidence,'Site changed during browser checks')
  for(const width of [390,1440]){
    assert.ok(report.tasks.some(t=>t.width===width && taskComplete(evidence,t)), 'Missing task evidence at '+width)
  }
  assert.deepEqual(report.errors,[])
  assert.deepEqual((report.themes ?? []).filter(t=>t.overflow>1 || t.issues.length),[])
  assert.deepEqual(report.changed,[],'Review the changed baselines')
  for (const [file,base] of pending) copyFileSync(file,base)
  report.ok=true
} finally {
  server?.kill()
  await browser?.close()
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2))
  console.log(JSON.stringify(report))
}
