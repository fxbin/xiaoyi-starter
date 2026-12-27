/**
 * [INPUT]: 本机预览、公开品牌图和站点交付配置。
 * [OUTPUT]: 核对改文案、选图、导出文件、恢复样例与独立入口。
 * [POS]: 可由站主替换，报告只返回命名断言，不写用户输入。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

export async function exercise({page,root}){
  const {studio}=JSON.parse(readFileSync(join(root,'site.config.json'),'utf8'))
  const input=page.locator(studio.task.selector)
  const canvas=page.locator('canvas')
  const original=await input.inputValue()
  const signature=await canvas.evaluate(el=>el.toDataURL())
  await input.fill('An afternoon in May')
  await page.waitForFunction(previous=>document.querySelector('canvas').toDataURL()!==previous,signature)
  const edited=await canvas.evaluate(el=>el.toDataURL())
  const upload=page.locator('input[type=file]')
  await upload.setInputFiles(join(root,'public/apple-touch-icon.png'))
  await page.waitForFunction(previous=>document.querySelector('canvas').toDataURL()!==previous,edited)
  const job=page.waitForEvent('download')
  await page.locator('[data-export]').click()
  const file=await job
  assert.equal(file.suggestedFilename(),studio.downloadFilename)
  const bytes=readFileSync(await file.path())
  assert(bytes.length>1024)
  const ext=file.suggestedFilename().split('.').pop().toLowerCase()
  assert.equal(bytes.subarray(0,2).toString('hex'),ext==='png'?'8950':ext==='webp'?'5249':'ffd8')
  await page.locator('[data-reset]').click()
  assert.equal(await input.inputValue(),original)
  if(studio.pages.length>1){
    const next=studio.pages[1]
    await page.getByRole('link',{name:next.title,exact:true}).click()
    await page.locator('canvas').waitFor()
    assert.equal(await input.inputValue(),next.sample)
  }
  return {edited:true,exported:true,reset:true}
}
