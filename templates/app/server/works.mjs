/**
 * [INPUT]: 服务端配置、限定来源的 UTF-8 JSON 与 SQLite 或 D1 存储。
 * [OUTPUT]: 作品创建、定时读取、独立留言、持有者撤销。
 * [POS]: 不接受 URL 凭证。只存随机凭证的摘要。静态资源由宿主提供。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const reply=(status,data)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive',
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
}})
const missing=()=>reply(404,{error:'Link unavailable'})
const invalid=()=>reply(400,{error:'Check your details'})
const valid=(x,n)=>typeof x==='string' && x.trim().length>0 && x.length<=n
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('')
const key=prefix=>prefix+'_'+crypto.randomUUID().replaceAll('-','')
const limit=4096
async function body(request){
  if(!request.body || Number(request.headers.get('content-length'))>limit ||
     request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') return null
  const reader=request.body.getReader()
  let size=0,text=''
  const decoder=new TextDecoder('utf-8',{fatal:true})
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>limit){await reader.cancel();return null}
    text+=decoder.decode(value,{stream:true})
  }
  return JSON.parse(text+decoder.decode())
}
export async function handleWork(request,db,options,origin){
  const url=new URL(request.url)
  if(!db || !origin || url.origin!==origin) return reply(503,{error:'Service not configured'})
  const stmt=(q,...args)=>args.length ? db.prepare(q).bind(...args) : db.prepare(q)
  if(request.method==='GET' && url.pathname==='/api/works/health'){
    await stmt('SELECT viewer,notes FROM works LIMIT 1').first()
    return reply(200,{ok:true})
  }
  if(request.method!=='POST' || url.search || request.headers.get('origin')!==origin) return invalid()
  const form=await body(request).catch(()=>null)
  if(!form || typeof form!=='object' || Array.isArray(form))return invalid()
  const exact=names=>Object.keys(form).every(k=>names.includes(k))
  const {title,detail,slug,palette,opens=0,token,note}=form
  if(url.pathname==='/api/works'){
    if(!exact(['title','detail','slug','palette','opens']) || !valid(title,55) || !valid(detail,100) || /[\r\n]/.test(title+detail) ||
      !options.pages.some(p=>p.slug===slug) || !['fern','iris','clay'].includes(palette) ||
      !Number.isSafeInteger(opens) || (opens!==0 && (!options.scheduledUnlock || opens<=Date.now() || opens>Date.now()+366*86400000))) return invalid()
    const viewer=key('v'),owner=key('m'),guest=options.collaboration?key('i'):null
    await stmt('INSERT INTO works(viewer,owner,guest,payload,opens) VALUES(?,?,?,?,?)',
      await digest(viewer),await digest(owner),guest?await digest(guest):null,
      JSON.stringify({title:title.trim(),detail:detail.trim(),slug,palette}),opens).run()
    return reply(201,{path:'/open/#'+viewer,owner,invite:guest?'/open/#'+guest:null})
  }
  if(typeof token!=='string'||!/^[vmi]_[a-f0-9]{32}$/.test(token))return missing()
  const id=await digest(token)
  if(url.pathname==='/api/works/read' && token.startsWith('v_') && exact(['token'])){
    const row=await stmt('SELECT payload,opens,notes FROM works WHERE viewer=?',id).first()
    if(!row)return missing()
    if(row.opens>Date.now())return reply(423,{opens:row.opens})
    return reply(200,{work:JSON.parse(row.payload),notes:JSON.parse(row.notes)})
  }
  if(url.pathname==='/api/works/note' && options.collaboration && token.startsWith('i_') && exact(['token','note'])){
    if(!valid(note,180))return invalid()
    const result=await stmt("UPDATE works SET notes=json_insert(notes,'$[#]',?) WHERE guest=? AND json_array_length(notes)<40",note.trim(),id).run()
    return result.meta.changes===1?reply(201,{saved:true}):missing()
  }
  if(url.pathname==='/api/works/revoke' && token.startsWith('m_') && exact(['token'])){
    const result=await stmt('DELETE FROM works WHERE owner=?',id).run()
    return result.meta.changes===1?reply(200,{revoked:true}):missing()
  }
  return missing()
}
