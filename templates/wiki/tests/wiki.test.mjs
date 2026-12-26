/**
 * [INPUT]: 生成站的文章和词典。
 * [OUTPUT]: 验证 Markdown 安全、双链与语言完整性。
 * [POS]: 普通样稿和游戏样稿共用同一结构契约。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import { parseFrontmatter, renderMarkdown } from '../src/lib/markdown.ts'
import { WIKI_MESSAGES } from '../src/lib/messages.ts'
import { loadWikiContent } from '../src/lib/wiki-loader.ts'

test('parseFrontmatter parses strings, numbers, and tag lists cleanly', () => {
  const { data, body } = parseFrontmatter(`---
slug: test-note
title: "Test Note"
section: Start Here
sectionOrder: 2
order: 3
updated: 2026-12-25
tags: [alpha, beta]
---

## Body heading
`)
  assert.equal(data.slug, 'test-note')
  assert.equal(data.title, 'Test Note')
  assert.equal(data.sectionOrder, 2)
  assert.equal(data.order, 3)
  assert.deepEqual(data.tags, ['alpha', 'beta'])
  assert.match(body, /## Body heading/)
})

test('renderMarkdown escapes raw HTML, blocks javascript: links, extracts TOC, and resolves wikilinks', () => {
  const rendered = renderMarkdown(
    `## Safe Section

<script>alert(1)</script>

Read [[overview|Home]] and [bad](javascript:alert(1)) or [ok](https://example.org).

> [!TIP]
> Stay static.
`,
    {
      resolveWikilink: (slug) =>
        slug === 'overview' ? { href: '/articles/overview/', title: 'Overview' } : null,
      strictWikilinks: true,
    },
  )
  assert.doesNotMatch(rendered.html, /<script>/)
  assert.match(rendered.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.match(rendered.html, /href="\/articles\/overview\/"/)
  assert.doesNotMatch(rendered.html, /javascript:/i)
  assert.match(rendered.html, /wiki-callout-tip/)
  assert.deepEqual(rendered.outgoingLinks, ['overview'])
  assert.equal(rendered.toc.length, 1)
  assert.equal(rendered.toc[0].id, 'safe-section')
})

test('loadWikiContent compiles sample articles with bidirectional backlinks, prev/next, and search index', () => {
  const wiki = loadWikiContent(resolve('content'), 'en', ['en'])
  const en = wiki.en
  assert.ok(en.articles.length >= 6)
  assert.ok(en.sections.length >= 3)
  assert.equal(en.searchIndex.length, en.articles.length)

  const overview = en.articles.find((a) => a.slug === 'overview')
  assert.ok(overview)
  assert.ok(overview.backlinks.length >= 2, 'overview should have incoming backlinks')
  assert.equal(overview.prev, null)
  assert.ok(overview.next)

  const last = en.articles.at(-1)
  assert.equal(last.next, null)
  assert.ok(last.prev)
})

test('WIKI_MESSAGES keeps identical key parity across en, zh-CN, and ja', () => {
  const enKeys = Object.keys(WIKI_MESSAGES.en).sort()
  for (const locale of ['zh-CN', 'ja']) {
    assert.deepEqual(
      Object.keys(WIKI_MESSAGES[locale]).sort(),
      enKeys,
      `Locale "${locale}" keys must match en`,
    )
  }
})
