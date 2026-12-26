/**
 * [INPUT]: 选定模板、八语教程和官网 package.json 的展示版本。
 * [OUTPUT]: 演示控件、下载、命令、专题与快速开始。
 * [POS]: 只生成静态标记，交互由 detail.ts 增强。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { lang } from './copy.ts'
export { lang } from './copy.ts'
import website from '../../package.json' with { type: 'json' }
import examples from '../../public/resources.json' with { type: 'json' }
import { escapeHtml as e } from '../lib/seo.ts'
import type { DirectoryItem } from './types.ts'

export const repo = 'https://github.com/fxbin/xiaoyi-starter'
export const tag = 'v'+website.version
export const release = repo+'/releases/tag/'+tag
const langSuffix=(locale:string)=>locale==='zh-CN'?'.zh-CN':locale==='ja'?'.ja':''
const clone = `git clone --branch ${tag} --depth 1 ${repo}.git
cd xiaoyi-starter
pnpm install --frozen-lockfile`
export function guide(locale:string,home:string) {
 const t=lang(locale)
 return `<article class="guide">
 <small>${tag.toUpperCase()} &nbsp; / &nbsp; MIT</small>
 <h1>${t.quick}</h1>
 <p>${t.intro}</p>
 <h2>01　${t.get}</h2><pre>${clone}</pre>
 <h2>02　${t.plan}</h2>
 <p>${t.folder}</p>
 <pre>pnpm create:site --config examples/directory.json --target ../my-directory --plan
pnpm create:site --config examples/directory.json --target ../my-directory
cd ../my-directory
pnpm install --frozen-lockfile
pnpm build
pnpm preview</pre>
 <details><summary>${t.six}</summary>
 <p>${t.dataset}</p>
 <a class="secondary" href="/resources.json" download>resources.json ↓</a></details>
 <h2>03　${t.customize}</h2>
 <p>${t.customizeBody}</p>
 <h2>${t.assistant}</h2>
 <blockquote>${t.prompt}</blockquote>
 <div class="choices"><a class="primary" href="${home}templates/directory-website-template/">${t.tryDirectory} →</a>
 <a href="${repo}/blob/${tag}/README${langSuffix(locale)}.md">README${langSuffix(locale) ? "" : " (EN)"} ↗</a></div></article>`
}
export function topics(locale:string,home:string) {
 const t=lang(locale)
 const lists = [
  ['static-sites',t.staticTitle,t.staticDesc,['directory','wiki','tool-i18n']],
  ['interactive-guides',t.gameTitle,t.gameDesc,['wiki-game','wiki-farm']],
  ['client-tools',t.clientTitle,t.clientDesc,['tool-i18n','saas-app']]
 ] as const
 return lists.map(([key,title,desc,names])=>({key,title,desc,names:names as readonly string[],href:home+'collections/'+key+'/'}))
}
export function collections(locale:string,home:string) {
 const t=lang(locale)
 return `<section class="groups" id="collections"><h2>${t.byProject}</h2><div>${topics(locale,home).map(g=>`<a href="${g.href}"><b>${g.title} ↗</b><p>${g.desc}</p></a>`).join('')}</div></section>`
}
export function decision(key:string,locale:string){
 const t=lang(locale)
 if(key==='static-sites')return t.staticChoice
 if(key==='interactive-guides')return t.gameChoice
 return t.clientChoice
}
function widget(name:string,locale:string) {
 const t=lang(locale)
 const field=(id:string,label:string,v:number,max:number)=>`<label>${label}<input name="${id}" type="number" value="${v}" min="1" max="${max}" required></label>`
 const choice=(v:string,s:string)=>`<option value="${v}">${s}</option>`
 if(name==='directory')return `<label>${t.filter}<select name="group">${choice('',t.all)}${choice('docs',t.docs)}${choice('code',t.code)}</select></label>
 <ul>${examples.items.map(row=>`<li data-group="${row.category==='Documentation'?'docs':'code'}"><a href="${e(row.url)}" target="_blank" rel="noopener noreferrer">${e(row.title)} ↗</a></li>`).join('')}</ul>`
 if(name==='wiki')return `<label>${t.find}<input name="term" type="search" placeholder="Markdown / JSON"></label>
 <details><summary>Markdown</summary><p>${t.markdown}</p></details>
 <details><summary>JSON</summary><p>${t.json}</p></details>`
 if(name==='tool-i18n')return `<label>${t.lines}<textarea rows="4" name="list" maxlength="60000">Kyoto
 Kyoto
杭州
Tokyo</textarea></label><button type="button" class="secondary" data-export>${t.txt} ↓</button>`
 if(name==='saas-app')return `<div class="fields">${field('hours',t.hours,6,10000)}${field('rate',t.rate,75,100000)}</div>`
 if(name==='wiki-game')return `${field('qty',t.lanterns,2,999)}<div class="materials">${[t.wire,t.paper].map((m,i)=>`<label><input type="checkbox">${m} × <b data-unit="${i+2}">${(i+2)*2}</b></label>`).join('')}</div>`
 return `${field('day',t.day,2,28)}<p>${t.days}</p>`
}
export function example(item:DirectoryItem,locale:string,home:string){
 const t=lang(locale)
 const {name,category}=item
 const cmd=`pnpm create:site --config examples/${name}.json --target ../my-${name}`
 const setup=`${clone}
${cmd} --plan
${cmd}
cd ../my-${name}
pnpm install --frozen-lockfile
${category==='SaaS'?'pnpm dev':'pnpm build\npnpm preview'}`
 const desc:Record<string,string>={
 directory:t.dirHint,
 wiki:t.wikiHint}
 return `<section class="trybox" data-demo="${name}"><small>${t.sample}</small>
 <h2>${t.try}</h2><p>${e(desc[name]??item.translations?.[locale]?.check??item.check)}</p>
 <div class="play">${widget(name,locale)}<output aria-live="polite"></output></div>
 <p class="fine">${t.local}</p></section>
 <section class="setup"><h2>${t.generate}</h2>
 <p>${t.setup}</p>
 <pre tabindex="0">${e(setup)}</pre>
 <div class="choices"><button type="button" class="primary" data-copy-id="${e(setup)}" data-copied-msg="${t.copied}" data-copy-failed-msg="${t.manual}">${t.copy}</button><a class="secondary" href="/${name}.json" download="${name}.json" data-download-link data-file-name="${name}.json">${t.download} ↓</a></div>
 <span role="status" data-copy-id-status></span>
 ${category==='SaaS'?`<p>${t.billing} <a href="${repo}/blob/${tag}/templates/saas-overlay/docs/xiaoyi-saas-guide.md">Commerce ↗</a></p>`:''}
 ${name==='directory'?`<a class="secondary" href="/resources.json" download>resources.json ↓</a><p>${t.resources}</p>`:''}
 <a href="${home}about/">${t.quick} →</a></section>`
}
