/**
 * [INPUT]: Playwright、站型和可选的站主选择器。
 * [OUTPUT]: 首屏文字的纯色对比度、主题变量与遮挡问题。
 * [POS]: ux-check 调用。渐变、图中文字与审美留给人工复核。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export function inspectUI(page, template, contrast) {
  return page.evaluate(([kind,custom]) => {
    const issues = []
    const root = document.querySelector(kind === 'saas' ? '.xy-product' : 'html')
    const tokens = kind === 'saas' ? ['ink','leaf','sheet','deep'] : ['xy-action','xy-on','xy-title','xy-gap','xy-radius']
    for (const key of tokens) {
      if (!getComputedStyle(root).getPropertyValue('--'+key).trim()) issues.push('Missing --'+key)
    }
    const selectors = custom ?? {
      lite: ['h1','.page-lead','.pill.is-active','.card-title a','.card-summary'],
      wiki: ['h1','.wiki-lead','.eyebrow','.block-head h2'],
      tool: ['h1','.tool-lead','.privacy-pill','[data-action=load-sample]'],
      saas: ['.xy-product h1','.xy-cover p','.xy-cover>div>a, .quote-top small','.xy-cover h2, .quote-buttons .xy-action'],
    }[kind]
    const brush = document.createElement('canvas').getContext('2d',{willReadFrequently:true})
    function rgb(color) {
      brush.clearRect(0,0,1,1)
      brush.fillStyle = color
      brush.fillRect(0,0,1,1)
      return brush.getImageData(0,0,1,1).data
    }
    function luminance(pixel) {
      return [0.2126,0.7152,0.0722].reduce((sum,w,i)=>{
        const c = pixel[i]/255
        return sum+w*(c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4)
      },0)
    }
    const ratios = {}
    for (const selector of selectors) {
      const el = [...document.querySelectorAll(selector)].find(e=>e.getClientRects().length)
      if (!el) {issues.push('Missing '+selector);continue}
      const style=getComputedStyle(el)
      let bg
      for(let ancestor=el;ancestor;ancestor=ancestor.parentElement) {
        bg=rgb(getComputedStyle(ancestor).backgroundColor)
        if(bg[3]) break
      }
      const fg=rgb(style.color)
      if(bg[3]!==255 || fg[3]!==255) {issues.push('Review transparency '+selector);continue}
      const a=luminance(bg), b=luminance(fg)
      const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
      ratios[selector]=Number(ratio.toFixed(2))
      const size=Number.parseFloat(style.fontSize)
      const large=size>=24 || (size>=18.67 && Number(style.fontWeight)>=700)
      if(ratio<(large?3:4.5)) issues.push('Low contrast '+selector)
    }
    if(kind==='lite') {
      const lead=document.querySelector('.directory-hero').getBoundingClientRect()
      const search=document.querySelector('.search-row').getBoundingClientRect()
      if(lead.right>search.left && search.right>lead.left && lead.bottom>search.top && search.bottom>lead.top) issues.push('Search overlaps introduction')
    }
    return {direction:root.dataset.direction,ratios,issues}
  },[template,contrast])
}
