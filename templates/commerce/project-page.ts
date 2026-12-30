/**
 * [INPUT]: 启用匿名购买的同源 Worker。
 * [OUTPUT]: 创建、保存恢复码、查询权益和选择商品的独立页面。
 * [POS]: 不接收业务数据。支付不确定时清空报价，按限流响应提示等待。凭证仅留本页。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export function projectPage() {
  const nonce = crypto.randomUUID()
  return new Response(
    `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Project access</title>
<style nonce="${nonce}">
*{box-sizing:border-box} body{margin:0;background:#f3f5f1;color:#16362e;font:16px/1.55 system-ui}
main{max-width:38rem;margin:7vh auto;padding:2rem} h1{font-size:clamp(2rem,7vw,3rem);letter-spacing:-.045em;line-height:1.1}
button,textarea{font:inherit;border:1px solid #648478;padding:.7rem 1rem;border-radius:.5rem}
button{background:#164b40;color:white;cursor:pointer}button:disabled{opacity:.5}
textarea{display:block;width:100%;font:14px/1.5 monospace;margin:.5rem 0 1rem;overflow-wrap:anywhere}
label{display:block;font-weight:600;margin-top:2rem}#products{display:grid;gap:.65rem}
#products button{display:flex;justify-content:space-between;flex-wrap:wrap;gap:.5rem;overflow-wrap:anywhere}
#status{min-height:1.5rem;overflow-wrap:anywhere} a{color:inherit}hr{border:0;border-top:1px solid #bacbc0;margin:2rem 0}
</style>
<main><a href="/">← Home</a><h1>Project access</h1>
<p>Save your recovery code before paying. Anyone with this code can access your purchases. This page does not store it.</p>
<button id="create">Create a project</button>
<label for="code">Recovery code</label><textarea id="code" rows="4" spellcheck="false" autocomplete="off"></textarea>
<button id="restore">Check access</button>
<p id="status" role="status"></p><hr>
<div id="products"></div></main>
<script nonce="${nonce}">
const el=id=>document.getElementById(id)
const code=el('code'), statusLine=el('status'), products=el('products')
let pending=false
async function run(action){
  if(pending)return
  pending=true
  code.readOnly=true
  el('create').disabled=true
  el('restore').disabled=true
  statusLine.textContent='Checking…'
  try{
    await action()
  }catch(error){
    products.replaceChildren()
    statusLine.textContent=error instanceof RateLimited
      ? error.message
      : 'Unable to confirm. Check access again before paying.'
  }finally{
    pending=false
    code.readOnly=false
    el('create').disabled=false
    el('restore').disabled=false
  }
}
class RateLimited extends Error {}
async function post(path,body){
  const res=await fetch('/api/commerce/project/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(res.status===429){
    const seconds=Number(res.headers.get('Retry-After'))
    const wait=Number.isSafeInteger(seconds)&&seconds>0?'in '+seconds+' seconds':'later'
    throw new RateLimited('Too many requests. Try again '+wait+'. Check access before paying.')
  }
  if(!res.ok)throw Error()
  return res.json()
}
async function restore(){
  products.replaceChildren()
  const parts=code.value.trim().split('.')
  const [project,recovery]=parts
  if(parts.length!==2 || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(project) || !/^[a-f0-9]{64}$/.test(recovery)){
    statusLine.textContent='Enter the complete recovery code, including the dot.'
    code.focus()
    return
  }
  const credentials={project,recovery}
  const data=await post('restore',credentials)
  statusLine.textContent=data.features.length?'Access granted · '+data.features.join(', '):'No active purchases'
  for(const item of data.products){
    const button=document.createElement('button')
    const amount=document.createElement('span')
    const money=new Intl.NumberFormat('en',{style:'currency',currency:item.currency})
    amount.textContent=money.format(item.amount/10**money.resolvedOptions().maximumFractionDigits)
    button.textContent=item.sku+' · '+item.provider
    button.append(amount)
    button.onclick=()=>run(async()=>{
      products.replaceChildren()
      const result=await post('checkout',{...credentials,sku:item.sku,key:crypto.randomUUID()})
      location.assign(result.url)
    })
    products.append(button)
  }
}
el('create').onclick=()=>run(async()=>{
  if(code.value.trim()) {statusLine.textContent='Save and clear the current code before starting a new project.';return}
  const data=await post('create',{})
  code.value=data.project+'.'+data.recovery
  code.select()
  statusLine.textContent='Save this code, then select Check access.'
})
code.oninput=()=>{products.replaceChildren();statusLine.textContent=''}
el('restore').onclick=()=>run(restore)
</script></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
      },
    },
  )
}
