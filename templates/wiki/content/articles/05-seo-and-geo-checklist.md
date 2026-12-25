---
slug: seo-and-geo-checklist
title: SEO and GEO Checklist
section: Operations
sectionOrder: 3
order: 1
updated: 2026-12-25
summary: Verify unique metadata, static HTML readability, structured data, RSS feeds, and clean crawl rules before publishing.
tags: [seo, geo, quality]
---

## Pre-Launch Automated Gates

Every generated wiki includes `pnpm deploy:check` (preview) and `pnpm deploy:check:live` (production). Those gates inspect the compiled output directory without making network calls:

- Exactly one `<h1>`, non-empty unique `<title>`, and unique `<meta name="description">` per locale.
- Zero orphan pages reachable via breadth-first crawl starting at `/`.
- Valid `og-card.png` (1200x630), `apple-touch-icon.png` (180x180), and `manifest.webmanifest`.
- Clean `rss.xml`, `sitemap.xml`, `llms.txt`, `robots.txt`, and `search-index.json`.
- Minimum 120 characters of readable static HTML text per page with JavaScript disabled.

## Multi-Locale Hygiene

If your wiki enables secondary languages with `--locales en,zh-CN,ja`, the checker also enforces symmetric bidirectional `hreflang` links, matching `x-default` tags, `og:locale:alternate`, and `xhtml:link` sitemap entries.

> [!WARNING]
> Preview builds (`pnpm build`) force `noindex, nofollow` across HTML, `_headers`, and `robots.txt`. Never deploy `dist/` to a public production domain; always use `pnpm build:live` and `pnpm deploy:check:live`.

Proceed to [[deployment-and-rollback]] or jump back to [[overview]].
