/**
 * [INPUT]: 作品 API、独立创建者凭证、浏览器片段和站点能力。
 * [OUTPUT]: 保存、分享、私有收件、留言、撤销与可选本机目录。
 * [POS]: 只把收件或留言凭证放在 URL 片段。管理密钥单独显示。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Artwork,Studio,studio,outcome} from './Studio.tsx'
import type {Work} from './art.ts'

type Receipt={path:string;owner:string;invite:string|null}
type View={work:Work;notes:string[]}
const storage='xy:works:v1'
function history():Receipt[]{
  if(!studio.history)return []
  try{
    const rows=JSON.parse(localStorage.getItem(storage)??'[]')
    return Array.isArray(rows)?rows.filter(r=>/^m_[a-f0-9]{32}$/.test(r?.owner)&&/^\/open\/#v_[a-f0-9]{32}$/.test(r.path)):[]
  }catch{return []}
}
async function api(path:string,data:unknown){
  const res=await fetch('/api/works'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(data),cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',credentials:'omit'})
  if(res.status===404)throw Error('This link is unavailable.')
  if(res.status===400)throw Error('Check the details and try again.')
  if(res.status===423)throw Error('Opens '+new Date((await res.json()).opens).toLocaleString()+'. Try again then.')
  if(!res.ok)throw Error()
  return res.json()
}
function problem(e:unknown){
  return e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) && e.message?e.message:'Could not reach the service. Try again.'
}
function Delivery({work}:{work:Work}){
  const [saved,setSaved]=useState<Receipt[]>(history)
  const [key,setKey]=useState('')
  const [when,schedule]=useState('')
  const [busy,setBusy]=useState(false)
  const [info,setInfo]=useState('')
  const [showKey,reveal]=useState('')
  function keep(list:Receipt[]){
    setSaved(list)
    if(studio.history){
      try{localStorage.setItem(storage,JSON.stringify(list.slice(0,20)))}
      catch{setInfo('Local storage unavailable. Save the management key now.')}
    }
  }
  async function action(owner?:string){
    setBusy(true);setInfo('')
    try{
      if(owner){
        await api('/revoke',{token:owner})
        keep(saved.filter(r=>r.owner!==owner));setKey('');setInfo('Access revoked.');outcome('revoked')
      }else{
        const opens=when?Date.parse(when):0
        if(when&&!(opens>Date.now()))throw Error('Choose a future date.')
        const record:Receipt=await api('',{...work,opens})
        keep([record,...saved]);outcome('created')
      }
    }catch(e){setInfo(problem(e))}finally{setBusy(false)}
  }
  return <section className="delivery">
    <small>{studio.history?'This device keeps your last 20 management keys. Use a private device.':'Save your private key before closing this page.'}</small>
    {studio.scheduledUnlock&&<label>Open from (optional, local time)<input type="datetime-local" value={when} onChange={e=>schedule(e.target.value)}/></label>}
    <button type="button" className="studio-primary" data-create="" onClick={()=>action()} disabled={busy||!work.title.trim()||!work.detail.trim()}>Create a private link</button>
    <p role="status">{info}</p>
    {saved.map((r,i)=><details key={r.owner} open={i===0}>
      <summary>{i===0?'Latest invitation':'Previous invitation'} · {r.path.slice(-5)}</summary>
      <label>Recipient link<input readOnly value={location.origin+r.path} onFocus={e=>e.target.select()}/></label>
      <button type="button" onClick={async()=>{
        try{await navigator.clipboard.writeText(location.origin+r.path);setInfo('Link copied.');outcome('shared')}
        catch{setInfo('Select the link above and copy it.')}
      }}>Copy recipient link</button>
      {r.invite&&<label>Contributors only<input readOnly value={location.origin+r.invite} onFocus={e=>e.target.select()}/></label>}
      <label>Management key · keep private<input type={showKey===r.owner?'text':'password'} autoComplete="off" readOnly value={r.owner} onFocus={e=>e.target.select()} /></label>
      <button type="button" onClick={()=>reveal(showKey===r.owner?'':r.owner)}>{showKey===r.owner?'Hide':'Show'} key</button>
      <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(r.owner);setInfo('Private key copied.')}catch{setInfo('Select and copy the key above.')}}}>Copy private key</button>
      <button type="button" data-revoke="" disabled={busy} onClick={()=>{if(confirm('Delete this invitation and all notes?'))void action(r.owner)}}>Revoke link</button>
    </details>)}
    <details><summary>Manage a saved link</summary>
      <p>Paste the private key to revoke access from another device.</p>
      <label>Private key<input type="password" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <button type="button" disabled={busy||!key} onClick={()=>{if(confirm('Delete this invitation and all notes?'))void action(key.trim())}}>Revoke by key</button>
    </details>
  </section>
}
function Reader({token}:{token:string}){
  const guest=token.startsWith('i_')
  const [message,show]=useState('')
  const [view,setView]=useState<View>()
  const [note,write]=useState('')
  const [sent,done]=useState(false)
  const [sending,send]=useState(false)
  useEffect(()=>{
    if(guest)return
    let live=true
    api('/read',{token}).then(result=>{if(live){setView(result);outcome('opened')}}).catch(e=>{if(live)show(problem(e))})
    return ()=>{live=false}
  },[token,guest])
  return <article>
    <h1>{guest?'Leave a note':'Your invitation'}</h1>
    {view&&<><Artwork work={view.work}/><p>{view.work.title} · {view.work.detail}</p>
      {view.notes.map((v,i)=><blockquote key={v+String(i)}>{v}</blockquote>)}</>}
    {guest&&!sent&&<form onSubmit={async e=>{
      e.preventDefault()
      if(sending)return
      send(true)
      try{await api('/note',{token,note});done(true);show('Note saved.')}catch(err){show(problem(err))}finally{send(false)}
    }}>
      <label>Your note<textarea maxLength={180} required value={note} onChange={e=>write(e.target.value)}/></label>
      <button type="submit" disabled={sending}>Send note</button>
    </form>}
    <p role="status">{message}</p>
    {message&&!sent&&<button type="button" onClick={()=>location.reload()}>Try again</button>}
  </article>
}
function App(){
  const [token,setToken]=useState(location.hash.slice(1))
  useEffect(()=>{
    const update=()=>setToken(location.hash.slice(1))
    window.addEventListener('hashchange',update)
    return ()=>window.removeEventListener('hashchange',update)
  },[])
  return /^\/open\/?$/.test(location.pathname)?<Reader key={token} token={token}/>:<Studio delivery={work=><Delivery work={work}/>}/>
}
createRoot(document.getElementById('root')!).render(<App/>)
