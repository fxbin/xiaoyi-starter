/**
 * [INPUT]: 站点配置与当前语言的 Wiki 数据。
 * [OUTPUT]: 提供可替换的行业首页和文章卡片入口。
 * [POS]: 普通 Wiki 不加载游戏资源。游戏站生成时替换本文件。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { SiteConfig } from '../lib/site-config.ts'
import type { LocaleWikiData, WikiArticle } from '../lib/wiki-loader.ts'

export function wikiProfile(site:SiteConfig, _data:LocaleWikiData, _route:(path:string)=>string, _mode:string):
  {home:(search:string)=>string; article:(entry:WikiArticle)=>string} | undefined {
  if (site.wiki?.profile) throw new Error('Create a new site with the selected Wiki profile')
  return undefined
}
