#!/usr/bin/env node
/**
 * [INPUT]: pnpm 子命令、版本范围、站点路径和本地验收资料。
 * [OUTPUT]: 输出 JSON 或中文周报，独立执行预演、站点登记、接续和归档。
 * [POS]: 不改版本锁，不部署，不为现有站执行 A7s 升级或数据库写入。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { parseArgs } from 'node:util'
import { ensureSupportedNodeVersion } from './lib/node-version-guard.mjs'
import { PREVIOUS_A7S, UPSTREAM_A7S } from './lib/constants.mjs'
import { checkRelease, releaseDiff, resolveRelease } from './lib/releases.mjs'
import { rehearse } from './lib/rehearsal.mjs'
import { inventory, recordSite } from './lib/sites.mjs'
import { syncOrPlanSite } from './lib/sync.mjs'
import { weekly } from './lib/weekly.mjs'

const commands = {
  'upstream:check': [],
  'upstream:diff': ['from', 'to', 'source'],
  'upstream:verify': ['from', 'to', 'source', 'mock'],
  'upstream:weekly': ['root', 'source', 'verify-new'],
  'sites:status': ['root'],
  'sites:adopt': ['target','host','environment','revision','manifest','apply'],
  'sites:promote': ['target','to','apply'],
  'sites:archive': ['target','apply'],
  'sites:start': ['target', 'goal'],
  'sites:ready': ['target', 'evidence'],
  'sites:feedback': ['target', 'input'],
  'overlay:plan': ['target'],
  'overlay:sync': ['target', 'apply'],
}

async function main() {
  ensureSupportedNodeVersion()
  const [cmd, ...rest] = process.argv.slice(2)
  if (!Object.hasOwn(commands, cmd)) throw new Error('请指定维护命令 ' + Object.keys(commands).join(' / '))
  const options = Object.fromEntries(commands[cmd].map(name => [name, {
    type: ['apply', 'mock', 'verify-new'].includes(name) ? 'boolean' : 'string',
  }]))
  const { values } = parseArgs({ args: rest[0] === '--' ? rest.slice(1) : rest, options })
  if (cmd.startsWith('overlay:')) return syncOrPlanSite({
    targetPath: values.target, overlay: true, apply: cmd === 'overlay:sync' && values.apply === true,
  })
  if (cmd === 'sites:status') return inventory(values.root)
  if (cmd.startsWith('sites:')) return recordSite(cmd.split(':')[1], values)
  if (cmd === 'upstream:check') return checkRelease()
  if (cmd === 'upstream:weekly') return weekly(values)
  if (cmd === 'upstream:diff') {
    const from = resolveRelease(values.from ?? UPSTREAM_A7S.tag)
    const to = values.to ? resolveRelease(values.to) : checkRelease().latest
    return releaseDiff(from, to, values.source)
  }
  const to = resolveRelease(values.to ?? UPSTREAM_A7S.tag)
  const from = resolveRelease(values.from ?? (to.tag === UPSTREAM_A7S.tag ? PREVIOUS_A7S.tag : UPSTREAM_A7S.tag))
  return rehearse({ from, to, source: values.source, mock: values.mock })
}

main().then(result => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  if (result.error || ['tag-mismatch', 'behind-pin'].includes(result.status)) process.exitCode = 1
}).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
