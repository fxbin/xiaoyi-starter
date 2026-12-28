/**
 * [INPUT]: 浏览器本地文件或二维数据，生成器注入实际启用的编解码器。
 * [OUTPUT]: importRows 校验并读取首表，exportRows 返回可下载 Blob。
 * [POS]: 仅在调用页面加载。不请求服务器或远端字体。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readers, writers } from 'selected-codecs'
const maxFile = 4 * 1024 * 1024
function table(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000) throw Error('Expected 1–5000 rows')
  let total = 0,
    count = 0
  return rows.map((row) => {
    if (Array.isArray(row)) count += row.length
    if (!Array.isArray(row) || row.length > 128 || count > 50000) throw Error('Table too wide')
    return Array.from(row, (value) => {
      if (value != null && !['number', 'string', 'boolean'].includes(typeof value))
        throw Error('Expected cell values')
      const text = String(value ?? '')
      total += text.length
      if (
        text.length > 32767 ||
        total > 1000000 ||
        Array.from(text).some((ch) => ch.charCodeAt(0) < 32 && !'\n\r\t'.includes(ch))
      )
        throw Error('Invalid cell')
      return text
    })
  })
}
export async function importRows(file) {
  const format = file.name?.split('.').pop().toLowerCase()
  if (!Object.hasOwn(readers, format) || !file.size || file.size > maxFile)
    throw Error('Unsupported input or over 4 MiB')
  return table(await readers[format](new Uint8Array(await file.arrayBuffer())))
}
export async function exportRows(format, rows) {
  if (!Object.hasOwn(writers, format)) throw Error('Unsupported export')
  return writers[format](table(rows))
}
