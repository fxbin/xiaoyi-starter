/**
 * [INPUT]: 站主同意状态、生产站来源和固定事件名。
 * [OUTPUT]: 仅在得到许可后提交同源统计。
 * [POS]: 供 SaaS 或自定义入口调用。普通静态页沿用 consent-bridge。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export async function record(event, { consent, production, origin } = {}) {
  if (
    consent !== true ||
    production !== true ||
    location.origin !== origin ||
    location.protocol !== 'https:' ||
    navigator.webdriver ||
    !['page_view', 'tool_started', 'tool_completed', 'download_initiated', 'client_error'].includes(event)
  )
    return false
  return (
    await fetch('/api/outcomes', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: event,
    })
  ).ok
}
