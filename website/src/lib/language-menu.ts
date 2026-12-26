/**
 * [INPUT]: 当前页面、配置启用的语言和已本地化的语言标签。
 * [OUTPUT]: 同一路径的语言链接。四种及以上语言使用可关闭的原生弹层。
 * [POS]: 静态页面共用。无需脚本，浏览器不支持弹层时显示全部链接。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { getLocaleLabel, localePath } from './i18n.ts'
import { escapeHtml as esc } from './seo.ts'
import type { SiteConfig } from './site-config.ts'

export function languageMenu(site: SiteConfig, locale: string, path: string, label: string) {
  const { defaultLocale, supportedLocales } = site.site
  if (supportedLocales.length < 2) return ''
  const compact = supportedLocales.length > 3
  const links = supportedLocales.map(code => {
    const target = esc(localePath(path, code, defaultLocale))
    const current = code === locale ? ' aria-current="page"' : ''
    return `<a class="locale-pill" href="${target}" hreflang="${esc(code)}" lang="${esc(code)}"${current}>${esc(getLocaleLabel(code))}</a>`
  }).join('\n')
  const trigger = `<button type="button" popovertarget="language-options" class="language-trigger" aria-label="${esc(label)} · ${esc(getLocaleLabel(locale))}">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/></svg>
    ${esc(getLocaleLabel(locale))}<span aria-hidden="true">⌄</span></button>`
  const content = compact ? `${trigger}<div id="language-options" popover="auto">${links}</div>` : links
  return `<nav class="locale-switcher${compact?' language-menu':''}" aria-label="${esc(label)}">${content}</nav>`
}
