---
slug: overview
title: Knowledge Base Overview
section: Start Here
sectionOrder: 1
order: 1
updated: 2026-12-25
summary: How this static Markdown wiki organizes reference guides, cross-links, instant search, and zero-tracker publishing.
tags: [overview, architecture, wiki]
---

## Purpose

This wiki stores concise operational knowledge in plain Markdown files inside `content/articles/`. Every page builds to static HTML with readable prose, a sticky table of contents, bidirectional wikilinks, and offline search powered by a single JSON index.

> [!NOTE]
> No database, login, or runtime server is required to read or preview this knowledge base. You can version every edit in Git and publish directly to Cloudflare Workers Static Assets.

## Core Principles

- **Plain-text longevity**: Articles stay portable Markdown with explicit YAML frontmatter.
- **Explicit connections**: Use double-bracket links such as [[information-architecture]] and [[markdown-and-wikilinks]] to build automatic backlinks across pages.
- **Honest metadata**: Mark draft dates and open verification items clearly rather than inventing usage metrics.
- **Fast static delivery**: Only the lightweight search and active-TOC enhancer loads JavaScript; every article stays readable with scripts disabled.

## Suggested Reading Path

| Step | Article | Goal |
| --- | --- | --- |
| 1 | [[information-architecture]] | Group pages into stable sections and keep click depth shallow |
| 2 | [[markdown-and-wikilinks]] | Write headings, tables, callouts, and bidirectional cross-links |
| 3 | [[search-and-navigation]] | Tune section indexes, breadcrumbs, and offline search terms |
| 4 | [[seo-and-geo-checklist]] | Validate metadata, canonicals, RSS, and crawlability before launch |
| 5 | [[deployment-and-rollback]] | Ship safely with preview isolation and rollback instructions |
