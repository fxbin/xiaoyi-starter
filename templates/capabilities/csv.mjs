/**
 * [INPUT]: UTF-8 CSV 或文本表格。
 * [OUTPUT]: 结构化记录和带公式防护的 CSV。
 * [POS]: 只在声明 csv 时打包到浏览器模块。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import Papa from 'papaparse'
export function read(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const result = Papa.parse(text, { delimiter: ',', skipEmptyLines: true, preview: 5001 })
  if (result.errors.length) throw Error('Invalid CSV')
  return result.data
}
export function write(rows) {
  return new Blob(['\ufeff', Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ })], {
    type: 'text/csv;charset=utf-8',
  })
}
