/**
 * [INPUT]: 每季天数、种植日、首次成熟天数、再生间隔与单价。
 * [OUTPUT]: 单格收获日期、用种数量、收入及扣种子后的余额。
 * [POS]: 预渲染和浏览器共用纯函数。季末仅计算能成熟的播种。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
interface Crop {
  season:string
  icon:number
  grow:number
  again:number
  seed:number
  sell:number
}
interface Neighbor {
  season:string
  icon:number
  day:number
  loves:string[]
}
export interface Farm {
  sample:boolean
  patch:string
  source:string
  days:number
  seasons:string[]
  crops:Record<string,Crop>
  villagers:Record<string,Neighbor>
}
const within=(value:number,min:number,max:number)=>Number.isSafeInteger(value) && value>=min && value<=max
export function harvest(crop:Crop, day:number, days:number, replant:boolean) {
  if(!within(days,1,56) || !within(day,1,days) || !within(crop.grow,1,days) ||
     !within(crop.again,0,days) || !within(crop.seed,0,1000000) || !within(crop.sell,0,1000000)){
    throw new Error('Invalid farm numbers')
  }
  const dates:number[]=[]
  const step=crop.again || (replant ? crop.grow : days)
  for(let d=day+crop.grow; d<=days; d+=step) dates.push(d)
  const seeds=crop.again ? Math.min(dates.length,1) : dates.length
  const revenue=dates.length*crop.sell
  const cost=seeds*crop.seed
  return {dates,seeds,revenue,cost,net:revenue-cost}
}
export function checkFarm(f:Farm, slugs:string[], live:boolean) {
  if(live && f.sample!==false) throw new Error('Demo farm cannot go live')
  if(!f.patch?.trim() || !f.source?.trim() || (!f.sample && (!URL.canParse(f.source) || new URL(f.source).protocol!=='https:'))) throw new Error('Check patch and source')
  if(!within(f.days,1,56) || !f.seasons.length || new Set(f.seasons).size!==f.seasons.length ||
     f.seasons.some(s=>!s.trim())) throw new Error('Invalid calendar')
  const crops=Object.keys(f.crops)
  if(!crops.length || !Object.keys(f.villagers).length) throw new Error('Missing entries')
  for(const [key,c] of [...Object.entries(f.crops),...Object.entries(f.villagers)]){
    if(!slugs.includes(key) || !f.seasons.includes(c.season) || !within(c.icon,0,15)) throw new Error('Invalid entry '+key)
    if('loves' in c){
      if(crops.includes(key) || !within(c.day,1,f.days) || !c.loves.length || new Set(c.loves).size!==c.loves.length ||
         c.loves.some(k=>!crops.includes(k))) throw new Error('Invalid birthday or gift '+key)
    } else harvest(c,1,f.days,true)
  }
}
