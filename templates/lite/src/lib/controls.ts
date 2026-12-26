/**
 * [INPUT]: 当前页面语言和动态提示。
 * [OUTPUT]: 当前站型的控件词典。
 * [POS]: 浏览器交互只引用短提示，不导入教程。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { dictionaryLocale } from './i18n.ts'
const labels = {
  "en": {
    "explore": "Explore",
    "saved": "Saved",
    "recent": "Recent",
    "grid": "Grid",
    "list": "List",
    "save": "Save",
    "noSaved": "No saved items yet",
    "noRecent": "No recent visits",
    "saveHint": "Use the bookmark on a card to keep it here.",
    "recentHint": "Open a resource to add it to this list."
  },
  "zh-CN": {
    "explore": "发现",
    "saved": "收藏",
    "recent": "最近",
    "grid": "网格",
    "list": "列表",
    "save": "收藏",
    "noSaved": "还没有收藏",
    "noRecent": "还没有浏览记录",
    "saveHint": "点击卡片上的书签即可收藏。",
    "recentHint": "打开条目后会在此显示。"
  },
  "ja": {
    "explore": "探す",
    "saved": "保存",
    "recent": "履歴",
    "grid": "グリッド",
    "list": "リスト",
    "save": "保存",
    "noSaved": "保存した項目はありません",
    "noRecent": "閲覧履歴はありません",
    "saveHint": "カードのしおりから保存できます。",
    "recentHint": "項目を開くとここに表示されます。"
  },
  "ko": {
    "explore": "탐색",
    "saved": "저장됨",
    "recent": "최근",
    "grid": "격자",
    "list": "목록",
    "save": "저장",
    "noSaved": "저장한 항목이 없습니다",
    "noRecent": "최근 기록이 없습니다",
    "saveHint": "카드의 북마크를 누르세요.",
    "recentHint": "항목을 열면 여기에 표시됩니다."
  },
  "de": {
    "explore": "Entdecken",
    "saved": "Gemerkt",
    "recent": "Zuletzt",
    "grid": "Raster",
    "list": "Liste",
    "save": "Merken",
    "noSaved": "Noch nichts gemerkt",
    "noRecent": "Noch keine Besuche",
    "saveHint": "Einträge über das Lesezeichen speichern.",
    "recentHint": "Geöffnete Einträge erscheinen hier."
  },
  "es": {
    "explore": "Explorar",
    "saved": "Guardados",
    "recent": "Recientes",
    "grid": "Cuadrícula",
    "list": "Lista",
    "save": "Guardar",
    "noSaved": "Nada guardado",
    "noRecent": "Sin visitas recientes",
    "saveHint": "Usa el marcador de la tarjeta para guardar.",
    "recentHint": "Abre una entrada para verla aquí."
  },
  "fr": {
    "explore": "Explorer",
    "saved": "Favoris",
    "recent": "Récents",
    "grid": "Grille",
    "list": "Liste",
    "save": "Enregistrer",
    "noSaved": "Aucun favori",
    "noRecent": "Aucune visite récente",
    "saveHint": "Utilisez le signet de la fiche pour l’enregistrer.",
    "recentHint": "Les fiches consultées apparaîtront ici."
  },
  "pt-BR": {
    "explore": "Explorar",
    "saved": "Salvos",
    "recent": "Recentes",
    "grid": "Grade",
    "list": "Lista",
    "save": "Salvar",
    "noSaved": "Nada salvo",
    "noRecent": "Sem visitas recentes",
    "saveHint": "Use o marcador do cartão para salvar.",
    "recentHint": "Itens acessados aparecem aqui."
  }
}
export const controls=(locale:string)=>labels[dictionaryLocale(locale)]
