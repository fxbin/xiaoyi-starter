/**
 * [INPUT]: 正文广告位与站点同意管理平台的授权信号。
 * [OUTPUT]: 每页最多启动一个 AdSense 展示位或 Adsterra 原生位。
 * [POS]: 仅由正式构建分发，收到明确授权前不请求广告商。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
(() => {
  const placement = document.querySelector('[data-ad-placement]')
  if (!placement || location.protocol !== 'https:' || location.origin !== placement.dataset.origin) return
  const box = placement.querySelector('[data-ad-unit]')
  const { client, slot, url } = placement.dataset
  let mounted = false
  function refresh() {
    if (window.xiaoyiAdsConsent !== true) {
      if (mounted) location.reload()
      return
    }
    if (mounted) return
    mounted = true
    placement.hidden = false
    const filled = () => Boolean(box.querySelector('iframe, img, a[href], video')) &&
      !box.querySelector('[data-ad-status="unfilled"]')
    const observer = new MutationObserver(() => {
      if (box.querySelector('[data-ad-status="unfilled"]')) placement.hidden = true
    })
    observer.observe(box, { subtree:true, attributes:true, attributeFilter:['data-ad-status'] })
    setTimeout(() => {
      if (!filled()) placement.hidden = true
      observer.disconnect()
    }, 15000)
    const script = document.createElement('script')
    script.async = true
    script.onerror = () => { placement.hidden = true }
    if (client) {
      const unit = document.createElement('ins')
      unit.className = 'adsbygoogle'
      unit.style.display = 'block'
      Object.assign(unit.dataset, { adClient: client, adSlot: slot, adFormat: 'auto', fullWidthResponsive: 'true' })
      box.append(unit)
      script.crossOrigin = 'anonymous'
      script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client
      script.onload = () => {
        if (window.xiaoyiAdsConsent !== true) return
        window.adsbygoogle ??= []
        window.adsbygoogle.push({})
      }
      document.head.append(script)
    } else if (url) {
      script.setAttribute('data-cfasync', 'false')
      box.id = 'container-' + new URL(url).pathname.split('/')[1]
      script.src = url
      box.before(script)
    }
  }
  window.addEventListener('xiaoyi:ads-consent', refresh)
  refresh()
})()
