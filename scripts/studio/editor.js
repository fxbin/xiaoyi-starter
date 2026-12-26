/**
 * [INPUT]: 本机同源运营接口与编辑表单。
 * [OUTPUT]: 资源和专题的草稿、纠错与审核请求。
 * [POS]: 仅展示纯文本。改动须先保存再批准。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const el=id=>document.getElementById(id)
const value=id=>el(id).value.trim()
let state, row, group, targetId, translations, locale, ids, dirty
function message(text,error=false) {
  el('status').classList.toggle('error',error)
  el('status').textContent=text
}
async function api(action,input) {
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,input,key:row?.key,targetId,revision:state?.revision})})
  const data=await res.json()
  if (!res.ok) throw new Error(data.error)
  return data
}
function edited() {
  dirty=true
  el('approve').hidden=true
  el('save').hidden=false
  el('save').textContent=row?'保存修改，再审核':'保存待审'
  message('')
}
function canLeave() {
  return !dirty || window.confirm('放弃本次未保存的改动？')
}
function showTranslation() {
  locale=el('language').value
  const t=translations[locale]??{}
  el('localTitle').value=t.title??''
  el('localSummary').value=(group?t.description:t.summary)??''
  el('localCheck').value=t.check??''
}
function remember() {
  if (!locale) return
  const t={title:value('localTitle'),[group?'description':'summary']:value('localSummary')}
  if (!group) t.check=value('localCheck')
  const fields=Object.entries(t).filter(([,v])=>v)
  if (fields.length) translations[locale]=Object.fromEntries(fields)
  else delete translations[locale]
}
function fields() {
  remember()
  const common={title:value('title'),translations}
  if (group) return {...common,kind:'collection',slug:value('id'),description:value('summary'),itemIds:ids}
  return {...common,id:value('id'),url:value('url'),summary:value('summary'),category:value('category'),
    tags:value('tags').split(/[,，]/).map(s=>s.trim()).filter(Boolean),check:value('check')}
}
function renderQueue() {
  const pending=state.queue.filter(r=>r.status==='pending')
  el('count').textContent=`待审核 · ${pending.length}`
  el('queue').replaceChildren()
  if (!pending.length) el('queue').append(Object.assign(document.createElement('p'),{textContent:'暂时没有待审内容'}))
  for (const r of pending) {
    const btn=document.createElement('button')
    if (r.key===row?.key) btn.setAttribute('aria-current','true')
    const text=document.createElement('span')
    text.textContent=r.item.title
    const type=document.createElement('small')
    type.textContent=r.targetId?'纠错':r.collection?'专题':'投稿'
    btn.append(text,type)
    btn.onclick=()=>{if(canLeave()) openForm(r.collection,r.item,r)}
    el('queue').append(btn)
  }
  el('history').replaceChildren()
  for (const r of state.queue.filter(r=>r.status!=='pending')) {
    const line=document.createElement('p')
    line.textContent=(r.status==='approved'?'已批准 · ':'已退回 · ')+r.item.title
    el('history').append(line)
  }
}
function openForm(collection=false,item={},pending=null) {
  group=collection
  row=pending
  dirty=false
  targetId=row?row.targetId:(group?item.slug:item.id)??''
  message('')
  renderQueue()
  el('brand').textContent=state.name
  el('step').textContent=row?'02 / 02':'01 / 02'
  el('heading').textContent=(row?'审核':targetId?'修订':group?'创建':'收录')+(group?'专题':'资源')
  el('hint').textContent=row?'核对网址、内容和译文。批准只更新本地数据，需重新构建。':
    group?'选取已收录的条目，按主题组织成独立页面。':'输入网址提取简介，或手动录入投稿。保存草稿后再审核。'
  const groups=state.data.collections??[]
  const resources=state.data.items.filter(i=>i.kind==='resource')
  const existing=el('existing')
  existing.replaceChildren(new Option('选择资源或专题…',''))
  for (const i of resources) existing.add(new Option(i.title,'r:'+i.id))
  for (const g of groups) existing.add(new Option('专题 · '+g.title,'g:'+g.slug))
  existing.value=targetId?(group?'g:':'r:')+targetId:''
  existing.onchange=()=>{
    const key=existing.value
    if (!canLeave()) {existing.value=targetId?(group?'g:':'r:')+targetId:'';return}
    if (key.startsWith('g:')) openForm(true,groups.find(g=>g.slug===key.slice(2)))
    else openForm(false,resources.find(r=>r.id===key.slice(2)))
  }
  el('categories').replaceChildren(...[...new Set(state.data.items.map(i=>i.category))].map(v=>new Option(v,v)))
  el('compare').hidden=!targetId
  const old=group?groups.find(g=>g.slug===targetId):resources.find(r=>r.id===targetId)
  el('original').textContent=old?JSON.stringify(old,null,2):''
  el('id').value=(group?item.slug:item.id)??''
  el('id').readOnly=Boolean(targetId)
  el('url').value=item.source??''
  el('offline').open=false
  el('fragment').value=''
  el('title').value=item.title??''
  el('summary').value=(group?item.description:item.summary)??''
  el('category').value=item.category??''
  el('tags').value=item.tags?.join(', ')??''
  el('check').value=item.check===item.summary?'':item.check??''
  translations=structuredClone(item.translations??{})
  const codes=state.site.supportedLocales.filter(c=>c!==state.site.defaultLocale)
  el('language').replaceChildren(...codes.map(code=>new Option(code,code)))
  el('langtitle').textContent=`多语言介绍 · 已填写 ${codes.filter(code=>translations[code]?.title && (translations[code].summary||translations[code].description)).length} / ${codes.length}`
  el('i18n').hidden=!codes.length
  el('i18n').open=false
  el('compare').open=false
  showTranslation()
  for(const id of ['source','resource','noteLabel','ai']) el(id).hidden=group
  el('selection').hidden=!group
  el('members').replaceChildren()
  ids=[...(item.itemIds??[])]
  if (group) for(const i of state.data.items) {
    const label=document.createElement('label')
    const check=document.createElement('input')
    check.type='checkbox'
    check.checked=ids.includes(i.id)
    check.onchange=()=>{ids=check.checked?[...ids,i.id]:ids.filter(id=>id!==i.id)}
    label.append(check,i.title)
    el('members').append(label)
  }
  el('ai').disabled=!state.model
  el('ai').textContent=state.model?'AI 生成草稿':'本机 AI 未启用'
  el('ai').title=state.model||'启动时添加 --model 和本机模型名'
  el('approve').hidden=el('reject').hidden=!row
  el('save').hidden=Boolean(row)
  el('save').textContent='保存待审'
}
function bind(id,task) {
  el(id).onclick=async()=>{
    document.querySelector('main').inert=true
    message('处理中…')
    try {await task()} catch(err){message(err.message,true)}
    finally {document.querySelector('main').inert=false}
  }
}
el('language').onchange=()=>{remember();showTranslation()}
document.querySelector('article').oninput=e=>{if (e.target.id!=='language') edited()}
el('new').onclick=()=>{if (canLeave()) openForm()}
el('group').onclick=()=>{if (canLeave()) openForm(true)}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
for (const action of ['fetch','extract']) bind(action,async()=>{
  const url=value('url')
  const data=action==='fetch'?await api('metadata',{url}):await api('extract',{fragment:value('fragment')})
  if (action==='extract') el('fragment').value=''
  if (!value('id') && /^https:\/\/[^/]+/i.test(url)) el('id').value=new URL(url).hostname.replace(/^www\./,'').replaceAll('.','-')
  if (data.title) el('title').value=data.title
  if (data.summary) el('summary').value=data.summary
  edited()
  message(data.title||data.summary?'已读取网页，请核对后再保存。':'网页未提供标题或简介，请手动填写。')
})
bind('ai',async()=>{
  const data=await api('suggest',fields())
  el('category').value=data.category
  el('tags').value=data.tags.join(', ')
  translations={...translations,...data.translations}
  showTranslation()
  el('i18n').open=true
  edited()
  el('langtitle').textContent='多语言介绍 · 请逐项审核'
  message('生成完成，请逐项核对译文。')
})
bind('save',async()=>{
  const key=row?.key
  state=await api('submit',fields())
  const saved=key?state.queue.find(r=>r.key===key):state.queue[0]
  openForm(saved.collection,saved.item,saved)
  message('已保存待审，尚未写入目录。')
})
for(const action of ['approve','reject']) bind(action,async()=>{
  if (action==='reject' && !window.confirm('退回这份草稿？原目录不变。')) return message('')
  state=await api(action)
  openForm()
  message(action==='approve'?'已写入本机目录。请运行 pnpm verify:local 重新构建。':'已退回，原目录未变。')
})
api('state').then(data=>{state=data;openForm()}).catch(err=>message(err.message,true))
