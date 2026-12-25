---
slug: search-and-navigation
title: Search and Navigation
section: Core Systems
sectionOrder: 2
order: 2
updated: 2026-12-25
summary: Deliver keyboard-friendly offline search, sticky tables of contents, previous/next links, and zero-JS mobile navigation.
tags: [search, accessibility, navigation]
---

## Offline Instant Search

At build time, the wiki emits `search-index.json` containing each article's slug, title, section, summary, tags, extracted headings, and a plain-text excerpt. No external search SaaS, API key, or server round-trip is required.

Press `/` on desktop to focus the search input, type keywords to filter articles in real time, and press `Escape` to clear or close the results drawer. If JavaScript is disabled, readers can still browse every section and article via static links and the native `<details>` mobile navigation menu.

## Table of Contents and Reading Flow

- Headings (`##` and `###`) receive deterministic anchor IDs and populate the sticky **On this page** sidebar on wide screens.
- Every article ends with **Previous** and **Next** links derived from global `(sectionOrder, order)` sorting.
- Automatic **Linked from** backlinks surface incoming references generated from [[markdown-and-wikilinks]].

> [!NOTE]
> When multiple locales are configured, each locale emits its own scoped `search-index.json` so readers only see results matching their active language.

Next, review [[seo-and-geo-checklist]] to make sure search engines and AI readers parse every article accurately.
