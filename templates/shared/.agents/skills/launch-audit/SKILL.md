---
name: launch-audit
description: Six-dimension pre-launch audit (responsive -> theme -> seo-geo -> perf -> security -> indexnow-ops) adapted from A7s Builder v1.8.0 and GEO checklist for XiaoYi Starter Lite & Tool sites.
---

# Launch Audit — Six-Dimension Pre-Ship Loop

Run this 6-step audit before announcing or deploying a production release. Fix issues at each step before advancing.

## Step 1 — Responsive Layout & Interaction (`responsive`)

Run `pnpm build && pnpm launch:check && pnpm ux:check`. Inspect docs/internal/ux and test the product-specific task in addition to the template fixtures. Check docs/experience.md for consent, commerce, and deployment evidence.
- Verify desktop (`1440×900`) and mobile (`390×844`) viewports on primary routes (plus category/detail pages on Lite).
- Confirm zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
- Confirm mobile tap targets `>= 44px`, readable focus rings (`:focus-visible`), and clean no-JS fallback content.

## Step 2 — Dual-Mode Theme & Accessibility (`theme`)
- Verify `site.config.json` `theme` (`preset` / `designSlug` / `mode`) matches `DESIGN.md` (if present) and `src/styles/design-tokens.css`.
- Confirm semantic status colors (`--destructive`, `--success`, `--warning`) remain distinguishable from brand `--primary`.
- Confirm clean text contrast (`>= 4.5:1`), semantic landmarks (`<main>`, `<nav>`, `<header>`), non-empty `alt` on informative `<img>`, and logical heading levels (`h1` → `h2` → `h3`).

## Step 3 — SEO, GEO & AI Search Visibility (`seo-geo`)
- Preview build (`pnpm build && pnpm deploy:check`): confirm `noindex, nofollow`, `robots.txt: Disallow: /`, and `_headers` contains `X-Robots-Tag: noindex, nofollow`.
- Production build (`pnpm build:live && pnpm deploy:check:live`): verify zero errors across:
  - real `https://` domain (no `.example` / `localhost`), `noindex: false`, valid `canonical`, `sitemap.xml`, `rss.xml` (Lite), and `llms.txt`;
  - raster PNG `og-card.png` (`1200×630`, never `.svg`), `apple-touch-icon.png` (`180×180`), and `manifest.webmanifest`;
  - `WebSite` + `Organization` JSON-LD on `/` (and `brand.sameAs` only for real official `https://` profiles);
  - AI crawler policy matches `seo.aiCrawlers` (`allow` by default) and `/<key>.txt` is never blocked in `robots.txt`;
  - 0 orphan pages unreachable from `/` (recommended click depth `<= 3`), unique `<title>` / `<meta name="description">`, and readable no-JS text floor.
- **Manual Cloudflare AI Crawl Control check**: in the Cloudflare dashboard for the production domain, verify **AI Crawl Control / Bot Fight settings** are not silently blocking intended crawlers (`GPTBot`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`).
- **Content & honest EEAT check**: confirm key pages state the core answer upfront (TL;DR / direct summary), comparisons use native HTML `<table>` (never screenshots), and NO fabricated authors, awards, reviews, or usage stats exist.

## Step 4 — Build, Type Safety & Bundle Budget (`perf`)
Run every project gate and require 0 errors:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm budget:check
```

Confirm `dist/_headers` (and `dist-live/_headers`) apply global security headers and `Cache-Control: public, max-age=31536000, immutable` strictly to fingerprinted JS/CSS/WOFF2 assets within Cloudflare's 100-rule limit.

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

## Step 6 — IndexNow & Post-Deploy Smoke (`indexnow-ops`)
- **Skip entirely** for preview, private, login-gated, or `noindex` sites.
- For public production sites:
  1. Confirm a single unique `public/<32-hex>.txt` exists (auto-created at scaffold time or via `pnpm indexnow:init`; never reuse keys across sites).
  2. Pre-deploy offline dry-run: `pnpm seo:indexnow -- --dry-run --from-dist`.
  3. After production deploy: run `pnpm verify:live` to confirm HTTP 200 on `/`, `/robots.txt`, `/sitemap.xml`, and exact body match on `https://<host>/<key>.txt`.
  4. Run `pnpm seo:indexnow -- --dry-run` (or incremental `--urls=/changed-page`), then submit without `--dry-run`. Treat submission failure as non-blocking warning.
  5. Register the domain in **Google Search Console** and **Bing Webmaster Tools** (submit `/sitemap.xml`).
- Output a concise 6-row launch scorecard (`PASS` / `WARN` / `BLOCK`) with exact follow-up items for the site owner.
