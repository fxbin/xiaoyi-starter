/**
 * Built-in UI dictionaries for the Wiki template (en, zh-CN, ja).
 * Key parity across all locales is enforced by tests/wiki.test.mjs.
 */
export interface WikiMessages {
  'nav.skip': string
  'nav.primary': string
  'nav.language': string
  'nav.home': string
  'nav.privacy': string
  'nav.rss': string
  'nav.sections': string
  'nav.browseMenu': string
  'search.label': string
  'search.clear': string
  'search.hint': string
  'search.noResults': string
  'search.resultCount': string
  'home.sectionsTitle': string
  'home.articlesTitle': string
  'home.articleCount': string
  'section.eyebrow': string
  'section.backHome': string
  'section.count': string
  'article.updated': string
  'article.toc': string
  'article.backlinks': string
  'article.noBacklinks': string
  'article.prev': string
  'article.next': string
  'article.fallbackNote': string
  'privacy.eyebrow': string
  'privacy.title': string
  'privacy.h1': string
  'privacy.s1Title': string
  'privacy.s2Title': string
  'privacy.s2Body': string
  'privacy.s3Title': string
  'privacy.contactPrefix': string
  'privacy.back': string
  'notFound.eyebrow': string
  'notFound.title': string
  'notFound.description': string
  'notFound.h1': string
  'notFound.body': string
  'notFound.backHome': string
}

const EN: WikiMessages = {
  'nav.skip': 'Skip to content',
  'nav.primary': 'Primary navigation',
  'nav.language': 'Language',
  'nav.home': 'Wiki',
  'nav.privacy': 'Privacy',
  'nav.rss': 'RSS',
  'nav.sections': 'Sections',
  'nav.browseMenu': 'Browse sections & articles',
  'search.label': 'Search wiki',
  'search.clear': 'Clear',
  'search.hint': 'Press / to search offline across titles, headings, and tags.',
  'search.noResults': 'No articles matched your query.',
  'search.resultCount': '{count} matching article(s)',
  'home.sectionsTitle': 'Browse by section',
  'home.articlesTitle': 'All reference articles',
  'home.articleCount': '{count} articles',
  'section.eyebrow': 'Wiki section',
  'section.backHome': 'Back to Wiki home',
  'section.count': '{count} article(s) in this section',
  'article.updated': 'Updated',
  'article.toc': 'On this page',
  'article.backlinks': 'Linked from',
  'article.noBacklinks': 'No other articles link to this page yet.',
  'article.prev': 'Previous',
  'article.next': 'Next',
  'article.fallbackNote': 'Displaying the default-language source article until a localized file is added.',
  'privacy.eyebrow': 'Privacy & data flow',
  'privacy.title': 'Privacy Policy',
  'privacy.h1': 'Privacy and data flow',
  'privacy.s1Title': 'Static delivery by default',
  'privacy.s2Title': 'Offline search',
  'privacy.s2Body': 'Instant search fetches a static JSON index directly from this site and filters inside your browser. Search queries are never logged or transmitted to any server.',
  'privacy.s3Title': 'Contact',
  'privacy.contactPrefix': 'For corrections, licensing questions, or privacy inquiries, email',
  'privacy.back': 'Return to Wiki home',
  'notFound.eyebrow': '404',
  'notFound.title': 'Page Not Found',
  'notFound.description': 'The requested wiki page could not be found.',
  'notFound.h1': 'This wiki page does not exist',
  'notFound.body': 'It may have been renamed or moved. Browse the sections index from the Wiki home page.',
  'notFound.backHome': 'Open Wiki home',
}

const ZH_CN: WikiMessages = {
  'nav.skip': '跳到正文',
  'nav.primary': '主导航',
  'nav.language': '语言',
  'nav.home': '知识库',
  'nav.privacy': '隐私说明',
  'nav.rss': 'RSS',
  'nav.sections': '目录分组',
  'nav.browseMenu': '展开分组与文章导航',
  'search.label': '搜索知识库',
  'search.clear': '清除',
  'search.hint': '按 / 键快速搜索标题、小节和标签，全程离线完成。',
  'search.noResults': '没有找到匹配的文章。',
  'search.resultCount': '找到 {count} 篇匹配文章',
  'home.sectionsTitle': '按主题浏览',
  'home.articlesTitle': '全部参考文章',
  'home.articleCount': '共 {count} 篇',
  'section.eyebrow': '知识库分组',
  'section.backHome': '返回知识库首页',
  'section.count': '本分组共 {count} 篇文章',
  'article.updated': '更新于',
  'article.toc': '本页目录',
  'article.backlinks': '反向链接',
  'article.noBacklinks': '暂无其他文章链接到本页。',
  'article.prev': '上一篇',
  'article.next': '下一篇',
  'article.fallbackNote': '当前显示默认语言原文；在对应语言目录添加同名 Markdown 后将自动覆盖。',
  'privacy.eyebrow': '隐私与数据流',
  'privacy.title': '隐私政策',
  'privacy.h1': '隐私与数据流说明',
  'privacy.s1Title': '默认纯静态交付',
  'privacy.s2Title': '离线搜索',
  'privacy.s2Body': '站内搜索直接加载静态 JSON 索引并在浏览器本地完成筛选，不会上传或记录你的搜索词。',
  'privacy.s3Title': '联系方式',
  'privacy.contactPrefix': '如需勘误、授权咨询或隐私反馈，请发送邮件至',
  'privacy.back': '返回知识库首页',
  'notFound.eyebrow': '404',
  'notFound.title': '页面不存在',
  'notFound.description': '未能找到对应的知识库页面。',
  'notFound.h1': '该知识库页面不存在',
  'notFound.body': '页面可能已更名或移动，请返回知识库首页浏览分组目录。',
  'notFound.backHome': '打开知识库首页',
}

const JA: WikiMessages = {
  'nav.skip': '本文へ移動',
  'nav.primary': 'メインナビゲーション',
  'nav.language': '言語',
  'nav.home': 'Wiki',
  'nav.privacy': 'プライバシー',
  'nav.rss': 'RSS',
  'nav.sections': 'セクション',
  'nav.browseMenu': 'セクションと記事一覧を開く',
  'search.label': 'Wiki を検索',
  'search.clear': 'クリア',
  'search.hint': '/ キーでタイトル・見出し・タグをオフライン検索できます。',
  'search.noResults': '一致する記事は見つかりませんでした。',
  'search.resultCount': '{count} 件の記事が一致',
  'home.sectionsTitle': 'セクションから探す',
  'home.articlesTitle': 'すべての記事',
  'home.articleCount': '全 {count} 件',
  'section.eyebrow': 'Wiki セクション',
  'section.backHome': 'Wiki トップへ戻る',
  'section.count': 'このセクションの記事: {count} 件',
  'article.updated': '更新日',
  'article.toc': 'このページの内容',
  'article.backlinks': '被リンク',
  'article.noBacklinks': 'この記事へリンクしている他の記事はまだありません。',
  'article.prev': '前へ',
  'article.next': '次へ',
  'article.fallbackNote': '翻訳ファイルが追加されるまで既定言語の原文を表示しています。',
  'privacy.eyebrow': 'プライバシー',
  'privacy.title': 'プライバシーポリシー',
  'privacy.h1': 'プライバシーとデータ処理',
  'privacy.s1Title': '静的配信が標準',
  'privacy.s2Title': 'オフライン検索',
  'privacy.s2Body': '検索機能は静的 JSON インデックスを読み込んでブラウザ内で絞り込むため、検索語は送信・保存されません。',
  'privacy.s3Title': 'お問い合わせ',
  'privacy.contactPrefix': '修正やプライバシーに関するご連絡は以下までお送りください:',
  'privacy.back': 'Wiki トップへ戻る',
  'notFound.eyebrow': '404',
  'notFound.title': 'ページが見つかりません',
  'notFound.description': '指定された Wiki ページは見つかりませんでした。',
  'notFound.h1': 'この Wiki ページは存在しません',
  'notFound.body': 'ページが移動または削除された可能性があります。Wiki トップからセクションをご覧ください。',
  'notFound.backHome': 'Wiki トップへ',
}

export const WIKI_MESSAGES: Record<string, WikiMessages> = {
  en: EN,
  'zh-CN': ZH_CN,
  ja: JA,
}

export function getWikiMessages(locale: string): WikiMessages {
  if (locale in WIKI_MESSAGES) return WIKI_MESSAGES[locale]
  const base = locale.split('-')[0]
  const matched = Object.keys(WIKI_MESSAGES).find((key) => key.split('-')[0] === base)
  return matched ? WIKI_MESSAGES[matched] : EN
}
