/**
 * [INPUT]: 本地 Git 的可达历史、作者元数据、文件路径和文本对象。
 * [OUTPUT]: 发现个人目录、私有资料或个人邮箱时返回失败。只打印对象 ID 和类别。
 * [POS]: 在 CI 安装依赖前执行。密钥规则交给 Gitleaks。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { execFileSync } from 'node:child_process'

const maxBuffer = 128 * 1024 * 1024
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer })
const privateFile = /(^|\/)(\.env(?:\.|$)|\.dev\.vars(?:\.|$)|[^/]+\.(?:secrets\.json|pem|p12|key)$)/i
const personalPath = /(?:\/(?:Users|home)\/[\w.-]+\/|[a-z]:\\Users\\[^\\\s]+\\|~\/Desktop\/)/i
const personalEmail = /[\w.+-]+@(?:gmail|outlook|hotmail|qq|163|icloud)\.com\b/i
const failed = new Set()
function inspect(id, text) {
  if (personalPath.test(text)) failed.add(id + ' personal directory')
  if (personalEmail.test(text)) failed.add(id + ' personal email')
}

if (git('rev-parse', '--is-shallow-repository').trim() === 'true') throw new Error('Fetch the complete Git history first.')
for (const name of git('log', '--all', '--format=', '--name-only', '-z', '-m').split('\0')) {
  if (/(^|\/)docs\/internal\//i.test(name) ||
    (privateFile.test(name) && !/(?:^|\/)\.(?:env|dev\.vars)\.example$/.test(name))) {
    failed.add('private file in history')
  }
}
const ids = git('rev-list', '--objects', '--all', '--no-object-names')
const objects = execFileSync('git', ['cat-file', '--batch-check=%(objectname) %(objecttype)'], {
  input: ids, encoding: 'utf8', maxBuffer,
})
const files = objects.trim().split('\n').filter(row => / (blob|commit|tag)$/.test(row)).map(row => row.split(' ')[0])
// 用对象长度切分批次，避免二进制内容中的换行破坏边界。
for (let i = 0; i < files.length; i += 64) {
  const input = files.slice(i, i + 64).join('\n') + '\n'
  const batch = execFileSync('git', ['cat-file', '--batch'], { input, maxBuffer })
  let offset = 0
  while (offset < batch.length) {
    const end = batch.indexOf(10, offset)
    const [id, , size] = batch.toString('ascii', offset, end).split(' ')
    if (end < 0 || !/^\d+$/.test(size)) throw new Error('Invalid Git object')
    const content = batch.subarray(end + 1, end + 1 + Number(size))
    if (!content.includes(0)) inspect(id.slice(0, 12), content.toString())
    offset = end + 2 + Number(size)
  }
}
if (failed.size) throw new Error([...failed].join('\n'))
console.log('Public repository checks passed.')
