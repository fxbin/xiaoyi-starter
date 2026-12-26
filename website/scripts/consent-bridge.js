/**
 * [INPUT]: 站主同意管理平台回调。
 * [OUTPUT]: 偏好入口和两个独立许可信号。
 * [POS]: 不推断许可，撤回后先停止计数再通知广告模块。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
(() => {
  const button = document.querySelector('[data-privacy-choices]')
  if (button) button.disabled = true
  window.xiaoyiConsent = {
    connect({ openPreferences, subscribe }) {
      if (typeof openPreferences !== 'function' || typeof subscribe !== 'function') return
      if (button) {
        button.onclick = () => openPreferences()
        button.disabled = false
      }
      subscribe((choice = {}) => {
        window.xiaoyiMetricsConsent = choice?.metrics === true
        window.xiaoyiAdsConsent = choice?.ads === true
        window.dispatchEvent(new Event('xiaoyi:metrics-consent'))
        window.dispatchEvent(new Event('xiaoyi:ads-consent'))
      })
    },
  }
})()
