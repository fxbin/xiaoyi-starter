/**
 * [INPUT]: 目录名称和稳定标识。
 * [OUTPUT]: 八种本地生成的任务插图。
 * [POS]: 仅使用自有几何图案，不请求站外缩略图。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
// 每份图案只使用固定几何图形。目录条目不能注入 SVG。
const range = (n:number, piece:(i:number)=>string) => Array.from({length:n},(_,i)=>piece(i)).join('')
const palettes = [
  ['#abbcff','#1d35c9','#fcfcf5'], ['#fa704e','#901e28','#ffefd2'],
  ['#e1ed74','#375445','#202722'], ['#edb9e1','#77346d','#fff8dc'],
  ['#353444','#ddff69','#fcfdf4'], ['#73cfad','#004c41','#fffceb'],
  ['#fed268','#1c2464','#fff0c4'], ['#83c7ea','#1c3b74','#ffedcd'],
]
const motifs=[
  '<g transform="rotate(-13)"><rect x="-44" y="-55" width="88" height="110" rx="4" fill="currentColor"/></g><g transform="rotate(9)" fill="var(--paper)"><rect x="-39" y="-57" width="86" height="109" rx="4"/><path d="M-25-40H29V-34H-25ZM-25-23H14V-19H-25ZM-25-12H31V-8H-25ZM-25-1H31V3H-25ZM-25 10H17V14H-25ZM-25 21H27V25H-25Z" fill="currentColor"/></g>',
  range(9,i=>`<rect x="-37" y="-57" width="74" height="94" rx="4" transform="rotate(${(i-4)*12} 0 30)" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>`),
  '<path d="M0 55A55 55 0 1 1 0-55V0H55A55 55 0 0 1 0 55Z" fill="currentColor"/><path d="M8-8V-65A57 57 0 0 1 65-8Z" fill="var(--paper)"/><path d="M-71 61H71" stroke="currentColor" stroke-width="3"/>',
  range(6,i=>`<rect transform="rotate(${i*28-70} 0 38)" x="-16" y="-64" width="32" height="117" rx="6" fill="${['#523c86','#435be0','#e14a46','#f7a745','#f9edbb','#fff5f0'][i]}" stroke="#432543" stroke-width="1.4"/>`)+'<circle cy="38" r="5" fill="currentColor"/>',
  '<g fill="none" stroke="currentColor" stroke-width="10"><path d="M-37-28-70 0-37 28M37-28 70 0 37 28M15-57-15 57"/></g>',
  '<g transform="skewY(-14)"><rect x="-65" y="-43" width="130" height="86" rx="5" fill="var(--paper)"/><path fill="currentColor" d="M-65-42H65V-25H-65ZM-35 9H-1V26H-35Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="M-65-8H65M-65 9H65M-65 26H65M-35-25V43M0-25V43M35-25V43"/></g>',
  range(12,i=>`<ellipse rx="66" ry="24" transform="rotate(${i*15})" stroke="currentColor" stroke-width="2" fill="none"/>`),
  '<circle cx="-27" r="47" fill="var(--paper)"/><circle cx="27" r="47" fill="currentColor"/><path d="M0-38Q-40 0 0 38Q40 0 0-38" fill="#f4764d"/>',
]
export function cover(name:string,id:string) {
  const fixed=['docx','pdf','pptx','theme-factory','webapp-testing','xlsx','ab-testing','competitors'].indexOf(name)
  const hash=Array.from(id).reduce((n,c)=>(n*37+c.charCodeAt(0))%16381,0)
  const [bg,accent,paper]=palettes[fixed<0?hash%8:fixed]
  const motif=motifs[fixed<0?Math.floor(hash/8)%8:fixed]
  return `<span class="print" style="--stock:${bg};--paper:${paper};color:${accent}" aria-hidden="true"><svg viewBox="0 0 300 172" aria-hidden="true"><g transform="translate(150 86)">${motif}</g></svg></span>`
}
