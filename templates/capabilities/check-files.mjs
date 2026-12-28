/**
 * [INPUT]: 站内文件模块、选中的格式和本机 Chromium。
 * [OUTPUT]: 真实浏览器中的表格往返、PDF 文件头与未启用格式检查。
 * [POS]: 仅使用内存数据，拦截全部外部请求。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
export async function checkFiles(graph) {
  const { chromium } = await import(graph.preset === 'saas' ? '@playwright/test' : 'playwright')
  const browser = await chromium.launch({ channel: process.env.XY_BROWSER ?? 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('**/*', (r) => r.abort())
    const output = await page.evaluate(
      async ({ code, files }) => {
        const api = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
        const rows = [
          ['Name', 'City'],
          ['A, B', '上海'],
          ['Line\nbreak', '<&>'],
        ]
        for (const fmt of files.export) {
          const out = await api.exportRows(fmt, rows)
          if (!out.size) throw Error('Empty ' + fmt)
          if (fmt === 'pdf' && (await out.slice(0, 5).text()) !== '%PDF-') throw Error('Missing PDF')
          if (files.import.includes(fmt)) {
            const roundtrip = await api.importRows(new File([out], 'data.' + fmt))
            if (JSON.stringify(rows) !== JSON.stringify(roundtrip)) throw Error('Round trip failed ' + fmt)
          }
        }
        for (const fmt of files.import) {
          if (fmt === 'csv' && (await api.importRows(new File(['a,b'], 'data.csv')))[0][1] !== 'b')
            throw Error('Invalid CSV')
          if (fmt === 'xlsx' && !files.export.includes('xlsx')) {
            let rejected = false
            try {
              await api.importRows(new File(['bad'], 'bad.xlsx'))
            } catch {
              rejected = true
            }
            if (!rejected) throw Error('Invalid workbook accepted')
          }
        }
        try {
          await api.exportRows('exe', rows)
          return false
        } catch {
          return true
        }
      },
      { code: readFileSync('public/xy-files.mjs', 'utf8'), files: graph.enabled.files },
    )
    assert.equal(output, true)
  } finally {
    await browser.close()
  }
}
