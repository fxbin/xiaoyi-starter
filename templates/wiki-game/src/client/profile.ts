/**
 * [INPUT]: 预渲染的分类、配方和同版本本机进度。
 * [OUTPUT]: 筛选、数量换算与可恢复的收集清单。
 * [POS]: 禁用存储时只在当前页生效。无脚本保留单份配方。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const groups=document.querySelector<HTMLElement>('.groups')
if(groups){
  groups.hidden=false
  const buttons=groups.querySelectorAll<HTMLButtonElement>('[data-group]')
  const cards=document.querySelectorAll<HTMLElement>('[data-kind]')
  for(const button of buttons) button.onclick=()=>{
    for(const b of buttons) b.setAttribute('aria-pressed',String(b===button))
    let total=0
    for(const card of cards) {
      card.hidden=!!button.dataset.group && card.dataset.kind!==button.dataset.group
      if(!card.hidden) total++
    }
    const label=document.querySelector('[data-total]')
    if(label) label.textContent=total+(total===1?' entry':' entries')
  }
}
function initPlanner(root:HTMLElement) {
  const chooser=root.querySelector<HTMLSelectElement>('[data-recipe]')
  const plans=root.querySelectorAll<HTMLElement>('[data-plan]')
  if(chooser){
    const show=()=>{ for(const p of plans) p.hidden=p.dataset.plan!==chooser.value }
    chooser.onchange=show
    chooser.closest('label')?.removeAttribute('hidden')
    show()
  }
  for(const plan of plans) {
    const rows=Array.from(plan.querySelectorAll<HTMLElement>('[data-unit]'))
    const boxes=Array.from(plan.querySelectorAll<HTMLInputElement>('input'))
    const status=plan.querySelector('[data-progress]')
    const amount=plan.querySelector('output')
    const notice=plan.querySelector('[data-local]')
    const reset=plan.querySelector<HTMLButtonElement>('[data-reset]')
    const adjust=Array.from(plan.querySelectorAll<HTMLButtonElement>('[data-step]'))
    if(!amount || !status || !notice || !reset) continue
    const key=['craft',root.dataset.version,plan.dataset.plan,...rows.map(row=>row.querySelector('a')?.pathname+'='+row.dataset.unit)].join(':')
    let n=1
    let persisted=true
    const draw=()=>{
      amount.textContent=String(n)
      adjust[0].disabled=n<=1
      adjust[1].disabled=n>=99
      for(const row of rows) {
        const count=row.querySelector('b')
        if(count) count.textContent='× '+Number(row.dataset.unit)*n
      }
      const done=boxes.filter(b=>b.checked).length
      status.textContent=done===boxes.length?'Ready to craft':done+' / '+boxes.length+' collected'
      notice.textContent=persisted?'On this device':'This tab only'
      reset.disabled=n===1 && !done
    }
    const read=()=>{
      n=1
      for(const box of boxes) box.checked=false
      try {
        const saved=JSON.parse(localStorage.getItem(key) ?? 'null')
        if(saved && Number.isInteger(saved.n) && saved.n>=1 && saved.n<=99 && Array.isArray(saved.checked)) {
          n=saved.n
          boxes.forEach((box,i)=>{box.checked=saved.checked[i]===true})
        }
      } catch { persisted=false }
      draw()
    }
    const sync=()=>{
      try {
        localStorage.setItem(key,JSON.stringify({n,checked:boxes.map(b=>b.checked)}))
      } catch { persisted=false }
      draw()
    }
    for(const btn of adjust) btn.onclick=()=>{
      n=Math.min(99,Math.max(1,n+Number(btn.dataset.step)))
      for(const b of boxes) b.checked=false
      sync()
    }
    for(const b of boxes) b.onchange=sync
    reset.onclick=()=>{
      n=1
      for(const b of boxes) b.checked=false
      sync()
    }
    for(const el of plan.querySelectorAll<HTMLElement>('[hidden]')) el.hidden=false
    read()
    window.addEventListener('pageshow',event=>{if(event.persisted && persisted) read()})
  }
}
for(const planner of document.querySelectorAll<HTMLElement>('.forge')) initPlanner(planner)
