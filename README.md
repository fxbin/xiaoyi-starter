<div align="center">

# XiaoYi Starter

**One JSON file. A standalone website with the full source code.**

Choose a directory, wiki, browser tool, sharing app or SaaS starter.

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md)

[**Try it live**](https://xiaoyi-starter.vercel.app/templates/browser-tool/) · [Quick start](#xy-start) · [Templates](#xy-templates) · [Guides](#xy-guides) · [Website](https://xiaoyi-starter.vercel.app/) · [Feedback](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Try the Tool template

Try the list cleaner without installing anything. Open the [live demo](https://xiaoyi-starter.vercel.app/templates/browser-tool/) and paste these three lines.

```text
Kyoto
Seoul
Kyoto
```

The preview and the downloaded TXT file should each contain two lines, `Kyoto` followed by `Seoul`.

<a name="xy-start"></a>

## Quick start

### With an AI coding assistant

Open the repository in Codex or Claude Code and paste this request.

```text
Read AGENTS.md. Use examples/tool-eight.json to build a list cleaner.
Review the file list with --plan, then generate it in a new sibling folder.
Run it locally and check that duplicate lines disappear from the TXT export.
Give me the preview URL. Do not deploy.
```

### From the terminal

Use **Node.js 24+** and **pnpm 10+**. Skip the first two lines if you are in the repository root. Use a new or empty folder outside the repository. Review the file list from `--plan` before generating the project.

```sh
git clone https://github.com/fxbin/xiaoyi-starter.git
cd xiaoyi-starter
pnpm install --frozen-lockfile
pnpm create:site --config examples/tool-eight.json --target ../my-tool --plan
pnpm create:site --config examples/tool-eight.json --target ../my-tool
cd ../my-tool
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

Open the URL printed by the terminal and repeat the test above. The preview runs locally with `noindex`. This [eight-language example](examples/tool-eight.json) starts in English.

<a name="xy-templates"></a>

## Choose a template

| Template | Use it for | Example |
|---|---|---|
| `lite` | A directory website template with search, filters and bookmarks | [Directory](examples/directory.json) |
| `wiki` | Markdown guides with search and backlinks | [Knowledge base](examples/wiki.json) |
| `tool` | A browser tool that processes input locally | [List cleaner](examples/tool-eight.json) · [Image studio](examples/tool-image.json) |
| `app` | Share invitations without accounts | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | Accounts, subscriptions and credits with A7s Commerce | [SaaS app](examples/saas-app.json) |

[Studio examples with English UI](docs/studio.md) · [Release checks](templates/shared/docs/deployment.md)

The static templates reuse design tokens, fonts and build scripts from [A7s Builder](https://github.com/A7s-AI/a7s-builder). The SaaS template runs its v1.8.0 generator with the Commerce module. [Reuse and changes (in Chinese)](UPSTREAM.md)

## Customize and verify

- **Brand and content** — Edit `site.config.json` in the generated project. Change the brand, theme, URL and SEO fields, then rebuild.
- **Languages** — The static templates include English, Simplified Chinese, Japanese, Korean, German, Spanish, French and Brazilian Portuguese. See the [eight-language example](examples/tool-eight.json). Set `site.defaultLocale` and `site.supportedLocales`, then add translated copy under `locales`. Adding a route does not translate content. See the [bilingual directory](examples/directory-i18n.json) and [Wiki translation guide](templates/wiki/docs/content-guide.md).
- **Checks** — Stop the preview with Ctrl+C. In the generated static site, run `pnpm verify:local` with Chrome installed. In the starter repository, run `pnpm lint && pnpm test`.
- [Local directory studio](docs/directory-studio.md) supports URL import, optional local AI drafts, editorial review and collections.
- **Compose capabilities** — Start with a [preset and capability list](examples/composed-tool.json). Preview the dependency graph with `--plan`. See the [composition guide](docs/capabilities.md) and the [standalone access example](examples/composed-access.json).
- **Optional Commerce** — Use [anonymous purchases](examples/tool-commerce.json) or [account billing](examples/saas-commerce.json) with any template. Lightweight sites include a separate server in the same repository. See the [integration guide](templates/commerce/guide.md).
- **SaaS** — Follow the [Commerce setup guide](templates/saas-overlay/docs/xiaoyi-saas-guide.md) for its separate development and upgrade workflow.

<a name="xy-guides"></a>

## Guides and support

This [website](https://xiaoyi-starter.vercel.app/) runs on the Lite template. Explore all six demos or follow the [directory tutorial](https://xiaoyi-starter.vercel.app/about/). The detailed technical guides below are in Chinese.

[Website source](website/) · [Run locally](website/README.md#run-locally) · [Agent instructions](.agents/skills/xiaoyi-site-launch/SKILL.md) · [Clean ZIP and checksums](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[Design](templates/shared/docs/experience.md) · [One-time purchases](templates/one-time/docs/one-time.md) · [Ads](templates/ads/docs/ads.md) · [Deployment](templates/shared/docs/deployment.md) · [Upgrades](docs/maintenance.md) · [Early versions](docs/history.md)

[MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

[Contributing](CONTRIBUTING.md) · [Report a vulnerability](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
