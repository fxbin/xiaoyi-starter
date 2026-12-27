/**
 * [INPUT]: 站点页面目录、画布绘制函数和站主交付区。
 * [OUTPUT]: 样例切换、实时预览、导出、打印与可选本机图片输入。
 * [POS]: Tool 和 App 共用编辑器。保存与收件由 App 单独实现。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {useEffect,useRef,useState,type ReactNode} from 'react'
import config from '../site.config.json' with {type:'json'}
import type {SiteConfig} from './lib/site-config.ts'
import {draw,palettes,type Work,type Page} from './art.ts'
import './styles/tool.css'

const site=config as SiteConfig
export const studio=site.studio!
export function outcome(action:string){
  const event=studio.events[action]
  if(event) window.dispatchEvent(new CustomEvent('xiaoyi:outcome',{detail:event}))
}

export function Artwork({work,photo}:{work:Work;photo?:ImageBitmap}){
  const ref=useRef<HTMLCanvasElement>(null)
  const page=studio.pages.find(p=>p.slug===work.slug) ?? studio.pages[0]
  const [message,setMessage]=useState('')
  useEffect(()=>{draw(ref.current!,work,page.format,photo)},[work,page.format,photo])
  function save(){
    const name=studio.downloadFilename
    const mime=/\.jpe?g$/i.test(name)?'image/jpeg':/\.webp$/i.test(name)?'image/webp':'image/png'
    ref.current?.toBlob(blob=>{
      if(!blob || blob.type!==mime){setMessage('Your browser could not export this format. Try printing.');return}
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=name;link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      setMessage('Download started.');outcome('exported')
    },mime,.93)
  }
  return <figure>
    <div className="mat"><canvas ref={ref} aria-label={work.title+' — '+work.detail}/></div>
    <figcaption>
      <button type="button" className={site.template==='tool'?'studio-primary':''} data-export=""  onClick={save}>Download {studio.downloadFilename.split('.').pop()?.toUpperCase()}</button>
      <button type="button" onClick={()=>window.print()}>Print / PDF</button>
      <span role="status">{message}</span>
    </figcaption>
  </figure>
}

function sample(page:Page):Work{
  return {title:page.sample,detail:page.detail,slug:page.slug,palette:'fern'}
}
export function Studio({delivery}:{delivery?:(work:Work)=>ReactNode}){
  const page=studio.pages.find(p=>location.pathname.split('/')[1]===p.slug) ?? studio.pages[0]
  const [work,edit]=useState(()=>sample(page))
  const [photo,setPhoto]=useState<ImageBitmap>()
  const [error,fail]=useState('')
  const ticket=useRef(0)
  useEffect(()=>()=>photo?.close(),[photo])
  function change(fields:Partial<Work>){edit({...work,...fields});outcome('edited')}
  async function upload(file?:File){
    if(!file)return
    const n=++ticket.current
    try{
      if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>8*1024*1024)throw Error()
      const image=await createImageBitmap(file)
      if(n!==ticket.current){image.close();return}
      if(image.width*image.height>32000000){image.close();throw Error()}
      setPhoto(image);fail('');outcome('edited')
    }catch{if(n===ticket.current)fail('Choose a JPG, WEBP or PNG up to 8 MB and 32 megapixels.')}
  }
  return <div className="workbench">
    <section className="editor">
      <p className="kicker">{delivery?'Invitation studio':'Image studio'}</p>
      <h1>{location.pathname==='/'?site.brand.tagline:page.title}</h1>
      <p className="studio-lead">{page.description}</p>
      <nav aria-label="Designs">{studio.pages.map(p=><a key={p.slug} href={'/'+p.slug+'/'} aria-current={p===page?'page':undefined}>{p.title}</a>)}</nav>
      <label>Title<input data-studio-input="" maxLength={55} value={work.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>{delivery?'When and where':'Caption'}<input maxLength={100} value={work.detail} onChange={e=>change({detail:e.target.value})}/></label>
      {!delivery&&<label>Use a photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/></label>}
      {error&&<p role="alert">{error}</p>}
      <div className="tools">
        {(Object.keys(palettes) as Work['palette'][]).map(id=><button type="button" key={id} aria-label={id} aria-pressed={work.palette===id} onClick={()=>change({palette:id})}><i style={{background:palettes[id][0]}}/></button>)}
        <button type="button" className="reset" data-reset="" onClick={()=>{
          ticket.current++;edit(sample(page));setPhoto(undefined);fail('');outcome('reset')
        }}>Reset sample</button>
      </div>
      <p className="studio-privacy">{delivery?'Creating a link saves the text. Anyone with that link can read it.':'Your photo and text stay in this browser.'}</p>
      {delivery?.(work)}
    </section>
    <Artwork work={work} photo={photo}/>
  </div>
}
