---
slug: information-architecture
title: Information Architecture
section: Start Here
sectionOrder: 1
order: 2
updated: 2026-12-25
summary: Structure wiki sections, article ordering, and shallow navigation trees so readers reach answers in two clicks.
tags: [structure, navigation, taxonomy]
---

## Keep Sections Shallow

Readers scanning a wiki want predictable buckets, not deeply nested folders. Aim for three to six top-level sections ordered by reader intent using `sectionOrder`, and keep individual articles ordered inside each section with `order`.

Every article belongs to exactly one primary section while connecting horizontally to related pages via [[markdown-and-wikilinks]]. That keeps the left sidebar clean and guarantees every page is reachable within two clicks from the homepage.

## Naming Slugs and Titles

- Use lowercase hyphenated slugs (for example `deployment-and-rollback`) that remain stable over time so external links never rot.
- Write specific titles that name the task or concept directly rather than generic labels like "Guide" or "Notes".
- Keep summaries between 60 and 155 characters so search results, section cards, and `<meta name="description">` remain crisp and unique.

## Example Frontmatter

```yaml
---
slug: information-architecture
title: Information Architecture
section: Start Here
sectionOrder: 1
order: 2
updated: 2026-12-25
summary: Structure wiki sections and shallow navigation trees.
tags: [structure, navigation]
---
```

Continue to [[search-and-navigation]] to see how sections feed the sidebar and search index, or return to [[overview]].
