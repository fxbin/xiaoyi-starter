/**
 * [INPUT]: 当前页面语言和动态提示。
 * [OUTPUT]: 当前站型的控件词典。
 * [POS]: 浏览器交互只引用短提示，不导入教程。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { dictionaryLocale } from './i18n.ts'
const labels = {
  "en": {
    "retry": "Search unavailable. Retry",
    "searching": "Searching…",
    "reading": "Reading settings",
    "progress": "Reading progress",
    "larger": "Larger text",
    "narrow": "Narrow column",
    "dark": "Dark mode",
    "helpful": "Was this useful?",
    "yes": "Yes",
    "no": "No",
    "preview": "Preview · not sent",
    "thanks": "Thank you!"
  },
  "zh-CN": {
    "retry": "索引加载失败，重试",
    "searching": "搜索中…",
    "reading": "阅读设置",
    "progress": "阅读进度",
    "larger": "大字",
    "narrow": "窄栏",
    "dark": "深色",
    "helpful": "有帮助吗？",
    "yes": "有",
    "no": "没有",
    "preview": "预览 · 未发送",
    "thanks": "谢谢反馈！"
  },
  "ja": {
    "retry": "検索を再試行",
    "searching": "検索中…",
    "reading": "表示設定",
    "progress": "読書の進捗",
    "larger": "文字拡大",
    "narrow": "幅を狭く",
    "dark": "ダーク",
    "helpful": "役に立ちましたか？",
    "yes": "はい",
    "no": "いいえ",
    "preview": "プレビュー · 未送信",
    "thanks": "ありがとうございます。"
  },
  "ko": {
    "retry": "검색 실패. 다시 시도",
    "searching": "검색 중…",
    "reading": "읽기 설정",
    "progress": "읽기 진행률",
    "larger": "큰 글자",
    "narrow": "좁은 열",
    "dark": "다크 모드",
    "helpful": "도움이 되었나요?",
    "yes": "예",
    "no": "아니요",
    "preview": "미리보기 · 미전송",
    "thanks": "감사합니다!"
  },
  "de": {
    "retry": "Suche erneut versuchen",
    "searching": "Suche läuft…",
    "reading": "Leseoptionen",
    "progress": "Lesefortschritt",
    "larger": "Große Schrift",
    "narrow": "Schmale Spalte",
    "dark": "Dunkelmodus",
    "helpful": "War das hilfreich?",
    "yes": "Ja",
    "no": "Nein",
    "preview": "Vorschau · nicht gesendet",
    "thanks": "Danke!"
  },
  "es": {
    "retry": "Reintentar búsqueda",
    "searching": "Buscando…",
    "reading": "Opciones de lectura",
    "progress": "Progreso de lectura",
    "larger": "Texto grande",
    "narrow": "Columna estrecha",
    "dark": "Modo oscuro",
    "helpful": "¿Te ha servido?",
    "yes": "Sí",
    "no": "No",
    "preview": "Vista previa · sin enviar",
    "thanks": "¡Gracias!"
  },
  "fr": {
    "retry": "Relancer la recherche",
    "searching": "Recherche…",
    "reading": "Options de lecture",
    "progress": "Progression",
    "larger": "Agrandir",
    "narrow": "Colonne étroite",
    "dark": "Mode sombre",
    "helpful": "Est-ce utile ?",
    "yes": "Oui",
    "no": "Non",
    "preview": "Aperçu · non envoyé",
    "thanks": "Merci !"
  },
  "pt-BR": {
    "retry": "Tentar buscar novamente",
    "searching": "Buscando…",
    "reading": "Opções de leitura",
    "progress": "Progresso da leitura",
    "larger": "Texto maior",
    "narrow": "Coluna estreita",
    "dark": "Modo escuro",
    "helpful": "Foi útil?",
    "yes": "Sim",
    "no": "Não",
    "preview": "Prévia · não enviado",
    "thanks": "Agradecemos!"
  }
}
export const controls=(locale:string)=>labels[dictionaryLocale(locale)]
