/**
 * [INPUT]: 纯文本表格和浏览器本机字体。
 * [OUTPUT]: 分页 A4 横向 PDF，按行换行，超宽表格横向分组。
 * [POS]: 使用本地画布保留多语字形。输出不含可搜索文字层。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { PDFDocument } from 'pdf-lib'
export async function write(rows) {
  const pdf = await PDFDocument.create()
  const canvas = document.createElement('canvas')
  canvas.width = 1684
  canvas.height = 1190
  const ctx = canvas.getContext('2d')
  ctx.font = '22px system-ui, sans-serif'
  const cols = Math.max(1, Math.max(...rows.map((row) => row.length)))
  let y
  function reset() {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 1684, 1190)
    y = 56
  }
  async function flush() {
    if (pdf.getPageCount() >= 64) throw Error('PDF exceeds 64 pages')
    const img = await pdf.embedJpg(canvas.toDataURL('image/jpeg', 0.94))
    pdf.addPage([842, 595]).drawImage(img, { width: 842, height: 595 })
    reset()
  }
  reset()
  for (let start = 0; start < cols; start += 8) {
    const count = Math.min(8, cols - start)
    const width = 1564 / count
    for (const [i, row] of rows.entries()) {
      const cells = Array.from({ length: count }, (_, j) => {
        const lines = []
        for (const paragraph of (row[start + j] ?? '').split(/\r\n?|\n/)) {
          let line = ''
          for (const ch of paragraph) {
            if (ctx.measureText(line + ch).width > width - 24) {
              lines.push(line)
              line = ''
            }
            line += ch
          }
          lines.push(line)
        }
        return lines
      })
      const n = Math.max(...cells.map((lines) => lines.length))
      for (let l = 0; l < n; l++) {
        if (y + 38 > 1134) await flush()
        ctx.fillStyle = i === 0 ? '#163b34' : i % 2 ? '#f1f5f4' : '#fff'
        ctx.fillRect(60, y, 1564, 38)
        ctx.fillStyle = i === 0 ? '#fff' : '#18302b'
        cells.forEach((lines, j) => {
          ctx.fillText(lines[l] ?? '', 72 + j * width, y + 27)
        })
        y += 38
      }
    }
    await flush()
  }
  return new Blob([await pdf.save()], { type: 'application/pdf' })
}
