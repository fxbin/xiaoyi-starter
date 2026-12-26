/**
 * [INPUT]: 浏览器领取码、订单接口和本地整理结果。
 * [OUTPUT]: 结账、恢复和打印清单下载。网络请求只携带随机凭据。
 * [POS]: 状态以服务器为准。回跳参数与本地标志均不授予领取权。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
(() => {
  const panel = document.querySelector('[data-pass]')
  if (!panel) return
  const key = 'tool-pass:' + panel.dataset.pass
  const info = panel.querySelector('[data-pass-message]')
  const input = panel.querySelector('[data-recovery]')
  const link = panel.querySelector('[data-checkout-link]')
  const buy = panel.querySelector('[data-action="checkout"]')
  const download = panel.querySelector('[data-action="download"]')
  const lang = document.documentElement.lang.split('-')[0]
  const tr = (en, zh, ja) => lang === 'zh' ? zh : lang === 'ja' ? ja : en
  const copy = panel.querySelector('[data-copy]')
  const save = panel.querySelector('[data-save]')
  const status = panel.querySelector('[data-action=status]')
  const restoreBtn = panel.querySelector('[data-restore]')
  const failed = tr('Cannot check payment. Try again.', '暂时无法查询，请重试。','決済を確認できません。再試行してください。')
  let busy = false
  let verified = false
  let online = false
  let simulated = false
  function renderResult() {
    const value = document.querySelector('#list-output')?.value?.trim()
    const rows = value ? value.split('\n', 3) : ['A', 'B', 'C']
    panel.querySelector('.pass-preview').textContent = rows.map(row => '□  ' + row.slice(0,80)).join('\n')
    download.disabled = busy || !value || !verified
    if (verified) info.textContent = (simulated ? 'Local simulation · ' : '') + (value ?
      tr('Purchase verified. Ready to download.', '购买已确认，可以下载。','購入済み。ダウンロードできます。') :
      tr('Access restored. Enter a list to prepare your file.', '权益有效。请先输入清单再下载。','購入済み。リストを入力してください。'))
  }
  window.addEventListener('xiaoyi:result', renderResult)
  renderResult()
  function event(name) {
    window.dispatchEvent(new CustomEvent('xiaoyi:outcome', { detail: name }))
  }
  let demo
  const show = (element, visible) => {
    element.hidden = !visible
    element.style.display = visible ? '' : 'none'
  }
  show(link, false)
  show(download, false)
  function newPass() {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(key, token)
    return token
  }
  async function post(action, token) {
    const result = await fetch('/api/pass/' + action, {
      signal: AbortSignal.timeout(15000), mode: 'same-origin', method: 'POST', redirect: 'error', cache: 'no-store', headers: { 'x-tool-pass': token },
    })
    if (result.status === 409) throw new Error(tr('Order needs review. Contact support.','订单需人工核对，请联系支持。','サポートにお問い合わせください。'))
    if (result.status === 402) {
      verified = false
      show(download, false)
      throw new Error(tr('Access ended. Check payment.', '权益已失效，请查询付款。','利用権を確認してください。'))
    }
    if (!result.ok) throw new Error(failed)
    return result.json()
  }
  async function act(action) {
    if (busy || !online) return
    if (action === 'checkout' && panel.dataset.channel === 'live_customer') event('upgrade_clicked')
    busy = true
    const controls = panel.querySelectorAll('button')
    controls.forEach(btn => { btn.disabled = true })
    try {
      const restore = action === 'restore'
      const token = restore ? input.value.trim() : localStorage.getItem(key) || newPass()
      if (!/^[a-f0-9]{64}$/.test(token)) throw new Error(tr('Enter the full recovery code.','请输入完整领取码。','コードをすべて入力してください。'))
      if (action === 'download') {
        const value = document.querySelector('#list-output')?.value
        if (!value?.trim()) throw new Error(tr('Clean a list first.','请先整理清单。','リストを入力してください。'))
        const { template } = await post('download', token)
        const doc = new DOMParser().parseFromString(template, 'text/html')
        for (const item of value.split('\n')) {
          const row = doc.createElement('li')
          row.textContent = item
          doc.querySelector('#items').append(row)
        }
        const url = URL.createObjectURL(new Blob(['<!doctype html>', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }))
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = 'checklist.html'
        anchor.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
        if (!simulated) {
          event('tool_completed')
          event('download_initiated')
        }
        info.textContent = tr('Download started. Open the file to print.', '下载已开始，打开文件即可打印。','保存後にファイルを開いて印刷してください。')
        return
      }
      if (action === 'test-pay' || action === 'test-refund') {
        await post(action, token)
        action = 'status'
      }
      const result = await post(restore ? 'status' : action, token)
      if (restore && result.status === 'none') throw new Error(tr('No purchase found.','未找到购买记录。','購入が見つかりません。'))
      if (restore) {
        localStorage.setItem(key, token)
        link.removeAttribute('href')
      }
      if (restore || !input.value || action === 'checkout') input.value = token
      const known = result.status !== 'none'
      show(copy, known)
      show(save, known)
      show(status, known)
      if (action === 'checkout' && result.status === 'pending') {
        panel.querySelector('[data-safe]').open = true
        if (result.channel === 'live_customer') event('checkout_started')
      }
      const paid = result.status === 'paid'
      const pending = result.status === 'pending'
      const simulation = result.channel === 'simulation'
      verified = paid
      simulated = simulation
      show(download, paid)
      show(buy, !paid)
      if (!pending) link.removeAttribute('href')
      if (!simulation && result.url && new URL(result.url).origin === 'https://pancake.waffo.ai') link.href = result.url
      show(link, pending && link.hasAttribute('href'))
      if (pending && link.hasAttribute('href')) show(buy, false)
      if (pending) buy.textContent = tr('Resume order','继续订单','注文を再開')
      else buy.textContent = original
      info.textContent = ({
        pending: tr('Waiting for confirmation. Save your code before leaving.', '等待确认。离开前请保存领取码。','確認中です。コードを保存してください。'),
        refunded: tr('Refund confirmed. Access ended.', '已退款，下载权益已撤销。','返金済み。利用権は終了しました。'),
        failed: tr('Checkout expired. Start a new order.', '订单已过期，请重新购买。','注文の期限が切れました。'),
      })[result.status] ?? ''
      renderResult()
      demo?.remove()
      if (simulation && (paid || pending)) {
        info.textContent = 'Local simulation · No charges. ' + info.textContent
        demo = document.createElement('button')
        demo.className = 'btn btn-secondary'
        demo.textContent = paid ? 'Simulate refund' : 'Simulate payment'
        demo.onclick = () => act(paid ? 'test-refund' : 'test-pay')
        info.after(demo)
        show(buy, false)
      }
    } catch (error) {
      info.textContent = error instanceof TypeError || !(error instanceof Error) ? failed : error.message
    } finally {
      controls.forEach(btn => { btn.disabled = false })
      busy = false
      download.disabled = !verified || !document.querySelector('#list-output')?.value.trim()
    }
  }
  const original = buy.textContent
  panel.querySelectorAll('[data-action]').forEach(btn => { btn.onclick = () => act(btn.dataset.action) })
  panel.querySelector('[data-restore]').onclick = () => act('restore')
  function refresh() {
    try {
      if (localStorage.getItem(key)) act('status')
      else {
        verified = false
        show(download,false)
        show(copy,false)
        show(save,false)
        show(buy,true)
        show(link,false)
      }
    } catch {
      info.textContent = tr('Enable browser storage.','请启用浏览器存储。','ブラウザの保存を許可してください。')
    }
  }
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(localStorage.getItem(key))
      info.textContent = tr('Copied. Keep private.', '已复制，请妥善保存。','コピーしました。')
    } catch { info.textContent = tr('Save the receipt instead.', '请改用保存凭证。','控えを保存してください。') }
  }
  save.onclick = () => {
    const a = document.createElement('a')
    const receipt = [location.origin, panel.dataset.pass, localStorage.getItem(key)].join('\n')
    a.href = URL.createObjectURL(new Blob([receipt], { type: 'text/plain' }))
    a.download = 'private-recovery.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  async function check() {
    try {
      const res = await fetch('/api/pass/health', { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6500) })
      const data = await res.json()
      if (!res.ok || data.available !== true) {
        info.textContent = data.channel === 'static' ? tr('Preview only. Checkout is off.', '静态预览，未启用结账。','プレビューでは購入できません。') : failed
        return
      }
      panel.dataset.channel = data.channel
      online = true
      buy.disabled = restoreBtn.disabled = false
      if (data.channel !== 'live_customer') info.textContent = tr('Test mode','测试模式','テストモード')
      refresh()
      window.addEventListener('focus', refresh)
    } catch { info.textContent = failed }
  }
  if (location.hash === '#purchase') panel.scrollIntoView()
  check()
})()
