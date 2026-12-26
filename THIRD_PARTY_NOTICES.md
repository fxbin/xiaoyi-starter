# Third-Party Notices & Attributions

**XiaoYi Starter** (`0.13.0`) is derived from **A7s Builder v1.8.0** (`88de6702858e4d7497622851ee4fbb059d715b75`), licensed under the [MIT License](LICENSE).

## Upstream Project (MIT License)

- **A7s Builder** (`https://github.com/A7s-AI/a7s-builder`, MIT License, `Copyright (c) 2026 A7s AI`).
  - See [UPSTREAM.md](UPSTREAM.md) for the complete file-by-file reuse and trim inventory.

## Design System Catalog & Curated `DESIGN.md` Specifications (MIT License)

- **VoltAgent `awesome-design-md`** (`https://github.com/VoltAgent/awesome-design-md`, MIT License, `Copyright (c) 2026 VoltAgent`) — 82 pure-MIT catalog metadata entries (`templates/shared/scripts/design-catalog.json`) and 10 offline-bundled `DESIGN.md` analyses (`airbnb`, `apple`, `claude`, `clickhouse`, `ibm`, `posthog`, `resend`, `supabase`, `vercel`, `wise`).
- **Original XiaoYi Preset** (`designbookmark`) — Original MIT-licensed monochrome hairline gallery `DESIGN.md` inspired by public interface curation patterns at `https://designbookmark.com/inspirations`. Contains zero third-party trademarks, logos, or screenshots.
- Always replace 100% of third-party brand names, logos, domains, and copy referenced in `DESIGN.md` analyses with your own original brand identity.

## Self-Hosted Fonts (SIL OFL-1.1)

All 10 Latin-subset WOFF2 binaries are redistributed verbatim under `templates/shared/src/assets/fonts/` from A7s Builder v1.8.0 alongside their original SIL Open Font License 1.1 texts in `templates/shared/src/assets/fonts/LICENSES/`:

- **Inter** — Rasmus Andersson ([Inter-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Inter-OFL.txt))
- **Geist & Geist Mono** — The Geist Project Authors ([Geist-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Geist-OFL.txt), [Geist-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Geist-Mono-OFL.txt))
- **Newsreader** — Production Type ([Newsreader-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Newsreader-OFL.txt))
- **Plus Jakarta Sans** — The Plus Jakarta Sans Project Authors ([Plus-Jakarta-Sans-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Plus-Jakarta-Sans-OFL.txt))
- **IBM Plex Sans & IBM Plex Mono** — IBM Corp. ([IBM-Plex-Sans-OFL.txt](templates/shared/src/assets/fonts/LICENSES/IBM-Plex-Sans-OFL.txt), [IBM-Plex-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/IBM-Plex-Mono-OFL.txt))
- **JetBrains Mono** — The JetBrains Mono Project Authors ([JetBrains-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/JetBrains-Mono-OFL.txt))

Build-time static TTF subsets under `templates/shared/scripts/og-fonts/` (`Inter-Regular.ttf`, `Inter-Bold.ttf`, `IBM-Plex-Mono-Regular.ttf`) are instantiated/decompressed verbatim from the OFL-1.1 Inter and IBM Plex Mono WOFF2 files above strictly for offline PNG rasterization via `@resvg/resvg-js` and are excluded from client Vite bundles.

## Libraries & Icons (Generated Sites)

- **`@resvg/resvg-js`** — MPL-2.0 License (build-time devDependency for rasterizing SVG to `og-card.png` and `apple-touch-icon.png`).
- **`@waffo/pancake-ts`** — MIT License (installed ONLY when opt-in `--with-payments waffo` / `features.payments: true` is enabled; zero runtime deps).

- **Base UI (`@base-ui/react`)** — MIT License (Tool template).
- **`class-variance-authority`** — Apache-2.0 License (Tool template).
- **`clsx` & `tailwind-merge`** — MIT License (Tool template).
- **Lucide Icons (`lucide-react`)** — ISC License (Tool template).
- **React & React DOM** — MIT License (Tool template).
- **Vite & `@vitejs/plugin-react` & Tailwind CSS** — MIT License.
- **TypeScript** — Apache-2.0 License.
- **Biome (`@biomejs/biome`)** — MIT OR Apache-2.0 License.
