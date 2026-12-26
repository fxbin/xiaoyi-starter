/**
 * [INPUT]: 农场数据、当前语言的 Wiki 文章和发布模式。
 * [OUTPUT]: 种植日历、作物对比、村民礼物和双向详情链接。
 * [POS]: 仅农场 Wiki 使用。静态版保留价格、季节和全部条目。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import catalog from '../../content/farm.json' with {type:'json'}
import {checkFarm,type Farm} from '../lib/harvest.ts'
import {escapeHtml as e} from '../lib/seo.ts'
import type {SiteConfig} from '../lib/site-config.ts'
import type {LocaleWikiData,WikiArticle} from '../lib/wiki-loader.ts'

const f:Farm=catalog
function art(icon:number){
  return `<span class="painting" style="background-position:${(icon%4)*100/3}% ${Math.floor(icon/4)*100/3}%" aria-hidden="true"></span>`
}

export function wikiProfile(site:SiteConfig,data:LocaleWikiData,route:(p:string)=>string,mode:string){
  const cfg=site.wiki
  if(cfg?.profile!=='farm') throw new Error('Farm profile required')
  const names=new Map(data.articles.map(a=>[a.slug,a.title]))
  checkFarm(f,[...names.keys()],mode==='live')
  const title=(k:string)=>e(names.get(k) ?? k)
  const href=(k:string)=>e(route('/articles/'+k+'/'))
  const link=(k:string)=>`<a href="${href(k)}">${title(k)}</a>`
  const crops=Object.entries(f.crops)
  const people=Object.entries(f.villagers)
  const badge=`v${e(f.patch)} · ${f.sample?'Fictional game demo':`<a href="${e(f.source)}" rel="noopener noreferrer">Game source ↗</a>`}`
  const favorites=(keys:string[])=>keys.map(k=>`<a href="${href(k)}">${art(f.crops[k].icon)}${title(k)}</a>`).join('')
  const grow=(k:string)=>f.crops[k].grow+' days'+(f.crops[k].again?' · then every '+f.crops[k].again+' days':'')
  const more=data.articles.filter(a=>!Object.hasOwn(f.crops,a.slug)&&!Object.hasOwn(f.villagers,a.slug))
  function article(a:WikiArticle) {
    const k=a.slug
    const crop=Object.hasOwn(f.crops,k)?f.crops[k]:undefined
    const v=Object.hasOwn(f.villagers,k)?f.villagers[k]:undefined
    const jump=e(route('/'))
    const facts=crop?`
      <div class="fact-name">${art(crop.icon)}<strong>${e(crop.season)} · ${grow(k)}</strong></div>
      <p>Seed ${crop.seed}g · Sells for ${crop.sell}g · Plant by day ${f.days-crop.grow}</p>
      <p>Loved by ${people.filter(([,person])=>person.loves.includes(k)).map(([id])=>link(id)).join(', ')||'no listed villagers'}</p>
      <a href="${jump}?crop=${k}#planting">Plan this crop →</a>`:
      v?`<div class="fact-name">${art(v.icon)}<strong>Birthday · ${e(v.season)} ${v.day}</strong></div>
        <div class="favorites">${favorites(v.loves)}</div>`:
        `<a href="${jump}#planting">Open the planting calendar →</a>`
    return `<aside class="farm-facts">${facts}<small>${badge}</small></aside>`
  }
  const home=(search:string)=>`<div class="almanac">
    <section class="homestead"><div class="shell">
      <div class="eyebrow">${e(cfg.heroEyebrow)}</div>
      <h1>${e(cfg.heroTitle)}</h1>
      <p class="wiki-lead">${e(cfg.heroDescription)}</p>
      ${search}
      <div class="intro-links">${more.map(a=>link(a.slug)).join(' · ')} <span>${badge}</span></div>
    </div></section>
    <div class="shell">
    <section id="planting" aria-label="Planting planner">
      <div class="block-head"><h2>Planting calendar</h2>
        <div class="seasons" hidden>${f.seasons.map((s,i)=>`<button data-season="${i}" aria-pressed="false">${e(s)}</button>`).join('')}</div>
      </div>
      <div class="farm-layout">
        <section class="dates paper" hidden>
          <div class="date-title"><h3 data-date></h3><span data-left></span></div>
          <div class="days">${Array.from({length:f.days},(_,i)=>`<button data-day="${i+1}">${i+1}</button>`).join('')}</div>
          <div class="legend"><span>Planting day</span><span>Harvest days</span></div>
          <div data-result role="status"></div>
        </section>
        <section class="prices paper">
          <div class="price-head"><h3>Crop comparison</h3>
          <label hidden><input type="checkbox" data-replant checked> Replant after harvest</label></div>
          <div class="table-wrap"><table>
          <thead><tr><th>Crop</th><th data-time>Season</th><th>Seed</th><th data-yield>Sale</th><th data-net>Growth</th></tr></thead>
          <tbody>${crops.map(([k,c])=>`<tr data-crop="${k}">
          <th scope="row"><button hidden aria-pressed="false">${art(c.icon)}${title(k)}</button><a href="${href(k)}">${title(k)}</a></th>
          <td>${e(c.season)}</td><td>${c.seed}g</td><td>${c.sell}g</td><td>${grow(k)}</td></tr>`).join('')}
          </tbody></table></div>
          <p class="fallow" hidden></p>
          <p class="basis" hidden>Select a crop to see harvest dates. Net = sales − seed costs per plot.</p>
          <details><summary>How the calendar works</summary>
          <p>Planting day counts as day zero. The last harvest can fall on day ${f.days}. Each harvest sells one item. Repeat crops regrow without a new seed. Replanting buys a new seed on harvest day only if another crop will ripen. No carryover, boosts or labor costs. All figures are game gold (g).</p></details>
        </section>
      </div>
    </section>
    <section id="gifts">
      <div class="block-head"><h2>Village gifts</h2><label hidden>Who loves <select data-gift><option value="">Any crop</option>${crops.map(([k])=>`<option value="${k}">${title(k)}</option>`).join('')}</select></label></div>
      <div class="neighbors">${people.map(([k,v])=>`<article class="neighbor paper" data-person="${k}">
        <div class="person">${art(v.icon)}<div><h3>${link(k)}</h3><small>Birthday · ${e(v.season)} ${v.day}</small></div></div>
        <div class="favorites">${favorites(v.loves)}</div>
      </article>`).join('')}</div>
      <p data-no-gift hidden>No favorite matches. Try another crop.</p>
    </section>
    <nav class="all-crops" hidden aria-label="Crop guides"><h2>Crop guides</h2>${crops.map(([k])=>link(k)).join(' ')}</nav>
    </div></div>`
  return {article,home}
}
