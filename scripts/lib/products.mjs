/**
 * [INPUT]: Tool 或 App 站点配置、交付格式和站主验收条件。
 * [OUTPUT]: 规范化创作页、任务断言与事件白名单，保留旧文本工具。
 * [POS]: 生成前拒绝未实现的能力组合，避免改名后仍执行清洗业务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const id = /^[a-z][a-z0-9-]{0,47}$/
const eventName = /^[a-z][a-z0-9_]{1,39}$/
const validText = x=>typeof x==='string' && x.trim().length>0 && x.length<=200 && !/[\r\n]/.test(x)

export function products(raw,template,features,locales,errors) {
  const app=template==='app'
  if(raw.app!==undefined && !app)errors.push('app options require template app')
  if(app && raw.tool!==undefined)errors.push('Move tool options to app before changing templates')
  const profile=app?'invitation':raw.tool?.profile ?? 'list'
  if(!app && template!=='tool') return {}
  if(!app && profile!=='list' && raw.privacy?.dataStaysLocal===false) errors.push('Browser studios keep content local')
  if(!app && !['list','image','custom'].includes(profile)) errors.push('Unknown tool.profile')
  if(!app && profile==='list') {
    if(raw.tool?.task || raw.tool?.pages || raw.tool?.events) errors.push('Select tool.profile=image or custom to configure studio tasks')
    if(raw.tool?.downloadFilename && !/^[a-z0-9][a-z0-9._-]{0,60}\.txt$/i.test(raw.tool.downloadFilename))
      errors.push('Text tools require .txt. For images select tool.profile=image.')
    return {}
  }
  if(features.payments || features.ads) errors.push('Studio examples do not include paid delivery or ads')
  if(locales.length!==1 || locales[0]!=='en') errors.push('Studio examples currently provide English copy only')
  const options=app ? raw.app : raw.tool
  if(!options || typeof options!=='object' || Array.isArray(options)) throw Error('Missing studio configuration')
  if(app && (raw.privacy?.dataStaysLocal===true || (options.profile && options.profile!=='invitation'))) errors.push('App stores shared content. Check app.profile and privacy.')
  const pages=options.pages
  if(!Array.isArray(pages) || !pages.length || pages.length>12) throw Error('Provide 1–12 studio pages')
  const seen=new Set(['privacy','api','open','assets','404','admin'])
  const routes=pages.map(page=>{
    if(!page || typeof page.slug!=='string' || !id.test(page.slug) || seen.has(page.slug) ||
      ![page.title,page.description,page.sample,page.detail].every(validText)) throw Error('Invalid or duplicate studio page')
    seen.add(page.slug)
    if(page.sample.length>55 || page.detail.length>100) errors.push('Shorten sample title or detail')
    const format=page.format ?? 'portrait'
    if(!['portrait','square','landscape'].includes(format)) errors.push('Unsupported page format')
    return {slug:page.slug,title:page.title,description:page.description,sample:page.sample,detail:page.detail,format}
  })
  const filename=options.downloadFilename ?? 'design.png'
  if(typeof filename!=='string' || !/^[a-z0-9][a-z0-9._-]{0,60}\.(png|jpe?g|webp)$/i.test(filename)) errors.push('Expected .png, .jpg or .webp output')
  const task=options.task ?? {}
  const required=app ? ['created','opened','isolated','revoked'] : ['edited','exported','reset']
  const checks=task.checks ?? required
  if(!Array.isArray(checks) || !checks.length || checks.length>20 || checks.some(k=>typeof k!=='string'||!eventName.test(k)||['width','profile','constructor','prototype'].includes(k)) ||
    new Set(checks).size!==checks.length || (profile!=='custom' && required.some(k=>!checks.includes(k)))) errors.push('Invalid task.checks')
  const selector=task.selector ?? '[data-studio-input]'
  const contrast=task.contrast ?? ['h1','.studio-lead','.studio-privacy','.studio-primary']
  if(!validText(selector) || !Array.isArray(contrast) || contrast.length!==4 || !contrast.every(validText) ||
    new Set(contrast).size!==4) errors.push('Provide a primary selector and four contrast selectors')
  const events=options.events ?? {}
  if(typeof events!=='object' || Array.isArray(events))errors.push('Expected named event map')
  const allowed=app?['created','shared','opened','revoked','exported']:['edited','exported','reset']
  for(const [key,name] of Object.entries(events)){
    if(!allowed.includes(key) || typeof name!=='string' || !eventName.test(name) || !/^product_[a-z0-9_]{1,32}$/.test(name)) errors.push('Invalid event mapping')
  }
  if(new Set(Object.values(events)).size!==Object.keys(events).length) errors.push('Duplicate product event')
  for(const key of ['history','collaboration','scheduledUnlock']){
    if(options[key]!==undefined && (!app || typeof options[key]!=='boolean')) errors.push('Check app.'+key)
  }
  return {studio:{profile,pages:routes,downloadFilename:filename,task:{selector,contrast,checks},events,
    history:app && options.history===true,collaboration:app && options.collaboration===true,
    scheduledUnlock:app && options.scheduledUnlock===true}}
}
