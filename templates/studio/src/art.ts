/**
 * [INPUT]: 公开样例或站内表单，带本机照片时用内存位图。
 * [OUTPUT]: 绘制可打印海报。按字宽折行，导出时复用同一原稿。
 * [POS]: 纯 Canvas 视图。无存储和网络。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type {SiteConfig} from './lib/site-config.ts'
export type Page = NonNullable<SiteConfig['studio']>['pages'][number]
export type Work={title:string;detail:string;palette:keyof typeof palettes;slug:string}
export const palettes={
  fern:['#153f35','#dae0b0','#db6c41','#edbb77','#fcf3db'],
  iris:['#30275b','#d5c6ee','#e8869c','#f5b77d','#fff3ea'],
  clay:['#6a2e28','#ffd4b3','#be5044','#d99a48','#fff0da']
}
export function draw(c:HTMLCanvasElement,draft:Work,format:Page['format'],photo?:ImageBitmap){
  const w=1200,h=format==='portrait'?1500:format==='landscape'?840:1200
  c.width=w;c.height=h
  const ctx=c.getContext('2d')!
  const [ink,sky,middle,sun,paper]=palettes[draft.palette]
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h)
  const base=h*.54
  ctx.save()
  ctx.beginPath();ctx.rect(46,46,w-92,base-46);ctx.clip()
  if(photo){
    const scale=Math.max((w-92)/photo.width,(base-46)/photo.height)
    ctx.drawImage(photo,(w-photo.width*scale)/2,(base+46-photo.height*scale)/2,photo.width*scale,photo.height*scale)
  }else{
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,base)
    ctx.fillStyle=sun;ctx.beginPath();ctx.arc(770,base*.43,base*.26,0,Math.PI*2);ctx.fill()
    for(const [i,col] of [middle,ink].entries()){
      ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,base)
      for(let x=0;x<=w;x+=2)ctx.lineTo(x,base*(.68+i*.16+.12*Math.sin(x*.006+i*2)+.04*Math.sin(x*.012+i*3)))
      ctx.lineTo(w,base);ctx.fill()
    }
    ctx.strokeStyle=ink;ctx.lineWidth=6
    for(const [x,y] of [[232,.35],[374,.27],[432,.44]]){
      ctx.beginPath();ctx.moveTo(x,y*base);ctx.quadraticCurveTo(x+22,y*base-2,x+42,y*base+19)
      ctx.quadraticCurveTo(x+61,y*base-6,x+88,y*base-13);ctx.stroke()
    }
    ctx.strokeStyle=paper;ctx.lineWidth=3
    for(let n=0;n<24;n++){
      const x=120+n*42
      const y=base*(.885+.044*Math.cos(n*1.5))
      ctx.beginPath();ctx.moveTo(x,base);ctx.quadraticCurveTo(x+4,y+13,x+18,y);ctx.stroke()
    }
  }
  ctx.restore()
  ctx.fillStyle=ink;ctx.strokeStyle=ink;ctx.lineWidth=2
  ctx.strokeRect(25,25,w-50,h-50)
  ctx.textAlign='center';ctx.textBaseline='middle'
  function fit(text:string,y:number,maxSize:number,lines:number,style:string){
    let size=maxSize,rows:string[]=[]
    do{
      ctx.font=style.replace('SIZE',String(size))
      rows=['']
      for(const word of text.split(/(\s+)/)){
        for(const part of ctx.measureText(word).width>1020 ? Array.from(word):[word]){
          if(ctx.measureText(rows[rows.length-1]+part).width>1020)rows.push('')
          rows[rows.length-1]+=part
        }
      }
      if(rows.length<=lines && (rows.length===1 || size<=maxSize*.76 || ctx.measureText(rows[rows.length-1]).width>420)) break
      size-=2
    }while(size>0)
    rows.forEach((v,i)=>{ctx.fillText(v.trim(),600,y+(i-(rows.length-1)/2)*size*1.05,1030)})
  }
  fit(draft.title,h*.691,Math.min(109,h*.10),2,'italic SIZEpx Georgia, serif')
  ctx.beginPath();ctx.moveTo(465,h*.817);ctx.lineTo(735,h*.817);ctx.stroke()
  fit(draft.detail,h*.892,Math.min(43,h*.041),2,'SIZEpx Georgia, serif')
}
