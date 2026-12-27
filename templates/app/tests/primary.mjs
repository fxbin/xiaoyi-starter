/**
 * [INPUT]: 隔离的预览库、独立 Chrome 会话与虚构表单。
 * [OUTPUT]: 确认创建、收件、留言隔离、撤销与失效读取。
 * [POS]: 会话相互独立。不记录地址、密钥、表单正文，拒绝站外请求。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
export async function exercise({page,width,url,browser}){
  const title='Garden gathering'
  await page.locator('[data-studio-input]').fill(title)
  await page.locator('[data-create]').click()
  const receipt=page.getByLabel('Recipient link',{exact:true})
  const link=await receipt.inputValue()
  const origin=new URL(url).origin
  assert.equal(new URL(link).origin,origin)
  const recipient=new URL(link).hash.slice(1)
  assert(/^v_[a-f0-9]{32}$/.test(recipient))
  const guest=page.getByLabel('Contributors only')
  const owner=await page.getByLabel(/Management key/).inputValue()
  assert(!link.includes(owner))
  async function independent(){
    const ctx=await browser.newContext({viewport:{width,height:850}})
    await ctx.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
    return ctx
  }
  const post=(path,token)=>page.request.post(origin+'/api/works/'+path,{data:{token},headers:{Origin:origin}})
  assert.equal((await post('revoke',recipient)).status(),404)
  if(await guest.count()){
    const separate=await independent()
    try{
      const invite=await guest.inputValue()
      assert(!invite.includes(recipient) && !invite.includes(owner))
      assert.equal((await post('read',new URL(invite).hash.slice(1))).status(),404)
      const signer=await separate.newPage()
      await signer.goto(invite)
      await signer.locator('textarea').fill('Looking forward to it')
      await signer.getByText('Send note').click()
      await signer.getByText('Note saved.').waitFor()
    }finally{await separate.close()}
  }
  const ctx=await independent()
  try{
    const other=await ctx.newPage()
    const response=await other.goto(link)
    assert(!(await response.text()).includes(owner))
    await other.locator('canvas').waitFor()
    assert((await other.locator('main').innerText()).includes(title))
    if(await guest.count())await other.getByText('Looking forward to it').waitFor()
    assert.equal(await other.locator('[data-revoke]').count(),0)
    page.once('dialog',dialog=>dialog.accept())
    await page.locator('[data-revoke]').click()
    await page.getByText('Access revoked.').waitFor()
    await other.reload()
    await other.getByText('This link is unavailable.').waitFor()
  }finally{await ctx.close()}
  return {created:true,opened:true,isolated:true,revoked:true}
}
