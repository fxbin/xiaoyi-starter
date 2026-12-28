/**
 * [INPUT]: 标准 Open XML 工作簿或纯文本行。
 * [OUTPUT]: 读取首张工作表的原始值，导出单表且所有单元格写为文本。
 * [POS]: 浏览器内解压受限的 XML。不执行公式，不读取外部链接。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const doc = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'
const elements = (root, name) => Array.from(root.getElementsByTagNameNS('*', name))
function column(i) {
  let out = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out
  return out
}
export function read(bytes) {
  let size = 0,
    files = 0
  const parts = unzipSync(bytes, {
    filter(entry) {
      if (++files > 500) throw Error('Too many workbook parts')
      if (
        !/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(
          entry.name,
        )
      )
        return false
      size += entry.originalSize
      if (size > 12 * 1024 * 1024) throw Error('Workbook too large')
      return true
    },
  })
  function xml(path) {
    if (!parts[path]) throw Error('Missing worksheet')
    const text = strFromU8(parts[path])
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('Unsupported document type')
    const tree = new DOMParser().parseFromString(text, 'application/xml')
    if (elements(tree, 'parsererror').length) throw Error('Invalid worksheet XML')
    return tree
  }
  const id = elements(xml('xl/workbook.xml'), 'sheet')[0]?.getAttributeNS(doc, 'id')
  const target =
    elements(xml('xl/_rels/workbook.xml.rels'), 'Relationship')
      .find((r) => r.getAttribute('Id') === id)
      ?.getAttribute('Target') ?? ''
  const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target
  if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(path)) throw Error('Unsupported worksheet')
  const textOf = (node) =>
    elements(node, 't')
      .map((t) => t.textContent)
      .join('')
  const strings = parts['xl/sharedStrings.xml'] ? elements(xml('xl/sharedStrings.xml'), 'si').map(textOf) : []
  const rows = []
  let cells = 0
  for (const node of elements(xml(path), 'row')) {
    const index = Number(node.getAttribute('r') || rows.length + 1)
    if (!Number.isInteger(index) || index <= rows.length || index > 5000) throw Error('Invalid row number')
    while (rows.length < index - 1) rows.push([])
    const row = []
    for (const cell of elements(node, 'c')) {
      const ref = cell.getAttribute('r')
      if (ref && !/^[A-Z]{1,2}\d+$/.test(ref)) throw Error('Invalid reference')
      const at = ref
        ? [...ref.replace(/\d+$/, '')].reduce((n, x) => 26 * n + x.charCodeAt(0) - 64, 0) - 1
        : row.length
      if (at >= 128 || at < row.length || ++cells > 50000) throw Error('Invalid cell range')
      const type = cell.getAttribute('t')
      const value = elements(cell, 'v')[0]?.textContent ?? ''
      const entry = type === 's' ? strings[Number(value)] : type === 'inlineStr' ? textOf(cell) : value
      if (entry === undefined) throw Error('Missing shared string')
      row[at] = entry
    }
    rows.push(row)
  }
  return rows
}
function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\r', '&#13;')
}
export function write(rows) {
  const rel = (name, target) =>
    strToU8(
      `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${doc}/${name}" Target="${target}"/></Relationships>`,
    )
  const data = rows
    .map(
      (row, i) =>
        `<row r="${i + 1}">${row.map((text, j) => `<c r="${column(j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`).join('')}</row>`,
    )
    .join('')
  const bytes = zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    '_rels/.rels': rel('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="${ns}" xmlns:r="${doc}"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': rel('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet xmlns="${ns}"><sheetData>${data}</sheetData></worksheet>`,
    ),
  })
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
