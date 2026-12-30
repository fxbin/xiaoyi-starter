# Third-Party Notices & Attributions

**XiaoYi Starter** (`0.17.1`) is derived from **A7s Builder v1.8.0** (`88de6702858e4d7497622851ee4fbb059d715b75`), licensed under the [MIT License](LICENSE).

## Optional browser file processing

The generator bundles only the requested codecs. Generated projects include the license texts for the selected packages and their dependencies in `public/xy-files.LICENSE.txt`. CSV uses Papa Parse, XLSX uses fflate, and PDF uses pdf-lib. The build tool esbuild-wasm runs in the generator only.

## Upstream Project (MIT License)

- **A7s Builder** (`https://github.com/A7s-AI/a7s-builder`, MIT License, `Copyright (c) 2026 A7s AI`).
  - See [UPSTREAM.md](UPSTREAM.md) for the reuse inventory and [A7s notices](https://github.com/A7s-AI/a7s-builder/blob/88de6702858e4d7497622851ee4fbb059d715b75/THIRD_PARTY_NOTICES.md) for the pinned source. Static projects copy the MIT notice from [templates/shared/LICENSE](templates/shared/LICENSE). The SaaS path invokes the pinned upstream generator separately.

## Design System Catalog & Curated `DESIGN.md` Specifications (MIT License)

- **VoltAgent `awesome-design-md`** (`https://github.com/VoltAgent/awesome-design-md`, MIT License, `Copyright (c) 2026 VoltAgent`) — 82 pure-MIT catalog metadata entries (`templates/shared/scripts/design-catalog.json`) and 10 offline-bundled `DESIGN.md` analyses (`airbnb`, `apple`, `claude`, `clickhouse`, `ibm`, `posthog`, `resend`, `supabase`, `vercel`, `wise`).
- **Original XiaoYi Preset** (`designbookmark`) — Original MIT-licensed monochrome hairline gallery `DESIGN.md` inspired by public interface curation patterns at `https://designbookmark.com/inspirations`. Contains zero third-party trademarks, logos, or screenshots.
- The MIT notice in `LICENSE` also covers the VoltAgent contributions. Other catalog documents are fetched on demand. Third-party trademarks belong to their owners. These references imply no endorsement.
- Always replace 100% of third-party brand names, logos, domains, and copy referenced in `DESIGN.md` analyses with your own original brand identity.

## Self-Hosted Fonts (SIL OFL-1.1)

All 10 Latin-subset WOFF2 binaries are redistributed verbatim under `templates/shared/src/assets/fonts/` from A7s Builder v1.8.0 alongside their original SIL Open Font License 1.1 texts in `templates/shared/src/assets/fonts/LICENSES/`:

- **Inter** — Rasmus Andersson ([Inter-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Inter-OFL.txt))
- **Geist & Geist Mono** — The Geist Project Authors ([Geist-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Geist-OFL.txt), [Geist-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Geist-Mono-OFL.txt))
- **Newsreader** — Production Type ([Newsreader-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Newsreader-OFL.txt))
- **Plus Jakarta Sans** — The Plus Jakarta Sans Project Authors ([Plus-Jakarta-Sans-OFL.txt](templates/shared/src/assets/fonts/LICENSES/Plus-Jakarta-Sans-OFL.txt))
- **IBM Plex Sans & IBM Plex Mono** — IBM Corp. ([IBM-Plex-Sans-OFL.txt](templates/shared/src/assets/fonts/LICENSES/IBM-Plex-Sans-OFL.txt), [IBM-Plex-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/IBM-Plex-Mono-OFL.txt))
- **JetBrains Mono** — The JetBrains Mono Project Authors ([JetBrains-Mono-OFL.txt](templates/shared/src/assets/fonts/LICENSES/JetBrains-Mono-OFL.txt))

Build-time static TTF subsets under `templates/shared/scripts/og-fonts/` (`Inter-Regular.ttf`, `Inter-Bold.ttf`, `IBM-Plex-Mono-Regular.ttf`) are derived from the OFL-1.1 Inter and IBM Plex Mono WOFF2 files above under their respective OFL-1.1 terms for offline PNG rasterization via `@resvg/resvg-js` and are excluded from client Vite bundles.

## Official website

The [website](website/) is a customized Lite site generated with XiaoYi Starter v0.14.0. The MIT notices above apply to its shared scripts and design catalog. Its [license](website/LICENSE) and [font licenses](website/src/assets/fonts/LICENSES/) accompany the source. The build-time TTF subsets in `website/scripts/og-fonts/` share the Inter and IBM Plex licenses listed above.

## Example media

The example screenshots show local previews. The sample Wiki illustrations depict fictional settings. Replace sample identities, images and data before launch. Review the license of each asset you import. The generator does not grant rights to third-party content.

## Direct dependencies and development tools

Package managers install these dependencies separately. Consult the lockfile and each package’s distributed license for the selected template.

- **Playwright** — Apache-2.0 (local browser tests).
- **@types/node, @types/react and @types/react-dom** — MIT.
- **Gitleaks** — MIT (standalone CI scanner, downloaded at run time).

- **`@resvg/resvg-js`** — MPL-2.0 License (build-time devDependency for rasterizing SVG to `og-card.png` and `apple-touch-icon.png`).
- **`@waffo/pancake-ts`** — MIT License (optional Waffo integration).

- **Base UI (`@base-ui/react`)** — MIT License (Tool template).
- **`class-variance-authority`** — Apache-2.0 License (Tool template).
- **`clsx` & `tailwind-merge`** — MIT License (Tool template).
- **Lucide Icons (`lucide-react`)** — ISC License (Tool template).
- **React & React DOM** — MIT License (Tool template).
- **Vite, `@vitejs/plugin-react`, Tailwind CSS and `@tailwindcss/vite`** — MIT License.
- **TypeScript** — Apache-2.0 License.
- **Biome (`@biomejs/biome`)** — MIT OR Apache-2.0 License.
