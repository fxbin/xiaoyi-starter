/**
 * [INPUT]: preset、capabilities、旧站型配置及 CLI 覆盖项。
 * [OUTPUT]: 生成有序能力图、运行位置和验收清单，供模板与后端共用。
 * [POS]: 先校验声明再展开依赖。具体产品文案留给站型校验器。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { normalizeCommerce } from './commerce.mjs'
import { readFileSync } from 'node:fs'

const defaults = { seo: { enabled: true } }
export const presets = {
  lite: { ...defaults },
  wiki: { ...defaults },
  tool: { ...defaults },
  app: { ...defaults, storage: { database: 'd1' } },
  saas: { ...defaults, auth: { mode: 'account' } },
}
function check(ok, message) {
  if (!ok) throw new Error('capabilities: ' + message)
}
function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function known(value, allowed, path) {
  check(record(value), path + ' must be an object')
  for (const field of Object.keys(value)) check(allowed.includes(field), 'unknown ' + path + '.' + field)
}
function formats(values, allow, field) {
  check(
    Array.isArray(values) && values.every((x) => allow.includes(x)) && new Set(values).size === values.length,
    'files.' + field + ' must contain distinct formats from ' + allow.join(', '),
  )
  return [...values]
}

// 每个声明只定义直接依赖。解析器补齐缺省值并检查显式关闭。
export const registry = {
  storage: {
    keys: ['database', 'objects'],
    check: 'storage',
    parse(x) {
      check(x.database === undefined || x.database === 'd1', 'storage.database supports d1')
      check(x.objects === undefined || x.objects === 'r2', 'storage.objects supports r2')
      return x.database || x.objects ? x : { database: 'd1' }
    },
  },
  auth: {
    keys: ['mode'],
    check: 'auth',
    requires: () => ({ storage: { database: 'd1' } }),
    parse(x) {
      const mode = x.mode ?? 'anonymous'
      check(['account', 'anonymous'].includes(mode), 'auth.mode must be account or anonymous')
      return { mode }
    },
  },
  entitlements: {
    keys: [],
    check: 'entitlements',
    requires: () => ({ auth: {}, storage: { database: 'd1' } }),
  },
  commerce: {
    keys: [
      'identity',
      'providers',
      'primaryProvider',
      'oneTime',
      'subscriptions',
      'credits',
      'entitlements',
      'upgrades',
    ],
    check: 'commerce',
    conflicts: ['ads'],
    parse(x, all) {
      return normalizeCommerce(
        {
          ...x,
          enabled: true,
          identity: x.identity ?? all.auth?.mode ?? 'account',
          primaryProvider: x.primaryProvider ?? x.providers?.[0] ?? 'waffo',
        },
        false,
      )
    },
    requires: (x) => ({ auth: { mode: x.identity }, entitlements: {} }),
  },
  files: {
    keys: ['import', 'export'],
    check: 'files',
    parse(x) {
      const input = formats(x.import ?? [], ['csv', 'xlsx'], 'import')
      const output = formats(x.export ?? [], ['csv', 'xlsx', 'pdf'], 'export')
      check(input.length + output.length > 0, 'files requires import or export formats')
      return { import: input, export: output }
    },
  },
  seo: {
    keys: ['aiCrawlers', 'indexNow'],
    check: 'seo',
    parse(x) {
      if (x.indexNow !== undefined) {
        known(x.indexNow, ['enabled'], 'seo.indexNow')
        check(typeof x.indexNow.enabled === 'boolean', 'seo.indexNow.enabled must be boolean')
      }
      return x
    },
  },
  analytics: {
    keys: ['revision'],
    check: 'analytics',
    parse(x) {
      const revision = x.revision ?? 'v1'
      check(typeof revision === 'string' && /^[\w.-]{1,64}$/.test(revision), 'invalid analytics.revision')
      return { revision }
    },
  },
  ads: {
    keys: ['provider', 'client', 'slot', 'approved', 'sellers', 'scriptUrl'],
    check: 'ads',
    conflicts: ['commerce'],
  },
}

function expand(declared, preset) {
  known(declared, Object.keys(registry), 'capabilities')
  const selected = new Map()
  const disabled = new Set()
  const requests = { ...presets[preset], ...declared }
  for (const [id, raw] of Object.entries(requests)) {
    const entry = registry[id]
    const opt = typeof raw === 'boolean' ? { enabled: raw } : raw
    known(opt, ['enabled', ...entry.keys], id)
    const { enabled = true, ...values } = opt
    check(typeof enabled === 'boolean', id + '.enabled must be boolean')
    if (!enabled) {
      check(!Object.keys(values).length, 'disabled ' + id + ' cannot declare options')
      disabled.add(id)
      continue
    }
    selected.set(id, { ...values })
  }
  const resolved = {}
  const visiting = new Set()
  const nodes = []
  function visit(id, needed = {}, source = 'preset') {
    check(!disabled.has(id), source + ' requires ' + id + ' but it is disabled')
    check(!visiting.has(id), 'dependency cycle at ' + id)
    const current = resolved[id] ?? selected.get(id) ?? {}
    for (const [k, v] of Object.entries(needed)) {
      check(current[k] === undefined || current[k] === v, source + ' conflicts with ' + id + '.' + k)
      current[k] = v
    }
    if (resolved[id]) return
    visiting.add(id)
    const spec = registry[id]
    const value = spec.parse?.(current, Object.fromEntries(selected)) ?? current
    const deps = spec.requires?.(value) ?? {}
    for (const [dep, options] of Object.entries(deps)) visit(dep, options, id)
    for (const other of spec.conflicts ?? []) check(!selected.has(other), id + ' conflicts with ' + other)
    resolved[id] = { ...value, enabled: true }
    nodes.push({
      id,
      source: Object.hasOwn(declared, id) ? 'explicit' : selected.has(id) ? 'preset' : source,
      requires: Object.keys(deps),
      check: spec.check,
    })
    visiting.delete(id)
  }
  if (preset === 'app') visit('storage', { database: 'd1' }, 'app')
  // 先解析带身份约束的购买，避免匿名默认值覆盖账户。
  if (selected.has('commerce')) visit('commerce')
  for (const id of Object.keys(registry)) if (selected.has(id)) visit(id)
  return { schema: 1, preset, enabled: resolved, nodes, checks: nodes.map((node) => node.check) }
}

export function resolveCapabilities(raw, override, options = {}) {
  for (const id of ['auth', 'storage', 'entitlements', 'files', 'analytics', 'fileProcessing']) {
    check(
      !Object.hasOwn(raw, id),
      'use capabilities.' + (id === 'fileProcessing' ? 'files' : id) + ' instead of ' + id,
    )
  }
  if (options.preset !== undefined && options.preset !== null) {
    check(raw.preset === undefined || raw.preset === options.preset, 'CLI preset conflicts with config')
    raw = { ...raw, preset: options.preset }
  }
  if (raw.preset === undefined && raw.capabilities === undefined) {
    if (raw.commerce?.enabled === false && (raw.template ?? override) === 'saas') {
      check(!raw.features?.payments && !raw.payments, 'remove legacy SaaS payments before disabling Commerce')
      raw = {
        ...raw,
        preset: 'saas',
        capabilities: { auth: raw.features?.login === true ? { mode: 'account' } : false },
        features: { ...raw.features, login: false },
      }
    } else return { raw }
  }
  const preset = raw.preset ?? raw.template ?? override
  check(typeof preset === 'string' && Object.hasOwn(presets, preset), 'unknown preset ' + String(preset))
  check(
    [override, raw.template].every((v) => v == null || v === preset),
    'preset conflicts with template',
  )
  known(
    raw,
    [
      'preset',
      'template',
      'capabilities',
      'slug',
      'environment',
      'noindex',
      'allowIndexingInProduction',
      'brand',
      'site',
      'theme',
      'seo',
      'privacy',
      'features',
      'commerce',
      'metrics',
      'ads',
      'payments',
      'locales',
      'a7s',
      'dataSource',
      'directory',
      'wiki',
      'tool',
      'app',
      'saas',
    ],
    'config',
  )
  if (raw.features !== undefined) {
    known(raw.features, ['login', 'ai', 'payments', 'ads', 'thirdPartyAnalytics'], 'features')
    check(
      Object.values(raw.features).every((flag) => typeof flag === 'boolean'),
      'features values must be boolean',
    )
  }
  for (const id of ['wiki', 'tool', 'saas', 'app']) {
    check(!Object.hasOwn(raw, id) || id === preset, id + ' options conflict with ' + preset)
  }
  if (preset !== 'saas') check(!raw.a7s && !options.a7sModulesOverride, 'a7s.modules requires saas')
  if (preset !== 'lite') check(!raw.directory && !raw.dataSource, 'directory and dataSource require lite')
  const declared = raw.capabilities === undefined ? {} : raw.capabilities
  known(declared, Object.keys(registry), 'capabilities')
  const input = { ...declared }
  for (const [old, id] of [
    ['commerce', 'commerce'],
    ['metrics', 'analytics'],
    ['ads', 'ads'],
  ]) {
    if (raw[old] === undefined) continue
    check(!Object.hasOwn(input, id), 'duplicate ' + old + ' and capabilities.' + id)
    input[id] = raw[old]
  }
  if (options.withAds) {
    check(!Object.hasOwn(input, 'ads'), 'duplicate ads flag')
    input.ads = { provider: options.withAds }
  }
  check(
    !raw.payments && !options.withPayments && raw.features?.payments !== true,
    'use capabilities.commerce instead of legacy payments in composed sites',
  )
  check(
    !raw.features?.login && !raw.features?.ai && !raw.features?.thirdPartyAnalytics,
    'legacy login, AI and thirdPartyAnalytics switches cannot be combined with preset',
  )
  check(!raw.features?.ads || input.ads, 'declare capabilities.ads')
  if (preset === 'saas' && !Object.hasOwn(input, 'auth')) {
    if (input.commerce?.identity === 'anonymous') input.auth = { mode: 'anonymous' }
    if (input.commerce === false || input.commerce?.enabled === false) input.auth = false
  }
  const graph = expand(input, preset)
  const c = graph.enabled
  const account = c.auth?.mode === 'account'
  const server = Boolean(c.commerce || account)
  graph.backend = preset === 'saas' ? 'embedded' : server ? 'commerce-server' : null
  graph.a7sCommerce = server
  graph.access = c.commerce ? 'commerce' : account ? 'account' : c.auth ? 'anonymous' : 'none'
  if (c.seo && raw.seo)
    for (const field of ['aiCrawlers', 'indexNow']) {
      check(c.seo[field] === undefined || raw.seo[field] === undefined, 'duplicate seo.' + field)
    }
  if (!c.seo)
    check(
      !raw.seo?.indexNow?.enabled && raw.noindex !== false && !raw.allowIndexingInProduction,
      'disabled seo requires noindex and IndexNow off',
    )
  const seo = { ...c.seo }
  delete seo.enabled
  const config = {
    ...raw,
    template: preset,
    features: {
      ...raw.features,
      login: preset === 'saas' && account,
      payments: Boolean(c.commerce) && preset === 'saas',
      ads: Boolean(c.ads),
    },
    commerce: c.commerce,
    ads: c.ads,
    metrics: preset === 'saas' ? undefined : c.analytics,
    seo: { ...raw.seo, ...seo },
    ...(!c.seo ? { noindex: true, allowIndexingInProduction: false } : {}),
  }
  if (preset === 'app' && raw.app === undefined)
    config.app = JSON.parse(readFileSync(new URL('../../examples/app-invitation.json', import.meta.url))).app
  if (!raw.privacy?.summary && (c.storage || c.analytics) && !['saas', 'app'].includes(preset)) {
    const storage = c.storage ? 'This site supports private storage for the records you choose to save. ' : ''
    const billing = c.commerce ? 'Purchases create server-side order and access records. ' : ''
    const metrics = c.analytics
      ? 'With permission, we count selected actions without recording their contents.'
      : ''
    config.privacy = { ...raw.privacy, summary: (storage + billing + metrics).trim() }
  }
  if (raw.brand !== undefined) check(record(raw.brand), 'invalid brand')
  if (raw.site !== undefined) check(record(raw.site), 'invalid site')
  if (raw.seo !== undefined) check(record(raw.seo), 'invalid seo')
  if (!raw.environment || raw.environment === 'preview') {
    config.brand = { name: 'Starter Preview', tagline: 'Preview your project.', ...raw.brand }
    config.site = { url: 'https://preview.example', ...raw.site }
    config.seo = {
      defaultDescription:
        raw.brand?.tagline || 'Preview the selected site features and test the main task locally.',
      ...config.seo,
    }
  }
  if (preset === 'saas' && !server) {
    check(
      !options.a7sModulesOverride && !raw.a7s?.modules?.length && !raw.saas?.a7sModules?.length,
      'additional A7s modules require account or commerce',
    )
  }
  return { raw: config, graph }
}
