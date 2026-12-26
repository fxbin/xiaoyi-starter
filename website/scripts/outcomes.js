/**
 * [INPUT]: 许可状态和动作名称。
 * [OUTPUT]: 每页每项最多一次的同源事件。
 * [POS]: 禁止携带 URL、正文、查询词和凭据。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
(() => {
  const host = document.currentScript?.dataset.origin
  if (location.protocol !== 'https:' || location.origin !== host || document.documentElement.dataset.env !== 'live' ||
    navigator.webdriver || /[?&]test_traffic=1(?:&|$)/.test(location.search) || /\.(workers|pages)\.dev$/.test(location.hostname)) return
  const events = new Set(['page_view','tool_started','tool_completed','copy_succeeded','download_initiated','source_click',
    'upgrade_clicked','checkout_started','article_yes','article_no','client_error','search_failed'])
  const once = new Set()
  function send(name) {
    if (window.xiaoyiMetricsConsent !== true || !events.has(name) || once.has(name)) return
    once.add(name)
    fetch('/api/outcomes', { method:'POST',body:name,mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
      redirect:'error',keepalive:true }).catch(()=>{})
  }
  const view = () => send('page_view')
  window.addEventListener('xiaoyi:metrics-consent',view)
  window.addEventListener('xiaoyi:outcome',e=>send(e.detail))
  window.addEventListener('xiaoyi:analytics',e=>{
    const name = e.detail?.name
    if (name==='tool_processed') send('tool_started')
    if (document.querySelector('#list-output') && (name==='download_initiated' || name==='copy_succeeded')) send('tool_completed')
    send(name)
  })
  window.addEventListener('error',()=>send('client_error'))
  window.addEventListener('unhandledrejection',()=>send('client_error'))
  view()
})()
