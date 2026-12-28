/**
 * [INPUT]: 已验证的购买主体、A7s 目录、支付适配器与站点策略。
 * [OUTPUT]: 可售商品、唯一购买请求、补差权益原单条件。
 * [POS]: 在渠道调用前占位。验签、入账和退款仍走 A7s。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { owner, scopeGuard, type AccountContext } from './accounts.ts'
import { catalog, mode } from './billing/catalog.ts'
import { checkout } from './billing/checkout.ts'
import { disputedCharge } from './billing/dispute-settlement.ts'
import type { Adapters, BillingEnv, Product } from './billing/types.ts'
import { CommerceError, now, sql, type Database } from './db.ts'
import { locale } from './messages.ts'

export type Policy = {
  enabled: true
  identity: 'anonymous' | 'account'
  providers: string[]
  primaryProvider: string
  oneTime: boolean
  subscriptions: boolean
  credits: boolean
  entitlements: true
  upgrades: boolean
}

// 即使原单先退款、补差回调后到，也不能单独获得高档权益。
const validCharge = `c.refunded=0 AND NOT ${disputedCharge}`
export const upgradeGuard = `(substr(o.request_key,1,4)<>'xyu-' OR EXISTS (
  SELECT 1 FROM app_intents i JOIN starter_orders parent ON parent.id=i.parent_id
  JOIN starter_charges c ON c.order_id=parent.id
  WHERE i.request_key=o.request_key AND i.account_id=o.account_id
    AND parent.account_id=o.account_id AND parent.environment=o.environment
    AND parent.status='paid' AND ${validCharge}))`

type Holding = { id: string; sku: string; feature: string; currency: string; minor_amount: number }
type Offer = Product & { parent?: string }
function enabled(p: Product, policy: Policy) {
  if (p.sku.startsWith('upgrade.')) return policy.upgrades && p.kind === 'feature' && policy.oneTime
  if (p.kind === 'subscription') return policy.subscriptions && (!p.units || policy.credits)
  return policy.oneTime && (p.kind !== 'pack' || policy.credits)
}

function upgradeParent(p: Product, all: Product[], holdings: Holding[]) {
  const [, from, to, ...extra] = p.sku.split('.')
  const base = all.find((item) => item.sku === from)
  const target = all.find((item) => item.sku === to)
  if (
    extra.length ||
    base?.kind !== 'feature' ||
    target?.kind !== 'feature' ||
    p.discount ||
    base.discount ||
    target.discount ||
    p.feature !== target.feature ||
    p.currency !== base.currency ||
    p.currency !== target.currency ||
    target.amount - base.amount !== p.amount
  )
    return
  return holdings.find(
    (h) =>
      h.sku === from &&
      h.feature === base.feature &&
      h.minor_amount === base.amount &&
      h.currency === p.currency,
  )?.id
}

export async function offers(
  db: Database,
  env: BillingEnv,
  channels: Adapters,
  policy: Policy,
  context: AccountContext,
) {
  const all = catalog(env).products
  const { results: holdings } = await sql(
    db,
    `SELECT o.id,o.sku,o.feature,o.currency,o.minor_amount
    FROM starter_orders o JOIN starter_charges c ON c.order_id=o.id
    WHERE o.account_id=? AND o.environment=? AND o.kind='feature' AND o.status='paid'
      AND ${validCharge} AND ${upgradeGuard}`,
    context.accountId,
    mode(env),
  ).all<Holding>()
  const { results: cooling } = await sql(
    db,
    'SELECT provider FROM app_channel_backoff WHERE retry_after>unixepoch()',
  ).all<{ provider: string }>()
  const products: Offer[] = []
  const upgradeTargets = new Set(
    all
      .filter(
        (p) =>
          policy.upgrades &&
          p.sku.startsWith('upgrade.') &&
          holdings.some((h) => h.sku === p.sku.split('.')[1]),
      )
      .map((p) => p.sku.split('.')[2]),
  )
  for (const p of all) {
    if (
      upgradeTargets.has(p.sku) ||
      !enabled(p, policy) ||
      (p.kind === 'feature' && holdings.some((h) => h.feature === p.feature))
    )
      continue
    const delta = p.sku.startsWith('upgrade.')
    const parent = delta ? upgradeParent(p, all, holdings) : undefined
    if (delta && !parent) continue
    const routes = p.provider ? [p.provider] : [policy.primaryProvider, ...policy.providers]
    const provider = routes.find(
      (name) =>
        policy.providers.includes(name) &&
        p.refs[name] &&
        channels[name] &&
        channels[name]?.checkoutEnabled !== false &&
        !cooling.some((c) => c.provider === name),
    )
    if (provider) products.push({ ...p, provider, parent })
  }
  return { defaultProvider: policy.primaryProvider, products }
}

type Attempt = {
  sku: string
  buyer: string
  provider: string
  status: string | null
  checkout_url: string | null
  created: number
  id: string | null
  closed_reason: string | null
}
async function previous(db: Database, context: AccountContext, sku: string, key: string, slot: string) {
  const guard = scopeGuard(context)
  const row = await sql(
    db,
    `SELECT i.sku,i.buyer,i.provider,i.closed_reason,o.id,o.status,o.checkout_url,i.created
    FROM app_intents i LEFT JOIN starter_orders o ON o.request_key=i.request_key AND o.account_id=i.account_id
    WHERE i.account_id=? AND (i.client_key=? OR (i.slot=? AND i.closed_reason IS NULL))
      AND ${guard.condition} ORDER BY (i.client_key=?) DESC LIMIT 1`,
    context.accountId,
    key,
    slot,
    ...guard.values,
    key,
  ).first<Attempt>()
  if (!row) return
  if (row.sku !== sku || row.buyer !== context.userId || row.closed_reason)
    throw new CommerceError('idempotency_conflict', 409)
  if (row.status === 'open' && row.checkout_url && row.created > now() - 1500) {
    return { order: row.id, url: row.checkout_url, provider: row.provider }
  }
  throw new CommerceError(row.status === 'paid' ? 'already_paid' : 'checkout_needs_review', 409)
}

export async function purchase(
  db: Database,
  env: BillingEnv,
  channels: Adapters,
  policy: Policy,
  context: AccountContext,
  data: Record<string, unknown>,
) {
  owner(context)
  const { sku, key } = data
  if (typeof sku !== 'string' || typeof key !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(key)) {
    throw new CommerceError('invalid_checkout')
  }
  const settings = catalog(env)
  const item = settings.products.find((p) => p.sku === sku)
  if (!item || !enabled(item, policy)) throw new CommerceError('product_unavailable', 409)
  const guard = scopeGuard(context)
  const slot = item.kind === 'feature' ? 'feature:' + item.feature : 'request:' + key
  if (item.kind === 'feature') {
    await sql(
      db,
      `UPDATE app_intents SET closed_reason='fully refunded'
      WHERE account_id=? AND slot=? AND closed_reason IS NULL AND EXISTS(
        SELECT 1 FROM starter_orders o JOIN starter_charges c ON o.id=c.order_id
        WHERE o.request_key=app_intents.request_key AND o.account_id=app_intents.account_id
        AND c.refunded=1 AND NOT EXISTS (SELECT 1 FROM starter_charges x WHERE x.order_id=o.id AND x.refunded=0)
      ) AND ${guard.condition}`,
      context.accountId,
      slot,
      ...guard.values,
    ).run()
  }
  const lookup = () => previous(db, context, sku, key, slot)
  const product = (await offers(db, env, channels, policy, context)).products.find((p) => p.sku === sku)
  if (!product?.provider) throw new CommerceError('product_unavailable', 409)
  const existing = await lookup()
  if (existing) return existing
  const provider = product.provider
  const requestKey = (product.parent ? 'xyu-' : 'xyo-') + crypto.randomUUID()
  const reserved = await sql(
    db,
    `INSERT INTO app_intents(request_key,account_id,buyer,slot,client_key,sku,provider,parent_id,self_test)
    SELECT ?,?,?,?,?,?,?,?,EXISTS(SELECT 1 FROM app_test_accounts WHERE account_id=?)
    WHERE ${guard.condition} ON CONFLICT DO NOTHING RETURNING request_key`,
    requestKey,
    context.accountId,
    context.userId,
    slot,
    key,
    sku,
    provider,
    product.parent ?? null,
    context.accountId,
    ...guard.values,
  ).first()
  if (!reserved) {
    const winner = await lookup()
    if (winner) return winner
    throw new CommerceError('scope_changed', 409)
  }
  // 保留完整目录，订阅组保护需要读取其它商品。
  const routed = {
    ...env,
    COMMERCE_CATALOG: JSON.stringify({
      ...settings,
      products: settings.products.map((p) => (p === item ? { ...p, provider } : p)),
    }),
  }
  const gateway = channels[provider]!
  const selected: Adapters =
    policy.identity === 'account'
      ? channels
      : {
          [provider]: {
            ...gateway,
            create: (order, link, _url, language) =>
              gateway.create(
                order,
                link,
                new URL('/api/commerce/project', env.COMMERCE_ORIGIN).href,
                language,
              ),
          },
        }
  try {
    const result = await checkout(
      db,
      routed,
      selected,
      context,
      sku,
      requestKey,
      locale(data.language),
      data.a7sVisitorId ?? data.a7s_visitor_id,
    )
    return { ...result, provider }
  } catch (error) {
    // 无法判断渠道是否已收到请求。禁止跨渠道重试这笔购买。
    if (error instanceof CommerceError && error.status < 500) {
      await sql(
        db,
        `UPDATE app_intents SET closed_reason='rejected before order'
        WHERE request_key=? AND NOT EXISTS (SELECT 1 FROM starter_orders WHERE request_key=?)`,
        requestKey,
        requestKey,
      ).run()
      throw error
    }
    await sql(
      db,
      `INSERT INTO app_channel_backoff VALUES (?,unixepoch()+60)
      ON CONFLICT(provider) DO UPDATE SET retry_after=excluded.retry_after`,
      provider,
    ).run()
    throw new CommerceError('checkout_needs_review', 503)
  }
}
