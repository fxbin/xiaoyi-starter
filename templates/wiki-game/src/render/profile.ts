/**
 * [INPUT]: content/game.json、当前语言的文章和发布模式。
 * [OUTPUT]: 图鉴、配方、物品出处与来源核对卡。
 * [POS]: 游戏站替换普通 Wiki 行业入口。浏览器只读生成的标记。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import catalog from '../../content/game.json' with {type:'json'}
import { escapeHtml as e } from '../lib/seo.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import type { LocaleWikiData, WikiArticle } from '../lib/wiki-loader.ts'
import { relic } from './relics.ts'

interface Entry {
  place:string
  icon:string
  patch:string
  source:string
  recipe?:{station:string;needs:Record<string,number>}
}
interface Game {
  sample:boolean
  patch:string
  platform:string
  featured:string[]
  items:Record<string,Entry>
}

export function checkCatalog(game:Game,slugs:string[],live:boolean) {
  if (live && game.sample!==false) throw new Error('Demo game data cannot go live')
  if (!game.patch?.trim() || !game.platform?.trim()) throw new Error('Missing game version or platform')
  const names=new Set(slugs)
  if (names.size!==Object.keys(game.items).length || !game.featured.length ||
    new Set(game.featured).size!==game.featured.length || game.featured.some(k=>!names.has(k))) throw new Error('Game index mismatch')
  for (const slug of names) {
    const item=game.items[slug]
    if (!Object.hasOwn(game.items,slug) || !item.place?.trim() || !item.patch?.trim() || !item.source?.trim()) throw new Error('Incomplete game entry: '+slug)
    relic(item.icon)
    if (!game.sample && (!URL.canParse(item.source) || new URL(item.source).protocol!=='https:')) throw new Error('Missing HTTPS source: '+slug)
    if (live && item.patch!==game.patch) throw new Error('Recheck patch: '+slug)
    if (!item.recipe) continue
    const materials=Object.entries(item.recipe.needs)
    if (!item.recipe.station?.trim() || !materials.length) throw new Error('Empty recipe: '+slug)
    for(const [name,count] of materials) {
      if (!names.has(name) || name===slug || !Number.isSafeInteger(count) || count<1 || count>99999) throw new Error('Invalid ingredient: '+name)
    }
  }
}

export function wikiProfile(site:SiteConfig,data:LocaleWikiData,route:(s:string)=>string,mode:string) {
  const game:Game=catalog
  const entries=new Map(data.articles.map(a=>[a.slug,a] as const))
  checkCatalog(game,[...entries.keys()],mode==='live')
  const byId=(slug:string)=>entries.get(slug) as WikiArticle
  const url=(slug:string)=>e(route('/articles/'+slug+'/'))
  const rows=[...new Set([...game.featured,...entries.keys()])]
  const recipes=rows.filter(slug=>game.items[slug].recipe)
  const cfg=site.wiki
  if(cfg?.profile!=='game') throw new Error('Game profile is missing')
  const badge=(patch:string)=>`<span class="edition">${e(game.platform)} · v${e(patch)}${patch!==game.patch?' · Recheck':''}${game.sample?' · Demo':''}</span>`

  function planner(keys:string[]) {
    if(!keys.length) return ''
    return `<section class="forge" id="craft" data-version="${e(game.patch)}">
      <div class="block-head"><h2>Crafting planner</h2><span aria-hidden="true">✦</span></div>
      ${keys.length>1?`<label class="chooser" hidden>Recipe<select data-recipe>${keys.map(k=>`<option value="${k}">${e(byId(k).title)}</option>`).join('')}</select></label>`:''}
      ${keys.map(k=>{
        const item=game.items[k]
        const recipe=item.recipe
        if(!recipe) return ''
        return `<div data-plan="${k}">
        <div class="making">${relic(item.icon)}<div><a href="${url(k)}">${e(byId(k).title)}</a><small>${e(recipe.station)}</small></div>
        <div class="amount" hidden><button type="button" data-step="-1" aria-label="Make fewer">−</button><output aria-label="Craft quantity">1</output><button type="button" data-step="1" aria-label="Make more">+</button></div></div>
        <div class="materials"><strong>Materials</strong><span aria-live="polite" data-progress></span></div>
        ${Object.entries(recipe.needs).map(([id,count])=>`<div class="ingredient" data-unit="${count}"><label hidden><input type="checkbox" aria-label="Collected ${e(byId(id).title)}"></label><a href="${url(id)}">${relic(game.items[id].icon)}${e(byId(id).title)}</a><b>× ${count}</b></div>`).join('')}
        <div class="plan-actions"><small data-local></small><button type="button" data-reset hidden>Reset</button></div>
        </div>`
      }).join('')}</section>`
  }
  function article(a:WikiArticle) {
    const item=game.items[a.slug]
    const used=recipes.filter(k=>Object.hasOwn(game.items[k].recipe?.needs ?? {},a.slug))
    return `<div class="game-facts">${relic(item.icon)}<div><strong>${e(item.place)}</strong>
    <div>${badge(item.patch)} · ${game.sample?'Fictional rules':`<a href="${e(item.source)}" rel="noopener noreferrer">Source ↗</a>`}</div></div></div>
    ${used.length?`<p class="uses">Used in ${used.map(k=>`<a href="${url(k)}">${e(byId(k).title)}</a>`).join(' · ')}</p>`:''}
    ${item.recipe?planner([a.slug]):''}`
  }
  const home=(search:string)=>`<div class="game-hub">
  <section class="valley"><div class="shell">
    <div class="eyebrow">${e(cfg.heroEyebrow)}</div>
    <h1>${e(cfg.heroTitle)}</h1>
    <p class="wiki-lead">${e(cfg.heroDescription)}</p>
    ${search}
    <div class="trail">${badge(game.patch)}<a href="${url(data.articles[0].slug)}">Start here →</a></div>
  </div></section>
  <div class="shell game-layout">
    <section id="codex"><div class="block-head"><h2>Field index</h2><span data-total aria-live="polite">${rows.length} entries</span></div>
    <nav class="groups" aria-label="Filter index" hidden><button data-group="" aria-pressed="true">All</button>${data.sections.map(s=>`<button data-group="${e(s.slug)}" aria-pressed="false">${e(s.title)}</button>`).join('')}</nav>
    <div class="game-grid">${rows.map(k=>{
      const a=byId(k)
      return `<a class="game-entry" data-kind="${e(a.sectionSlug)}" href="${url(k)}">${relic(game.items[k].icon)}<span><strong>${e(a.title)}</strong><small>${e(a.section)}</small></span></a>`
    }).join('')}</div></section>
    ${recipes.length?planner(recipes):'<section id="craft" class="forge"><h2>Crafting</h2><p>No recipes for this version.</p></section>'}
  </div></div>`
  return {home,article}
}
