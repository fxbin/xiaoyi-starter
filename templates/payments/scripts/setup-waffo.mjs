#!/usr/bin/env node
/**
 * [INPUT]: 站点商品配置和受限环境变量。
 * [OUTPUT]: 预演或创建一次性商品并登记三类回调。
 * [POS]: 仅在明确授权后执行远程商户配置。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnvValue(name) {
  const direct = process.env[name]?.trim()
  if (direct) return direct.replace(/^(['"])(.*)\1$/, '$2').trim()
  for (const filename of ['.dev.vars', '.env.local', '.env']) {
    const filePath = resolve(process.cwd(), filename)
    if (!existsSync(filePath)) continue
    const raw = readFileSync(filePath, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      if (trimmed.slice(0, eqIdx).trim() !== name) continue
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^(['"])(.*)\1$/, '$2').trim()
      if (val) return val
    }
  }
  return null
}

function getArg(name) {
  const idx = process.argv.indexOf(name)
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  const eq = process.argv.find((arg) => arg.startsWith(`${name}=`))
  return eq ? eq.slice(name.length + 1) : null
}

function normalizePrivateKeyPem(raw) {
  const withNewlines = raw.trim().replace(/\\n/g, '\n')
  if (withNewlines.includes('BEGIN ')) return withNewlines
  try {
    const decoded = Buffer.from(withNewlines, 'base64').toString('utf8').trim()
    if (decoded.includes('BEGIN ')) return decoded
  } catch {
    // Fall back to SDK handling.
  }
  return withNewlines
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const sitePath = resolve(process.cwd(), 'site.config.json')
  if (!existsSync(sitePath)) {
    throw new Error('Missing site.config.json')
  }
  const site = JSON.parse(readFileSync(sitePath, 'utf8'))
  if (!site.features?.payments || !site.payments || site.payments.provider !== 'waffo') {
    throw new Error('site.config.json must enable features.payments=true with payments.provider="waffo".')
  }

  const merchantId = loadEnvValue('WAFFO_MERCHANT_ID')
  const rawPrivateKey = loadEnvValue('WAFFO_PRIVATE_KEY')
  const rawEnv = getArg('--env') ?? loadEnvValue('WAFFO_ENV')
  const environment =
    rawEnv === 'prod'
      ? 'prod'
      : rawEnv === 'test'
        ? 'test'
        : merchantId?.startsWith('MER_prod_')
          ? 'prod'
          : 'test'

  if (merchantId && environment === 'prod' && merchantId.startsWith('MER_test_')) {
    throw new Error('Environment "prod" contradicts a MER_test_ merchant ID.')
  }
  if (merchantId && environment === 'test' && merchantId.startsWith('MER_prod_')) {
    throw new Error('Environment "test" contradicts a MER_prod_ merchant ID.')
  }

  const siteUrl = String(site.site?.url ?? 'https://example.com').replace(/\/+$/, '')
  const webhookUrl = getArg('--webhook-url') ?? `${siteUrl}/api/webhooks/waffo`
  const storeName = getArg('--store-name') ?? site.brand?.name ?? 'XiaoYi Store'
  const currency = String(site.payments.currency ?? 'USD').toUpperCase()
  const plans = (site.payments.plans ?? []).map((plan) => ({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    amount: (plan.amountCents / 100).toFixed(2),
    currency: String(plan.currency ?? currency).toUpperCase(),
    billing: plan.billing,
  }))

  if (plans.length === 0) {
    throw new Error('No plans configured in site.config.json payments.plans.')
  }

  const summary = {
    mode: dryRun ? 'dry-run' : 'live',
    provider: 'waffo',
    environment,
    storeName,
    webhookUrl,
    webhookEvents: ['order.completed', 'checkout.expired', 'refund.succeeded'],
    credentialsPresent: Boolean(merchantId && rawPrivateKey),
    plans,
  }

  if (dryRun) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
    return
  }

  if (!merchantId || !rawPrivateKey) {
    throw new Error('Missing WAFFO_MERCHANT_ID or WAFFO_PRIVATE_KEY (set in environment or .dev.vars).')
  }

  const { TaxCategory, WaffoPancake } = await import('@waffo/pancake-ts')
  const client = new WaffoPancake({
    merchantId,
    privateKey: normalizePrivateKeyPem(rawPrivateKey),
  })

  const storesRes = await client.graphql.query({
    query: 'query { stores { id name status } }',
  })
  const stores = storesRes.data?.stores ?? []
  const requestedStoreId = getArg('--store-id') ?? loadEnvValue('WAFFO_STORE_ID')
  let storeId = requestedStoreId
  if (!storeId) {
    const matched = stores.find((s) => s.name.trim().toLowerCase() === storeName.toLowerCase())
    if (matched) {
      storeId = matched.id
    } else {
      const { store } = await client.stores.create({ name: storeName })
      storeId = store.id
    }
  }

  const productIds = {}
  for (const plan of plans) {
    if (plan.billing !== 'one_time') {
      console.warn(`[waffo:setup] Skipping non-one_time plan "${plan.id}" (configure subscription groups separately).`)
      continue
    }
    const { product } = await client.onetimeProducts.create({
      storeId,
      name: plan.name,
      description: plan.description,
      prices: {
        [plan.currency]: {
          amount: plan.amount,
          taxCategory: TaxCategory.DigitalGoods,
        },
      },
      metadata: {
        planId: plan.id,
      },
    })
    if (environment === 'prod') {
      await client.onetimeProducts.publish({ id: product.id })
    }
    productIds[plan.id] = product.id
  }

  const webhook = await client.webhooks.add({
    storeId,
    channel: 'http',
    url: webhookUrl,
    events: ['order.completed', 'checkout.expired', 'refund.succeeded'],
    testMode: environment === 'test',
  })

  process.stdout.write(
    `${JSON.stringify({ ok: true, environment, storeId, webhookId: webhook?.id ?? null, productIds }, null, 2)}\n`,
  )
}

main().catch((error) => {
  console.error(`[waffo:setup] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
