/**
 * Zero-dependency safe Markdown compiler for the XiaoYi Starter Wiki template.
 * - Escapes raw HTML prior to rendering (prevents accidental XSS).
 * - Extracts semantic heading TOC (h2/h3) with deterministic unique slug IDs.
 * - Supports fenced code blocks, GFM pipe tables, callout blockquotes (> [!NOTE|TIP|WARNING]),
 *   lists, horizontal rules, inline emphasis/code/safe links, and [[slug]] / [[slug|Label]] wikilinks.
 */
import { escapeHtml } from './seo.ts'

export interface FrontmatterData {
  slug?: string
  title?: string
  section?: string
  sectionOrder?: number
  order?: number
  updated?: string
  summary?: string
  tags?: string[]
  [key: string]: string | number | string[] | undefined
}

export interface TocEntry {
  level: 2 | 3
  id: string
  text: string
}

export interface MarkdownRenderResult {
  html: string
  toc: TocEntry[]
  outgoingLinks: string[]
  plainText: string
}

export interface WikilinkTarget {
  href: string
  title: string
}

export function slugifyHeading(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'section'
}

export function parseFrontmatter(rawSource: string): {
  data: FrontmatterData
  body: string
} {
  const normalized = rawSource.replaceAll('\r\n', '\n')
  if (!normalized.startsWith('---\n')) {
    return { data: {}, body: normalized }
  }
  const endIdx = normalized.indexOf('\n---\n', 4)
  if (endIdx === -1) {
    return { data: {}, body: normalized }
  }
  const header = normalized.slice(4, endIdx)
  const body = normalized.slice(endIdx + 5)
  const data: FrontmatterData = {}

  for (const rawLine of header.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue
    const key = line.slice(0, colonIdx).trim()
    let val = line.slice(colonIdx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }

    if (key === 'tags') {
      const inner = val.startsWith('[') && val.endsWith(']') ? val.slice(1, -1) : val
      data.tags = inner
        .split(',')
        .map((t) => t.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    } else if (key === 'order' || key === 'sectionOrder') {
      const parsed = Number.parseInt(val, 10)
      if (Number.isFinite(parsed)) data[key] = parsed
    } else {
      data[key] = val
    }
  }

  return { data, body }
}

function isSafeHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return true
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

export function renderInlineMarkdown(
  rawText: string,
  options: {
    resolveWikilink?: (slug: string) => WikilinkTarget | null
    outgoingLinks: string[]
    missingLinks: string[]
  },
): string {
  // Preserve inline code spans before escaping & transforming the rest.
  const placeholders: string[] = []
  const stash = (html: string): string => {
    const token = `\u0000P${placeholders.length}\u0000`
    placeholders.push(html)
    return token
  }

  let working = rawText.replace(/`([^`]+)`/g, (_match, code: string) =>
    stash(`<code>${escapeHtml(code)}</code>`),
  )

  // Process [[slug]] or [[slug|label]] wikilinks before generic escaping.
  working = working.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, rawSlug: string, rawLabel?: string) => {
    const slug = rawSlug.trim().toLowerCase()
    const customLabel = rawLabel?.trim()
    options.outgoingLinks.push(slug)
    const resolved = options.resolveWikilink?.(slug) ?? null
    if (!resolved) {
      options.missingLinks.push(slug)
      return stash(
        `<span class="wikilink-missing" data-missing-slug="${escapeHtml(slug)}">${escapeHtml(customLabel || slug)}</span>`,
      )
    }
    const label = customLabel || resolved.title
    return stash(
      `<a class="wikilink" href="${escapeHtml(resolved.href)}">${escapeHtml(label)}</a>`,
    )
  })

  // Process Markdown links [label](url) with safe scheme enforcement.
  working = working.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, url: string) => {
    if (!isSafeHref(url)) {
      return stash(escapeHtml(label))
    }
    const isExternal = /^https?:\/\//i.test(url.trim())
    const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''
    return stash(`<a href="${escapeHtml(url.trim())}"${extra}>${escapeHtml(label)}</a>`)
  })

  let html = escapeHtml(working)
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>')

  // Restore stashed HTML fragments.
  for (let i = 0; i < placeholders.length; i++) {
    html = html.replaceAll(`\u0000P${i}\u0000`, placeholders[i])
  }
  return html
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line)
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

export function renderMarkdown(
  source: string,
  options: {
    resolveWikilink?: (slug: string) => WikilinkTarget | null
    strictWikilinks?: boolean
  } = {},
): MarkdownRenderResult {
  const lines = source.replaceAll('\r\n', '\n').split('\n')
  const blocks: string[] = []
  const toc: TocEntry[] = []
  const outgoingLinks: string[] = []
  const missingLinks: string[] = []
  const usedIds = new Map<string, number>()

  const uniqueHeadingId = (text: string): string => {
    const base = slugifyHeading(text)
    const count = usedIds.get(base) ?? 0
    usedIds.set(base, count + 1)
    return count === 0 ? base : `${base}-${count + 1}`
  }

  const inline = (text: string) =>
    renderInlineMarkdown(text, {
      resolveWikilink: options.resolveWikilink,
      outgoingLinks,
      missingLinks,
    })

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase()
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      const langAttr = lang ? ` class="language-${escapeHtml(lang)}"` : ''
      blocks.push(`<pre class="wiki-code"><code${langAttr}>${escapeHtml(codeLines.join('\n'))}</code></pre>`)
      continue
    }

    // Heading (# .. ####) -> shift h1 down to h2 so page keeps exactly 1 semantic <h1>
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      const rawLevel = headingMatch[1].length
      const level = rawLevel <= 2 ? 2 : rawLevel === 3 ? 3 : 4
      const rawText = headingMatch[2].trim()
      const id = uniqueHeadingId(rawText)
      if (level === 2 || level === 3) {
        toc.push({ level, id, text: rawText.replace(/[`*_]/g, '') })
      }
      blocks.push(
        `<h${level} id="${escapeHtml(id)}"><a class="heading-anchor" href="#${escapeHtml(id)}">${inline(rawText)}</a></h${level}>`,
      )
      i += 1
      continue
    }

    // Horizontal rule
    if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
      blocks.push('<hr />')
      i += 1
      continue
    }

    // Blockquote / Callout (> [!NOTE|TIP|WARNING])
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i += 1
      }
      const first = quoteLines[0] ?? ''
      const calloutMatch = first.match(/^\[!(NOTE|TIP|WARNING|IMPORTANT)\]\s*(.*)$/i)
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase()
        const label = calloutMatch[1].toUpperCase()
        const bodyLines = calloutMatch[2] ? [calloutMatch[2], ...quoteLines.slice(1)] : quoteLines.slice(1)
        const content = bodyLines.filter(Boolean).map((l) => `<p>${inline(l)}</p>`).join('')
        blocks.push(
          `<aside class="wiki-callout wiki-callout-${kind}" role="note"><div class="wiki-callout-title">${escapeHtml(label)}</div>${content}</aside>`,
        )
      } else {
        blocks.push(`<blockquote><p>${inline(quoteLines.join(' '))}</p></blockquote>`)
      }
      continue
    }

    // GFM pipe table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]))
        i += 1
      }
      const thead = `<thead><tr>${headers.map((h) => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead>`
      const tbody = `<tbody>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`
      blocks.push(`<div class="table-scroll"><table class="wiki-table">${thead}${tbody}</table></div>`)
      continue
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${inline(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`)
        i += 1
      }
      blocks.push(`<ul>${items.join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${inline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`)
        i += 1
      }
      blocks.push(`<ol>${items.join('')}</ol>`)
      continue
    }

    // Paragraph (coalesce consecutive non-special lines)
    const paraLines: string[] = []
    while (i < lines.length) {
      const cur = lines[i].trim()
      if (
        !cur ||
        cur.startsWith('```') ||
        /^#{1,4}\s+/.test(cur) ||
        cur.startsWith('>') ||
        /^[-*+]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^(?:---|\*\*\*|___)$/.test(cur) ||
        (lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break
      }
      paraLines.push(cur)
      i += 1
    }
    blocks.push(`<p>${inline(paraLines.join(' '))}</p>`)
  }

  if (options.strictWikilinks && missingLinks.length > 0) {
    throw new Error(`Broken wikilink target(s): ${[...new Set(missingLinks)].join(', ')}`)
  }

  const html = blocks.join('\n')
  const plainText = html
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replace(/\s+/g, ' ')
    .trim()

  return {
    html,
    toc,
    outgoingLinks: [...new Set(outgoingLinks)],
    plainText,
  }
}
