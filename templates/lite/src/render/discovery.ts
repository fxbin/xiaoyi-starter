/**
 * [INPUT]: 站点语言、已审核条目与专题顺序。
 * [OUTPUT]: 专题标题、投稿与纠错文案和至多三条相关资源。
 * [POS]: 仅在构建期运行，不向访客加载推荐服务。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { dictionaryLocale } from '../lib/i18n.ts'
import type { DirectoryDataset, DirectoryItem } from './types.ts'

const labels = {
  en:['Collections','Related resources','Submit a resource','Suggest a correction'],
  'zh-CN':['专题精选','相关推荐','提交资源','反馈纠错'],
  ja:['特集','関連するリソース','リソースを投稿','修正を提案'],
  ko:['추천 모음','관련 자료','자료 제출','수정 제안'],
  de:['Sammlungen','Ähnliche Einträge','Eintrag vorschlagen','Korrektur melden'],
  es:['Colecciones','Recursos relacionados','Enviar un recurso','Sugerir una corrección'],
  fr:['Sélections','Ressources similaires','Proposer une ressource','Signaler une erreur'],
  'pt-BR':['Coleções','Recursos relacionados','Enviar recurso','Sugerir correção'],
}
export function discoveryLabels(locale:string) {
  const [collections,related,submit,report] = labels[dictionaryLocale(locale)]
  return {collections,related,submit,report}
}

export function recommendations(item:DirectoryItem, dataset:DirectoryDataset) {
  const grouped = new Set(dataset.collections?.filter(group=>group.itemIds.includes(item.id)).flatMap(group=>group.itemIds))
  const tags = new Set(item.tags?.map(tag=>tag.toLowerCase()))
  const score = (other:DirectoryItem) => Number(grouped.has(other.id))*100 +
    2*(other.tags?.filter(tag=>tags.has(tag.toLowerCase())).length ?? 0) +
    Number(other.categorySlug===item.categorySlug)
  return dataset.items.filter(other=>other.id!==item.id).map(other=>({other,weight:score(other)}))
    .filter(row=>row.weight>0).sort((a,b)=>b.weight-a.weight).slice(0,3).map(row=>row.other)
}
