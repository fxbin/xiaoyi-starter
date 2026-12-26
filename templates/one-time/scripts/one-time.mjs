/**
 * [INPUT]: 已构建的 Tool 首页和站点中的一次性商品。
 * [OUTPUT]: 在免费工作台下增加购买与领取入口及隐私说明。
 * [POS]: 只复制浏览器控制器，私有交付内容保留在 Worker。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { escapeHtml } from '../src/lib/seo.ts'

const site = JSON.parse(readFileSync('site.config.json'))
const dir = process.argv.includes('--live') ? 'dist-live' : 'dist'
const plan = site.payments?.plans?.[0]
if (site.features.payments !== true || site.payments.provider !== 'waffo' || site.payments.currency !== 'USD' ||
    site.payments.plans.length !== 1 || plan.billing !== 'one_time' || !Number.isSafeInteger(plan.amountCents) ||
    plan.amountCents <= 0) throw new Error('Check one-time USD product configuration.')
const money = '$' + (plan.amountCents / 100).toFixed(2)
for (const path of readdirSync(dir, { recursive: true })) {
  if (!path.endsWith('index.html')) continue
  const privacy = path.split(/[\\/]/).at(-2) === 'privacy'
  const file = join(dir, path)
  const html = readFileSync(file, 'utf8')
  const lang = html.match(/<html lang="([a-z]+)/i)?.[1]
  const tr = (en, zh, ja) => lang === 'zh' ? zh : lang === 'ja' ? ja : en
  const title = plan.id === 'pro-pass' && plan.name === 'Printable checklist'
    ? tr(plan.name,'可打印清单','印刷用チェックリスト') : plan.name
  const card = `<section data-pass="${escapeHtml(plan.id)}" id="purchase">
    <h2>${escapeHtml(title)} · ${money}</h2>
    <p>${escapeHtml(tr(plan.description, '一次购买，重复导出。TXT 仍可免费使用。','買い切りで繰り返し出力。TXT は無料です。'))}
      ${tr('No subscription. TXT stays free.','','')}</p>
    <details><summary>${tr('Preview print layout','预览打印效果','印刷イメージ')}</summary>
      <pre class="pass-preview"></pre></details>
    <div class="pass-actions">
      <button type="button" class="btn btn-primary" data-action="checkout" disabled>${tr('Buy once','一次购买','購入する')} · ${money}</button>
      <a class="btn btn-primary" data-checkout-link hidden target="_blank" rel="noopener noreferrer">${tr('Continue to Waffo','前往 Waffo 结账','Waffo で決済')} ↗</a>
      <button type="button" class="btn btn-secondary" data-action="status" hidden>${tr('Check payment','查询付款','支払い確認')}</button>
      <button type="button" class="btn btn-primary" data-action="download" hidden>${tr('Download printable HTML','下载打印版 HTML','印刷用 HTML を保存')}</button>
    </div>
    <p aria-live="polite" data-pass-message></p>
    <details data-safe><summary>${tr('Save or restore a purchase','保存或恢复购买','購入の保存・復元')}</summary>
      <p>${tr('Save this code privately. Anyone with it can download. Lost codes cannot be recovered automatically.',
        '请私下保存领取码。持码者可以下载，遗失后无法自动找回。','コードは非公開で保管してください。所持者は誰でも利用でき、紛失時の自動再発行はできません。')}</p>
      <label>${tr('Private recovery code','私密领取码','復元コード')}
      <input type="password" autocomplete="off" spellcheck="false" data-recovery /></label>
      <button type="button" class="btn btn-secondary" data-copy hidden>${tr('Copy code','复制领取码','コードをコピー')}</button>
      <button type="button" class="btn btn-secondary" data-save hidden>${tr('Save receipt','保存领取凭证','控えを保存')}</button>
      <button type="button" class="btn btn-secondary" data-restore disabled>${tr('Restore purchase','恢复购买','購入を復元')}</button>
    </details>
  </section><script src="/tool-pass.js" defer></script>`
  const note = '<section class="shell"><h2>'+tr('One-time purchases','一次性购买','買い切り')+'</h2><p>'+tr(
    'Waffo handles checkout. Your code stays in this browser. We store the order and a digest of the code, never your list. Full refunds stop future downloads.',
    'Waffo 提供结账。浏览器保存领取码，服务器保存订单和领取码摘要。清单留在本机。全额退款后停止下载。',
    '決済は Waffo が担当します。コードは端末に、注文とコードの要約はサーバーに保存します。リストは送信しません。全額返金後はダウンロードできません。')+'</p></section>'
  const content = privacy ? note : card
  if (!html.includes('</main>')) throw new Error('Missing tool page anchor')
  writeFileSync(file, html.replace('</main>', () => content + '</main>'))
}
copyFileSync('scripts/tool-pass.js', join(dir, 'tool-pass.js'))
