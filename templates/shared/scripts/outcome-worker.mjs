/**
 * [INPUT]: 同源事件、PRODUCT_EVENTS 白名单、部署版本与独立 D1。
 * [OUTPUT]: 按 UTC 日和版本累计固定事件。
 * [POS]: 计数用于趋势，不代表独立用户或实付。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const names = new Set(['page_view','tool_started','tool_completed','copy_succeeded','download_initiated','source_click',
  'upgrade_clicked','checkout_started','article_yes','article_no','client_error','search_failed'])
export default {
  async fetch(request,env) {
    const url = new URL(request.url)
    const reply = status => new Response(null,{status,headers:{'Cache-Control':'no-store'}})
    if (url.origin !== env.SITE_ORIGIN || url.protocol !== 'https:' || !/^[\w.-]{1,64}$/.test(env.REVISION ?? '') ||
      !env.METRICS || env.CHANNEL !== 'production') return reply(503)
    if (request.method==='GET' && url.pathname==='/api/outcomes/health') {
      await env.METRICS.prepare('SELECT day,revision,event,total FROM outcomes LIMIT 1').first()
      return reply(204)
    }
    if (url.pathname !== '/api/outcomes' || request.method !== 'POST' || request.headers.get('origin')!==url.origin ||
      url.search || Number(request.headers.get('content-length'))>50) return reply(400)
    if (!request.headers.has('content-length')) return reply(411)
    const event = await request.text()
    const extra=String(env.PRODUCT_EVENTS ?? '').split(',').filter(v=>/^product_[a-z0-9_]{1,32}$/.test(v))
    if (!names.has(event) && !extra.includes(event)) return reply(400)
    await env.METRICS.prepare('INSERT INTO outcomes(day,revision,event,total) VALUES(?,?,?,1) ON CONFLICT(day,revision,event) DO UPDATE SET total=total+1')
      .bind(new Date().toISOString().slice(0,10),env.REVISION,event).run()
    return reply(204)
  },
}
