---
name: launch-audit
description: Five-dimension pre-launch audit (responsive -> theme -> seo -> perf -> security) adapted from A7s Builder v1.8.0 for XiaoYi Starter static Lite & Tool sites.
---

# Launch Audit — Five-Dimension Pre-Ship Loop

Run this 5-step audit before announcing or deploying a production release. Fix issues at each step before advancing.

## Step 1 — Responsive Layout & Interaction (`responsive`)
- Verify desktop (`1440×900`) and mobile (`390×844`) viewports on primary routes (plus category/detail pages on Lite).
- Confirm zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
- Confirm mobile tap targets `>= 44px`, readable focus rings (`:focus-visible`), and clean no-JS fallback content.

## Step 2 — Dual-Mode Theme & Accessibility (`theme`)
- Verify `site.config.json` `theme` (`preset` / `designSlug` / `mode`) matches `DESIGN.md` (if present) and `src/styles/design-tokens.css`.
- Confirm semantic status colors (`--destructive`, `--success`, `--warning`) remain distinguishable from brand `--primary`.
- Confirm clean text contrast (`>= 4.5:1`), semantic landmarks (`<main>`, `<nav>`, `<header>`), and single `<h1>` per page.

## Step 3 — SEO, Preview/Live Isolation & IndexNow (`seo`)
- Preview build (`pnpm build && pnpm deploy:check`): confirm `noindex, nofollow`, `robots.txt: Disallow: /`, and `_headers` contains `X-Robots-Tag: noindex, nofollow`.
- Production build (`pnpm build:live && pnpm deploy:check:live`): confirm real `https://` domain (no `.example` / `localhost`), `noindex: false`, valid `canonical`, `sitemap.xml`, `robots.txt`, and `llms.txt`.
- If public indexing and IndexNow are enabled: confirm unique `public/<32-hex>.txt`, verify live HTTP 200 after deployment, then run `pnpm seo:indexnow -- --dry-run` before submitting.

## Step 4 — Build, Type Safety & Bundle Budget (`perf`)
Run every project gate and require 0 errors:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm budget:check
```

Confirm `dist/_headers` (and `dist-live/_headers`) apply `Cache-Control: public, max-age=31536000, immutable` strictly to fingerprinted JS/CSS/WOFF2 assets via `asset-headers.ts`.

## Step 5 — Security Scan & Readiness Check (`security`)
1. Run the verbatim A7s v1.8.0 deterministic security scanner:
   ```sh
   pnpm security:scan
   ```
2. Run deployment metadata verification:
   ```sh
   pnpm deploy:check
   # For production builds:
   pnpm deploy:check:live
   ```
3. Output a concise 5-row launch scorecard (`PASS` / `WARN` / `BLOCK`) with exact follow-up items for the site owner.
