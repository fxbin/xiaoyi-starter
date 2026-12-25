# Third-Party Notices & Attributions

**XiaoYi Starter** is derived from **A7s Builder v1.8.0** (`88de6702858e4d7497622851ee4fbb059d715b75`), licensed under the [MIT License](LICENSE).

This repository and generated sites include or reference the following third-party open-source assets and dependencies.

## Upstream Project (MIT License)

- **A7s Builder** (`https://github.com/A7s-AI/a7s-builder`, MIT License, `Copyright (c) 2026 A7s AI`).
  - Reused and adapted artifacts: `LICENSE`, OKLCH semantic token design (`tokens.css`), base typography/accessibility stylesheet (`globals.css`), SEO metadata/robots/sitemap/llms helper logic (`seo.ts`), Biome lint rules (`biome.json`), CLI generator safety guardrails (`create-impl.mjs` concepts), `starter.json` provenance metadata, and Cloudflare Workers Static Assets configuration pattern (`cloudflare.config.ts`).
  - See [UPSTREAM.md](UPSTREAM.md) for the exact file-by-file mapping and trim list.

## Self-Hosted Fonts (SIL OFL-1.1)

Bundled verbatim under `templates/shared/src/assets/fonts/` from A7s Builder v1.8.0 (`template/src/assets/fonts/`), which redistributes pinned Fontsource Latin-subset WOFF2 binaries with no modifications:

- **Inter** — Designed by Rasmus Andersson. License: [Inter-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Inter-OFL.txt) (SIL Open Font License 1.1).
- **Geist & Geist Mono** — Copyright 2024 The Geist Project Authors (`https://github.com/vercel/geist-font`). Licenses: [Geist-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Geist-OFL.txt), [Geist-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Geist-Mono-OFL.txt) (SIL Open Font License 1.1).
- **Newsreader** — Designed by Production Type. License: [Newsreader-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Newsreader-OFL.txt) (SIL Open Font License 1.1).

## Icons & Libraries (Generated Sites)

- **Lucide Icons** (`lucide-react`, Tool template) — [ISC License](https://github.com/lucide-icons/lucide/blob/main/LICENSE).
- **React & React DOM** (Tool template) — MIT License.
- **Vite & `@vitejs/plugin-react`** — MIT License.
- **Tailwind CSS & `@tailwindcss/vite`** — MIT License.
- **TypeScript** — Apache-2.0 License.
- **Biome** (`@biomejs/biome`) — MIT OR Apache-2.0 License.

## UI Visual Reference

Layout and visual restraint draw inspiration from public interface patterns catalogued at `https://designbookmark.com/inspirations` (high-clarity monochrome chrome, 1px hairline borders, horizontal pill filters, tabular monospace metadata, and single-screen workbench ergonomics). No third-party trademarks, logos, screenshots, or copyrighted copy from featured works are bundled or redistributed.
