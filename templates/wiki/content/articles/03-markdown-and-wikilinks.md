---
slug: markdown-and-wikilinks
title: Markdown and Wikilinks
section: Core Systems
sectionOrder: 2
order: 1
updated: 2026-12-25
summary: Author headings, code blocks, tables, callouts, and bidirectional double-bracket wikilinks safely without raw HTML.
tags: [markdown, wikilinks, backlinks]
---

## Safe Static Compilation

The built-in Markdown compiler escapes raw HTML before transforming syntax, preventing accidental script injection in static builds. It supports headings (`##` through `####`), fenced code blocks, GFM pipe tables, unordered and ordered lists, horizontal rules, inline emphasis, and safe links (`https://`, `http://`, `mailto:`, and relative paths).

> [!TIP]
> Skip `<h1>` inside article bodies because the page layout renders the article frontmatter `title` as the single semantic `<h1>` heading.

## Bidirectional Wikilinks

Connect related concepts using `[[slug]]` or custom labels like `[[search-and-navigation|Search and Navigation]]`. During compilation, the loader validates every wikilink target and automatically populates the **Linked from** backlinks section at the bottom of the referenced page.

| Syntax | Output | Validation |
| --- | --- | --- |
| `[[overview]]` | Link using target article title | Build fails if slug is missing |
| `[[overview|Start here]]` | Link using custom display label | Build fails if slug is missing |
| `[Docs](https://example.org)` | External link with safe scheme check | Blocks `javascript:` and `data:` |

## Callouts and Structured Blocks

Use `> [!NOTE]`, `> [!TIP]`, or `> [!WARNING]` for high-signal callouts. Review [[information-architecture]] before adding new sections, and check [[search-and-navigation]] to understand how headings populate both the table of contents and instant search.
