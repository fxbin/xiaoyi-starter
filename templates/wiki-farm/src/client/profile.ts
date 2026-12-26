/**
 * [INPUT]: 构建时同一份农场数据、当前页面的作物链接和日期选择。
 * [OUTPUT]: 本地计算收获日、收益排序和礼物筛选。
 * [POS]: 增强已有表格。查询参数仅用于回到所选日历。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import catalog from '../../content/farm.json' with {type:'json'}
import {harvest,type Farm} from '../lib/harvest.ts'

function init(root:HTMLElement,f:Farm) {
  const find=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s) as T
  const all=(s:string)=>Array.from(root.querySelectorAll<HTMLElement>(s))
  const rows=all('[data-crop]')
  const opts=new URLSearchParams(location.search)
  const id=opts.get('crop') ?? ''
  let selected=Object.hasOwn(f.crops,id)?id:''
  let season=f.crops[selected]?.season ?? f.seasons.find(s=>s===opts.get('season')) ?? f.seasons[0]
  const input=Number(opts.get('day'))
  let day=Number.isInteger(input)&&input>=1&&input<=f.days?input:Math.min(5,f.days)
  const replant=find<HTMLInputElement>('[data-replant]')
  replant.checked=opts.get('repeat')!=='0'
  const people=all('[data-person]')
  const gifts=find<HTMLSelectElement>('[data-gift]')
  const dateButtons=all('[data-day]')
  const seasons=all('[data-season]')
  const body=find('tbody')
  function share(){
    const url=new URL(location.href)
    url.searchParams.set('season',season)
    url.searchParams.set('day',String(day))
    url.searchParams.set('repeat',replant.checked?'1':'0')
    if(selected) url.searchParams.set('crop',selected)
    else url.searchParams.delete('crop')
    try { history.replaceState(history.state,'',url) } catch { /* 本地文件仍可本页计算 */ }
  }
  function draw(sort=true){
    const ranked=rows.flatMap(row=>{
      const key=row.dataset.crop as string
      const crop=f.crops[key]
      row.hidden=crop.season!==season
      return row.hidden?[]:[{row,key,crop,...harvest(crop,day,f.days,replant.checked)}]
    }).sort((a,b)=>Number(!!b.dates.length)-Number(!!a.dates.length)||b.net-a.net)
    if(!ranked.some(r=>r.key===selected)) selected=ranked[0]?.key ?? ''
    const active=ranked.find(r=>r.key===selected)
    find('[data-date]').textContent=season+' · Day '+day
    const left=f.days-day
    find('[data-left]').textContent=left+' growing day'+(left===1?'':'s')+' left'
    seasons.forEach((b,i)=>{ b.setAttribute('aria-pressed',String(f.seasons[i]===season)) })
    dateButtons.forEach((b,i)=>{
      const picking=active?.dates.includes(i+1) ?? false
      b.setAttribute('aria-pressed',String(i+1===day))
      b.setAttribute('aria-label',season+' '+(i+1)+(picking?', harvest':''))
      b.classList.toggle('picking',picking)
    })
    const empty=find('.fallow')
    empty.hidden=!!ranked.length
    empty.textContent='No outdoor crops in '+season+'. Choose a different season or browse village gifts.'
    find('.table-wrap').hidden=!ranked.length
    find('.basis').hidden=!ranked.length
    replant.disabled=!ranked.length
    for(const r of ranked){
      const cells=r.row.querySelectorAll('td')
      cells[0].textContent=r.dates[0] ? 'Day '+r.dates[0] : 'Too late'
      cells[2].textContent=String(r.dates.length)
      cells[3].textContent=r.dates.length ? r.net+'g' : '—'
      const b=r.row.querySelector('button') as HTMLButtonElement
      b.setAttribute('aria-pressed',String(r.key===selected))
      r.row.classList.toggle('late',!r.dates.length)
      if(sort) body.append(r.row)
    }
    const result=find('[data-result]')
    result.replaceChildren()
    if(!active){
      result.textContent='No harvests scheduled.'
      return
    }
    const link=active.row.querySelector('a')?.cloneNode(true) as HTMLAnchorElement
    link.hidden=false
    link.append(' ↗')
    const detail=document.createElement('span')
    detail.textContent=active.dates.length ? active.revenue+'g sales − '+active.cost+'g seeds = '+active.net+'g' : 'Plant by day '+(f.days-active.crop.grow)
    result.append(link,detail)
  }
  for(const el of all('.seasons,.dates,.price-head label,#gifts label,.all-crops')) el.hidden=false
  find('[data-time]').textContent='First pick'
  find('[data-yield]').textContent='Picks'
  find('[data-net]').textContent='Net'
  for(const row of rows){
    const button=row.querySelector('button') as HTMLButtonElement
    const a=row.querySelector('a') as HTMLAnchorElement
    button.hidden=false
    a.hidden=true
    button.onclick=()=>{selected=row.dataset.crop as string;draw(false);share()}
  }
  seasons.forEach((b,i)=>{b.onclick=()=>{season=f.seasons[i];selected='';draw();share()}})
  dateButtons.forEach((b,i)=>{b.onclick=()=>{day=i+1;draw();share()}})
  replant.onchange=()=>{draw();share()}
  const filter=()=>{
    for(const p of people) p.hidden=!!gifts.value && !f.villagers[p.dataset.person as string].loves.includes(gifts.value)
    find('[data-no-gift]').hidden=people.some(p=>!p.hidden)
  }
  gifts.onchange=filter
  filter()
  draw()
}
const root=document.querySelector<HTMLElement>('.almanac')
if(root) init(root,catalog)
