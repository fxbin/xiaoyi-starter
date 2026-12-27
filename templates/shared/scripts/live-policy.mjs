/**
 * [INPUT]: 验收参数、响应头、静态首页与指定的发布版本。
 * [OUTPUT]: 区分全站和指定爬虫的索引指令，检查版本一致性。区分健康探测和发布验收。
 * [POS]: 静态站与 Commerce 共用。无网络、无写入。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { existsSync, readFileSync } from 'node:fs'

function metadata(html) {
  const head = html
    .replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').split(/<\/head\s*>|<body\b/i)[0]
  return [...head.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)].map(([tag]) => {
    const attrs = {}
    for (const m of tag.matchAll(/\s([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      attrs[m[1].toLowerCase()] = (m[2] ?? m[3] ?? m[4]).trim().replace(/\/$/, '')
    }
    return attrs
  })
}

export function livePolicy(args, local, dry, saas=false) {
  if(args.includes('--revision') || args.filter(x=>x.startsWith('--revision=')).length>1) throw Error('Use one --revision=<SHA>')
  const value = args.find(x=>x.startsWith('--revision='))?.slice(11)
  const checkOnly = args.includes('--health-only')
  if (checkOnly && value !== undefined) throw Error('Choose --health-only or --revision=<SHA>')
  const file='dist-live/revision.txt'
  const expected=checkOnly ? null : value ?? (!saas && existsSync(file) ? readFileSync(file,'utf8').trim() : null)
  if(expected!==null && !/^(?:[\da-f]{40}|[\da-f]{64})$/.test(expected)) throw Error('Expected full lowercase Git SHA')
  if(!expected && !local && !dry && !checkOnly) throw Error('Missing --revision=<SHA>. Use --health-only for endpoint checks.')
  return {expected, scope:expected ? 'revision' : 'health-only', requireHome:!saas}
}

export function privateNoIndex(text,headers) {
  const blocked = value => /(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/i.test(value)
  const general = (headers.get('x-robots-tag') ?? '').split(/(?:^|,)\s*[\w*-]+\s*:/,1)[0]
  return blocked(general) || metadata(text).some(t=>/^robots$/i.test(t.name) && blocked(t.content))
}

export function checkHome(text,headers,policy) {
  const issues=[]
  const robots=/\b(noindex|none)\b/i
  if(robots.test(headers.get('x-robots-tag') ?? '')) issues.push('Unexpected X-Robots-Tag: noindex')
  const tags=metadata(text)
  if(tags.some(t=>/^(robots|googlebot(?:-news)?|bingbot)$/i.test(t.name) && robots.test(t.content))) {
    issues.push('Unexpected HTML robots noindex')
  }
  if (policy.expected && policy.requireHome) {
    const revisions=tags.filter(t=>t.name==='xiaoyi-revision')
    if(revisions.length!==1 || revisions[0].content!==policy.expected) issues.push('Homepage revision mismatch')
  }
  return issues
}

export function disallowsSite(text) {
  let wildcard=false, rules=false
  for(const line of text.split(/\r?\n/)){
    const [,key,value]=line.split('#')[0].match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i) ?? []
    if(!key) continue
    if(key.toLowerCase()==='user-agent'){
      wildcard=(!rules && wildcard) || value==='*'
      rules=false
    }else if(/^(allow|disallow)$/i.test(key)){
      rules=true
      if(wildcard && key.toLowerCase()==='disallow' && value==='/') return true
    }
  }
  return false
}
