---
version: alpha
name: DesignBookmark-Inspired-Monochrome-Directory
description: Original MIT design system inspired by curated interface galleries — high-clarity monochrome chrome, 1px hairline card grids, crisp 14px card geometry, pill filter strips, Inter + Geist Mono pairing, and restrained single-purpose semantic status badges (zero purple).

colors:
  primary: "#111113"
  on-primary: "#ffffff"
  ink: "#111113"
  body: "#52525b"
  mute: "#71717a"
  hairline: "#e4e4e7"
  hairline-strong: "#a1a1aa"
  canvas: "#f7f7f8"
  canvas-soft: "#ffffff"
  canvas-soft-2: "#f1f1f3"
  link: "#111113"
  success: "#15803d"
  warning: "#a16207"
  error: "#b91c1c"
  selection-bg: "#111113"
  selection-fg: "#ffffff"

typography:
  display-xl:
    fontFamily: Inter, Geist, system-ui, -apple-system, sans-serif
    fontSize: 40px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -1.4px
  display-lg:
    fontFamily: Inter, Geist, system-ui, -apple-system, sans-serif
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -1.0px
  body-md:
    fontFamily: Inter, Geist, system-ui, -apple-system, sans-serif
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
  mono-meta:
    fontFamily: Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px

rounded:
  card: 14px
  button: 8px
  input: 10px
  badge: 9999px
---

# DesignBookmark Monochrome Gallery — DESIGN.md

## 1. Visual Theme & Atmosphere
Quiet, high-trust curation gallery and local utility workbench. Chrome stays strictly monochrome so the actual resources, diffs, or text remain the visual focus.

## 2. Color Palette & Roles
- **Canvas (`#f7f7f8` light / `#0a0a0b` dark)**: Soft neutral backdrop giving white cards clear separation without heavy shadows.
- **Card Surface (`#ffffff` light / `#121215` dark)**: Crisp elevated content panes bounded by `1px` hairline borders.
- **Primary Ink (`#111113` light / `#f4f4f5` dark)**: High-contrast headings, active filter pills, and primary actions.
- **Muted Text (`#52525b` / `#71717a`)**: Descriptions, attribution rows, keyboard hints, and secondary labels.
- **Semantic Status Only**: Emerald green for verified/local-only privacy pills, amber for untested warnings, crimson for destructive/removed/error states. Zero purple accents or rainbow gradients.

## 3. Typography Rules
- **UI & Headings**: `Inter`, fallback `Geist`, tight negative tracking (`-0.03em` to `-0.035em`), medium/semibold weight (`600`).
- **Metadata & Counts**: `Geist Mono` with `tabular-nums` for line counts, repository names, commit hashes, shortcut hints, and status badges.

## 4. Component Stylings
- **Cards**: `14px` radius, `1px` hairline border, whisper-subtle shadow on hover lift.
- **Filter Strips**: Horizontal pill chips (`9999px` radius), solid ink active chip vs hairline outlined inactive chips.
- **Controls & Buttons**: `8px` radius, minimum `44px` touch target on mobile viewports, clear `2px` `:focus-visible` ring.

## 5. Layout Principles
- Directories use uniform 3-column desktop / 2-column tablet / 1-column mobile grids with aligned card footers.
- Micro-tools prioritize immediate split input/output editing above the fold with hairline section dividers.

## 6. Depth & Elevation
Separate zones primarily with subtle surface luminance steps and `1px` hairline dividers. Reserve ambient shadows strictly for hovered cards and floating headers.

## 7. Do's & Don'ts
- Do show explicit provenance, counts, and honest status badges.
- Don't add decorative marketing hero banners, fake scores, or competing accent gradients.
- Do replace 100% of branding with the target site's own original identity.

## 8. Responsive Behavior
Maintain `scrollWidth <= innerWidth` at `390px` and `1440px`. Horizontal pill bars scroll cleanly with visible active states.

## 9. Agent Prompt Guide
Apply `designbookmark` when building curated directories, skill catalogs, resource hubs, or precision local text/data utilities that favor calm editorial clarity over heavy SaaS chrome.
