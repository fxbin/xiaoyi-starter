/**
 * [INPUT]: 创作页目录、Vite 资源与共享 SEO 函数。
 * [OUTPUT]: 每个工具独立 HTML。私有入口无正文、不进入站点地图。
 * [POS]: 仅发布公开样例。个人输入和凭证由浏览器运行时处理。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type {SiteConfig} from '../lib/site-config.ts'
import {escapeHtml as esc,renderHeadHtml,renderBrandEntityJsonLd,renderLlmsTxt,renderRobotsTxt,renderSecurityHeaders,renderSitemapXml} from '../lib/seo.ts'

export function buildAllToolPages(site:SiteConfig,mode:'live'|'preview',assets:{cssHref:string;appScript?:string}){
  const studio=site.studio!
  if(site.site.defaultLocale!=='en' || site.site.supportedLocales.length!==1 || !studio.pages.length) throw Error('Studio requires English pages')
  if(!studio.pages.every(p=>['portrait','square','landscape'].includes(p.format)))throw Error('Invalid page format')
  const pages:Array<{route:string;outputFile:string;html:string}>=[]
  const visible:Array<{path:string;title:string;description:string}>=[]
  const app=site.template==='app'
  const choices=studio.pages.map(p=>{
    if(!/^[a-z][a-z0-9-]{0,47}$/.test(p.slug) || ['api','open','privacy','assets'].includes(p.slug))throw Error('Check studio route')
    return `<a href="/${p.slug}/">${esc(p.title)}</a>`
  }).join('')
  if(new Set(studio.pages.map(p=>p.slug)).size!==studio.pages.length)throw Error('Duplicate studio route')
  function add(route:string,title:string,description:string,interactive=true,hidden=false){
    const head=renderHeadHtml({site,mode,title,description,basePath:route,forceNoIndex:hidden,
      canonicalPath:hidden?undefined:route,jsonLd:hidden?undefined:renderBrandEntityJsonLd(site)})
    const content=`<h1>${esc(title)}</h1><p>${esc(description)}</p>`
    const links=`<nav aria-label="Designs">${choices}</nav>`
    const html=`<!doctype html>
<html lang="en" data-env="${mode}" data-preset="${esc(site.theme.preset)}" data-theme="${esc(site.theme.mode)}" data-direction="${esc(site.theme.direction??'editorial')}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${head}
${hidden?'<meta name="referrer" content="no-referrer">':''}
<link rel="stylesheet" href="${esc(assets.cssHref)}">
${interactive&&assets.appScript?`<script type="module" src="${esc(assets.appScript)}"></script>`:''}</head>
<body><header><a class="word" href="/"><span aria-hidden="true">✳</span> ${esc(site.brand.name)}</a><a href="/privacy/">Privacy</a></header>
<main id="root"><article>${content}<p>${esc(site.brand.tagline)}</p>${interactive?'<p>Enable JavaScript for the interactive preview. Use only material you have permission to share.</p>':`<p>${esc(site.privacy.analyticsNote)}</p>`}${links}</article></main>
<footer><a href="/">${esc(site.brand.name)}</a><a href="mailto:${esc(site.brand.contactEmail)}">Contact</a></footer></body></html>`
    pages.push({route,outputFile:route==='/404.html'?'404.html':route.slice(1)+'index.html',html})
    if(!hidden)visible.push({path:route,title,description})
  }
  add('/',site.brand.tagline,site.seo.defaultDescription)
  for(const page of studio.pages)add('/'+page.slug+'/',page.title,page.description)
  add('/privacy/','Privacy & data',site.privacy.summary,false)
  if(app)add('/open/','Your invitation','Use the private link you received to open the invitation or leave a note. Ask the sender for a new link if yours is no longer available.',true,true)
  add('/404.html','Page not found','Please check your address or choose a design to begin again.',false,true)
  return {pages,resources:{'robots.txt':renderRobotsTxt(site,mode),'sitemap.xml':renderSitemapXml(site,visible,mode),
    'llms.txt':renderLlmsTxt({site,pages:visible}),_headers:renderSecurityHeaders(mode)} as Record<string,string>}
}
