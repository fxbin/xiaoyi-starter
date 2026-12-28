/**
 * [INPUT]: 已展开的能力图与 templates/capabilities 下的独立实现。
 * [OUTPUT]: 按需分发服务、浏览器模块、授权适配器和验收命令。
 * [POS]: 预演与生成共用文件映射。独立站不读取母工程。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFile, readdir } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { createRequire } from 'node:module'
const root = resolve(import.meta.dirname, '../../templates/capabilities')
const source = (name) => readFile(join(root, name), 'utf8')
const json = (value) => JSON.stringify(value, null, 2) + '\n'
const require = createRequire(import.meta.url)

async function fileModule(files) {
  const { build } = await import('esbuild-wasm')
  const modules = [...new Set([...files.import, ...files.export])]
  const fields = (names, method) => names.map((name) => name + ':' + name + '.' + method).join(',')
  const imports = modules.map((name) => `import * as ${name} from './${name}.mjs'`).join('\n')
  const entry = (await source('files.mjs')).replace(
    /import [^\n]+ from 'selected-codecs'/,
    imports +
      '\nconst readers={' +
      fields(files.import, 'read') +
      '}, writers={' +
      fields(files.export, 'write') +
      '}',
  )
  const result = await build({
    stdin: { contents: entry, resolveDir: root },
    bundle: true,
    platform: 'browser',
    write: false,
    format: 'esm',
    target: 'es2022',
    minify: true,
    legalComments: 'inline',
  })
  const licenses = []
  const deps = modules.flatMap(
    (name) =>
      ({
        csv: ['papaparse'],
        xlsx: ['fflate'],
        pdf: ['pdf-lib', '@pdf-lib/standard-fonts', '@pdf-lib/upng', 'pako', 'tslib'],
      })[name],
  )
  for (const dep of deps) {
    let dir = dirname(require.resolve(dep, { paths: [root, dirname(require.resolve('pdf-lib'))] }))
    while (!(await readdir(dir)).includes('package.json')) {
      if (dir === dirname(dir)) throw Error('Missing package metadata for ' + dep)
      dir = dirname(dir)
    }
    const file = (await readdir(dir)).find((name) => /^license(\..+)?$/i.test(name))
    if (!file) throw Error('No license for ' + dep)
    licenses.push(dep + '\n' + (await readFile(join(dir, file), 'utf8')))
  }
  return { bundle: result.outputFiles[0].contents, licenses: licenses.join('\n\n') }
}

export async function identityAdapter(anonymous) {
  const text = await source('access.ts')
  const account = `const context=await resolveAccount(request,env)
  requireCurrentScope(request,context)
  if(context.source!=='session')throw new CommerceError('forbidden',403)`
  if (!anonymous)
    return text
      .replace('// AUTH_IMPORT', "import { resolveAccount, requireCurrentScope } from './accounts.ts'")
      .replace('// AUTH_CONTEXT', account)
  return text
    .replace('// AUTH_IMPORT', "import { projectContext } from './xy-project.ts'")
    .replace(
      '// AUTH_CONTEXT',
      'const context=await projectContext(db,_credentials?.project,_credentials?.recovery)',
    )
}
export function capabilityScripts(graph) {
  if (!graph) return {}
  return {
    ...(graph.backend === 'commerce-server'
      ? { 'capabilities:install': 'cd commerce-server && pnpm install --frozen-lockfile' }
      : {}),
    'capabilities:check': 'node scripts/capabilities.mjs',
    'verify:capabilities': 'node scripts/capabilities.mjs --full',
    ...(graph.enabled.seo ? { 'seo:task': 'node scripts/seo-task.mjs' } : {}),
  }
}

export async function capabilityOutputs(graph, plan = false) {
  const map = new Map()
  if (!graph) return map
  const c = graph.enabled
  const put = (name, text) => map.set(name, Buffer.from(text))
  const copy = async (name, file) => put(name, await source(file))
  await copy('docs/capabilities.md', 'guide.md')
  await copy('scripts/capabilities.mjs', 'verify.mjs')
  if (graph.a7sCommerce) await copy('scripts/verify-identity.mjs', 'verify-identity.mjs')
  if (c.storage) {
    await copy('integrations/services.mjs', 'services.mjs')
    put(
      'integrations/policy.mjs',
      `/**
 * [INPUT]: 生成时选中的服务端能力。
 * [OUTPUT]: 暴露 policy 和 access。
 * [POS]: 仅控制站内服务，密钥来自部署环境。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export const policy = ${json(c)}export const access = ${JSON.stringify(graph.access)}\n`,
    )
    if (c.storage.database) {
      const ddl = [await source('storage.sql')]
      if (graph.access === 'anonymous') ddl.push(await source('auth.sql'))
      if (c.entitlements && !c.commerce) ddl.push(await source('entitlements.sql'))
      put('integrations/capabilities.sql', ddl.join('\n'))
    }
  }
  if (c.files) {
    const { bundle, licenses } = plan ? { bundle: '', licenses: '' } : await fileModule(c.files)
    put('public/xy-files.mjs', bundle)
    put('public/xy-files.LICENSE.txt', licenses)
    await copy('scripts/check-files.mjs', 'check-files.mjs')
  }
  if (c.seo) await copy('scripts/seo-task.mjs', 'seo-task.mjs')
  if (c.analytics) {
    await copy('public/xy-analytics.mjs', 'analytics.mjs')
    if (graph.preset === 'saas')
      for (const file of ['outcome-worker.mjs', 'metrics.sql']) {
        await copy('scripts/' + file, '../shared/scripts/' + file)
      }
  }
  const checks =
    graph.preset === 'saas'
      ? ['typecheck', 'lint', 'build', 'xiaoyi:check', 'security:scan']
      : ['verify:local']
  if (c.ads) checks.push('ads:check')
  if (graph.preset !== 'saas' && c.analytics) checks.push('analytics:check')
  const backendChecks = graph.a7sCommerce
    ? ['test:commerce', ...(c.commerce ? ['test:xy-commerce', 'test:e2e:commerce:mock'] : [])]
    : []
  const commands = checks.map((task) => ({ dir: '.', task }))
  if (graph.backend === 'commerce-server')
    backendChecks.unshift('typecheck', 'lint', 'build', 'xiaoyi:check', 'security:scan')
  for (const task of backendChecks)
    commands.push({ dir: graph.backend === 'commerce-server' ? 'commerce-server' : '.', task })
  graph.commands = commands
  graph.artifacts = [...map.keys()].sort()
  put('capabilities.json', json(graph))
  return map
}
