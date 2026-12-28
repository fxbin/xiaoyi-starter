/**
 * [INPUT]: 真实问题、证据、交付物、目标路径和复测方式。
 * [OUTPUT]: 在 docs/internal 生成选题卡，核验任务重复和实际交付路径。
 * [POS]: 面向站主的生产流程。不会自动新增公开路由或提交索引。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  realpathSync,
  statSync,
} from 'node:fs'
import { resolve, sep } from 'node:path'
const folder = 'docs/internal/seo'
const [action, slug] = process.argv.slice(2)
if (!['new', 'check'].includes(action) || !/^[a-z][a-z0-9-]{0,70}$/.test(slug ?? ''))
  throw Error('seo:task new|check <slug>')
const path = folder + '/' + slug + '.json'
const fields = [
  'audience',
  'question',
  'input',
  'deliverable',
  'evidence',
  'decision',
  'route',
  'artifact',
  'acceptance',
  'recheck',
]
if (action === 'new') {
  mkdirSync(folder, { recursive: true })
  writeFileSync(path, JSON.stringify(Object.fromEntries(fields.map((k) => [k, ''])), null, 2) + '\n', {
    flag: 'wx',
  })
} else {
  const card = JSON.parse(readFileSync(path))
  for (const field of fields)
    if (typeof card[field] !== 'string' || !card[field].trim()) throw Error('Missing ' + field)
  if (!['edit', 'feature', 'file', 'page'].includes(card.decision) || !/^\/(?!\/)[^?#]*$/.test(card.route))
    throw Error('Invalid decision or route')
  const normal = (s) => s.toLowerCase().trim().replace(/\s+/g, ' ')
  for (const file of readdirSync(folder).filter(
    (item) => item.endsWith('.json') && item !== slug + '.json',
  )) {
    const prior = JSON.parse(readFileSync(folder + '/' + file))
    if (prior.question && normal(prior.question) === normal(card.question) && prior.route !== card.route)
      throw Error('Review existing intent in ' + file)
  }
  if (
    !existsSync(card.artifact) ||
    !realpathSync(card.artifact).startsWith(resolve('.') + sep) ||
    !statSync(card.artifact).isFile()
  )
    throw Error('Missing local delivery artifact')
}
console.log(JSON.stringify({ action, path, scope: 'local only' }))
