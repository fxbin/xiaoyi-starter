/**
 * [INPUT]: 站点 commerce 声明与锁定的 A7s 源码。
 * [OUTPUT]: 校验能力组合。生成站内策略、迁移、测试与接入点。
 * [POS]: 新站连接上游，匿名模拟测试独立计入限流。升级时由站主合并。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const flags = ['oneTime', 'subscriptions', 'credits', 'entitlements', 'upgrades']
const fields = new Set(['enabled', 'identity', 'providers', 'primaryProvider', ...flags])
export function normalizeCommerce(raw, legacy) {
  if (raw === undefined) return
  if (!raw || typeof raw.enabled !== 'boolean' || Object.keys(raw).some((k) => !fields.has(k))) {
    throw new Error('commerce requires enabled and known policy fields only')
  }
  if (!raw.enabled) {
    if (Object.keys(raw).length !== 1) throw new Error('Disabled commerce cannot declare capabilities')
    return
  }
  if (legacy) throw new Error('Choose commerce or legacy payments, never both')
  const { identity = 'account', providers = ['waffo'], primaryProvider = 'waffo' } = raw
  if (
    !['account', 'anonymous'].includes(identity) ||
    !Array.isArray(providers) ||
    providers.some((p) => !['waffo', 'dodo', 'stripe'].includes(p)) ||
    new Set(providers).size !== providers.length ||
    !providers.includes(primaryProvider)
  ) {
    throw new Error('Invalid commerce identity, providers or primaryProvider')
  }
  const policy = {
    enabled: true,
    identity,
    providers,
    primaryProvider,
    oneTime: true,
    subscriptions: false,
    credits: false,
    entitlements: true,
    upgrades: false,
  }
  for (const key of flags) {
    if (key in raw && typeof raw[key] !== 'boolean') throw new Error('Invalid commerce.' + key)
    if (key in raw) policy[key] = raw[key]
  }
  if (
    !policy.entitlements ||
    (!policy.oneTime && !policy.subscriptions) ||
    (policy.upgrades && !policy.oneTime) ||
    (identity === 'anonymous' && (policy.subscriptions || policy.credits))
  ) {
    throw new Error(
      'Invalid commerce dependencies: keep entitlements, enable a sale type, use account for subscriptions or credits and oneTime for upgrades',
    )
  }
  return policy
}

const files = {
  'src/commerce/xy-checkout.ts': 'xy-checkout.ts',
  'src/commerce/project-page.ts': 'project-page.ts',
  'tests/e2e-commerce/specs/xy-project.spec.ts': 'project.spec.ts',
  'src/commerce/xy-project.ts': 'xy-project.ts',
  'app-migrations/0001_xy_commerce.sql': 'schema.sql',
  'tests/xy-commerce.test.ts': 'commerce.test.ts',
  'docs/commerce.md': 'guide.md',
  'commerce/catalog.example.json': 'catalog.example.json',
}
const hooks = {
  'tests/e2e-commerce/start-server.mjs': [
    [
      "  if (existsSync('migrations')) {",
      `  runCfSync(cfCli, ['d1','migrations','apply',dbId,'--dir','app-migrations','--table','app_migrations','--local','--persist-to',persistDir],baseEnv)
  if (existsSync('migrations')) {`,
    ],
  ],
  'tests/e2e-commerce/mock-entry.ts': [
    [
      'import { AsyncLocalStorage }',
      "import xyCatalog from '../../commerce/catalog.example.json'\nimport { AsyncLocalStorage }",
    ],
    [
      "      if (url.pathname.startsWith('/api/commerce/')) {",
      `      if (url.pathname.startsWith('/api/commerce/project')) {
        // 仅在本地模拟入口区分匿名与账户买家，保留各自的完整限流。
        const buyer = new Request(request)
        buyer.headers.set('CF-Connecting-IP', '192.0.2.17')
        return commerce(buyer,{ ...reqEnv,COMMERCE_CATALOG:JSON.stringify(xyCatalog) },
          (e)=>e2eMakeAdapters(e as MockEnv),waitUntil,{
            enabled:true,identity:'anonymous',providers:['waffo','dodo'],primaryProvider:'waffo',
            oneTime:true,subscriptions:false,credits:false,entitlements:true,upgrades:true,
          })
      }
      if (url.pathname.startsWith('/api/commerce/')) {`,
    ],
  ],
  'src/commerce/entry.ts': [
    ['import starterWorker', "import { xyPolicy } from './xy-policy.ts'\nimport starterWorker"],
    [
      'commerce(request, reqEnv, undefined, waitUntil)',
      'commerce(request, reqEnv, undefined, waitUntil, xyPolicy)',
    ],
  ],
  'src/commerce/worker.ts': [
    [
      'import { ensureCommerceRuntimeHooks',
      `import { purchase, offers, type Policy } from './xy-checkout.ts'
import { projectAction } from './xy-project.ts'
import { projectPage } from './project-page.ts'
import { ensureCommerceRuntimeHooks`,
    ],
    [
      '  waitUntil?: (promise: Promise<unknown>) => void,\n) {\n  ensureCommerceRuntimeHooks()',
      `  waitUntil?: (promise: Promise<unknown>) => void,
  policy?: Policy,
) {
  ensureCommerceRuntimeHooks()`,
    ],
    [
      "    if (method === 'POST' && (action === 'google/one-tap/start'",
      `    if (policy?.identity === 'anonymous' && action === 'project' && method === 'GET') return projectPage()
    if (policy && action.startsWith('project/') && method === 'POST') {
      if (policy.identity !== 'anonymous') throw new CommerceError('not_found', 404)
      await enforceRateLimit(db, env, request, RATE_LIMITS.checkout)
      return json(await projectAction(db, env, channels, policy, action, await body(request)))
    }
    if (method === 'POST' && (action === 'google/one-tap/start'`,
    ],
    [
      '      const settings = catalog(env)\n      const allChannelKeys',
      `      const settings = !policy ? catalog(env)
        : policy.identity === 'account' ? await offers(db, env, channels, policy, context)
        : { defaultProvider: policy.primaryProvider, products: [] }
      const allChannelKeys`,
    ],
    [
      '        return json(await checkout(db, env, channels, context,',
      `        if (policy) {
          if (policy.identity !== 'account') throw new CommerceError('project_required', 403)
          return json(await purchase(db, env, channels, policy, context, data))
        }
        return json(await checkout(db, env, channels, context,`,
    ],
  ],
  'src/commerce/billing/entitlements.ts': [
    [
      'import { disputedCharge }',
      "import { upgradeGuard } from '../xy-checkout.ts'\nimport { disputedCharge }",
    ],
    [
      '  const current = `FROM starter_charges',
      `  const parentGuard = await hasCommerceTable(db, 'app_intents')
    ? upgradeGuard : "substr(o.request_key,1,4) <> 'xyu-'"
  const current = \`FROM starter_charges`,
    ],
    ['AND c.feature IS NOT NULL`', `AND c.feature IS NOT NULL AND \${parentGuard}\``],
  ],
}
const configPath = 'src/commerce/xy-policy.ts'
export const commercePaths = [...Object.keys(files), ...Object.keys(hooks), configPath]

export async function installCommerce(target, policy) {
  const output = new Map()
  for (const [path, changes] of Object.entries(hooks)) {
    let source = await readFile(join(target, path), 'utf8')
    for (const [needle, replacement] of changes) {
      if (source.split(needle).length !== 2)
        throw new Error('A7s Commerce integration point changed: ' + path)
      source = source.replace(needle, replacement)
    }
    output.set(path, source)
  }
  for (const [path, file] of Object.entries(files)) {
    output.set(path, await readFile(new URL('../../templates/commerce/' + file, import.meta.url)))
  }
  output.set(
    configPath,
    `/**
 * [INPUT]: 从建站配置复制的公开开关。
 * [OUTPUT]: xyPolicy 限制本项目的购买入口。
 * [POS]: 由 Commerce Worker 注入，商户密钥只在运行环境配置。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Policy } from './xy-checkout.ts'
export const xyPolicy: Policy = ${JSON.stringify(policy, null, 2)}
`,
  )
  for (const [path, data] of output) {
    const dest = join(target, path)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, data, { flag: path in hooks ? 'w' : 'wx' })
  }
}
