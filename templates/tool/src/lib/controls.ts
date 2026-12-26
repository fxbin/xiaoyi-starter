/**
 * [INPUT]: 当前页面语言和动态提示。
 * [OUTPUT]: 当前站型的控件词典。
 * [POS]: 浏览器交互只引用短提示，不导入教程。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { dictionaryLocale } from './i18n.ts'
const labels = {
  "en": {
    "prev": "Previous",
    "next": "Next",
    "changes": "Changes",
    "undo": "Undo",
    "paste": "Paste your list here…",
    "perLine": "One item per line",
    "characters": "characters",
    "allRemoved": "All rows were removed. Review your options.",
    "clean": "Your clean list will appear here",
    "removed": "rows removed",
    "order": "Order preserved"
  },
  "zh-CN": {
    "prev": "上一页",
    "next": "下一页",
    "changes": "差异分页",
    "undo": "撤销",
    "paste": "在这里粘贴清单…",
    "perLine": "每行一项",
    "characters": "字符",
    "allRemoved": "没有保留行，请检查设置。",
    "clean": "整理后的内容将显示在这里",
    "removed": "行已移除",
    "order": "保留原顺序"
  },
  "ja": {
    "prev": "前へ",
    "next": "次へ",
    "changes": "変更点のページ",
    "undo": "元に戻す",
    "paste": "ここに貼り付けてください…",
    "perLine": "1行に1項目",
    "characters": "文字",
    "allRemoved": "設定を確認してください。",
    "clean": "ここに結果が表示されます",
    "removed": "行を削除",
    "order": "順序を維持"
  },
  "ko": {
    "prev": "이전",
    "next": "다음",
    "changes": "변경 페이지",
    "undo": "실행 취소",
    "paste": "목록을 붙여넣으세요…",
    "perLine": "한 줄에 한 항목",
    "characters": "자",
    "allRemoved": "모든 줄이 삭제되었습니다. 설정을 확인하세요.",
    "clean": "결과가 여기에 표시됩니다",
    "removed": "줄 삭제",
    "order": "순서 유지"
  },
  "de": {
    "prev": "Zurück",
    "next": "Weiter",
    "changes": "Änderungen",
    "undo": "Rückgängig",
    "paste": "Liste hier einfügen…",
    "perLine": "Ein Eintrag pro Zeile",
    "characters": "Zeichen",
    "allRemoved": "Alle Zeilen entfernt. Optionen prüfen.",
    "clean": "Hier erscheint die bereinigte Liste",
    "removed": "Zeilen entfernt",
    "order": "Reihenfolge erhalten"
  },
  "es": {
    "prev": "Anterior",
    "next": "Siguiente",
    "changes": "Cambios",
    "undo": "Deshacer",
    "paste": "Pega tu lista aquí…",
    "perLine": "Un elemento por línea",
    "characters": "caracteres",
    "allRemoved": "Se eliminaron todas las líneas. Revisa las opciones.",
    "clean": "Aquí aparecerá la lista limpia",
    "removed": "líneas eliminadas",
    "order": "Orden conservado"
  },
  "fr": {
    "prev": "Précédent",
    "next": "Suivant",
    "changes": "Modifications",
    "undo": "Annuler",
    "paste": "Collez votre liste ici…",
    "perLine": "Un élément par ligne",
    "characters": "caractères",
    "allRemoved": "Toutes les lignes ont été supprimées. Vérifiez les options.",
    "clean": "Le résultat apparaîtra ici",
    "removed": "lignes supprimées",
    "order": "Ordre conservé"
  },
  "pt-BR": {
    "prev": "Anterior",
    "next": "Próximo",
    "changes": "Alterações",
    "undo": "Desfazer",
    "paste": "Cole sua lista aqui…",
    "perLine": "Um item por linha",
    "characters": "caracteres",
    "allRemoved": "Todas as linhas foram removidas. Confira as opções.",
    "clean": "Sua lista limpa aparecerá aqui",
    "removed": "linhas removidas",
    "order": "Ordem mantida"
  }
}
export const controls=(locale:string)=>labels[dictionaryLocale(locale)]
