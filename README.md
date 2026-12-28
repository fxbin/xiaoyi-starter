# XiaoYi Starter

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

XiaoYi Starter is an open-source website generator. Use one JSON file to build a searchable directory, a Markdown wiki, a browser tool, a link-sharing app or a SaaS app. Each project has its own source code and dependencies.

We built our own website with XiaoYi Starter’s Lite template. The gallery, eight languages and six interactive demos are all in this repository.

[Live website](https://xiaoyi-starter.vercel.app/) · [Website source](website/) · [Run the site locally](website/README.md#run-locally)

## Choose a starting point

| Template | Use it for | Example |
|---|---|---|
| `lite` | A directory website template with search, filters and bookmarks | [Directory](examples/directory.json) |
| `wiki` | Markdown guides with search and backlinks | [Knowledge base](examples/wiki.json) |
| `tool` | A browser tool that processes input locally | [List cleaner](examples/tool-i18n.json) · [Image studio](examples/tool-image.json) |
| `app` | Share invitations without accounts | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | Accounts, subscriptions and credits with A7s Commerce | [SaaS app](examples/saas-app.json) |

[Studio examples with English UI](docs/studio.md) · [Release checks](templates/shared/docs/deployment.md)

The static templates reuse design tokens, fonts and build scripts from [A7s Builder](https://github.com/A7s-AI/a7s-builder). The SaaS template runs its v1.8.0 generator with the Commerce module. [Reuse and changes (in Chinese)](UPSTREAM.md)

<details>
<summary>Desktop and mobile examples</summary>

| Directory | Wiki search |
|---|---|
| ![Directory](docs/verification/lite-desktop-1440.png) | ![Wiki search](docs/verification/wiki-search-1440.png) |
| [Mobile](docs/verification/lite-mobile-390.png) | [Mobile](docs/verification/wiki-mobile-390.png) |
| **Browser tool** | **SaaS account** |
| [Desktop](docs/verification/tool-desktop-1440.png) · [Mobile](docs/verification/tool-mobile-390.png) | [Desktop](docs/verification/saas-a7s-account-1440.png) · [Mobile](docs/verification/saas-a7s-account-390.png) |

The static previews use sample data. The SaaS images show the local A7s Commerce demo.

</details>

## Run the multilingual example

Use **Node.js 24+** and **pnpm 10+**. Skip the first two commands if you are already in the repository root. Choose an empty or new directory outside the repository. Review the file list from `--plan` before running the next command.

```sh
git clone https://github.com/fxbin/xiaoyi-starter.git
cd xiaoyi-starter
pnpm install --frozen-lockfile
pnpm create:site --config examples/tool-i18n.json --target ../my-tool --plan
pnpm create:site --config examples/tool-i18n.json --target ../my-tool
cd ../my-tool
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

Open the local URL printed by the terminal. Paste a few duplicate lines, compare the result and download the TXT file. The preview uses `noindex` and stays local.

![ListTidy removing blank lines and repeated items from a multilingual list](docs/readme/en.png)

## Make it yours

- **Brand and content** — Edit `site.config.json` in the generated project. Change the brand, theme, URL and SEO fields, then rebuild.
- **Languages** — The static templates include English, Simplified Chinese, Japanese, Korean, German, Spanish, French and Brazilian Portuguese. See the [eight-language example](examples/tool-eight.json). In this example, switch between `/`, `/zh-CN/` and `/ja/`. Set `site.defaultLocale` and `site.supportedLocales`, then add translated copy under `locales`. Adding a route does not translate content. See the [bilingual directory](examples/directory-i18n.json) and [Wiki translation guide](templates/wiki/docs/content-guide.md).
- **Checks** — Stop the preview with Ctrl+C. In the generated static site, run `pnpm verify:local` with Chrome installed. In the starter repository, run `pnpm lint && pnpm test`.
- [Local directory studio](docs/directory-studio.md) supports URL import, optional local AI drafts, editorial review and collections.
- **Compose capabilities** — Start with a [preset and capability list](examples/composed-tool.json). Preview the dependency graph with `--plan`. See the [composition guide](docs/capabilities.md) and the [standalone access example](examples/composed-access.json).
- **Optional Commerce** — Use [anonymous purchases](examples/tool-commerce.json) or [account billing](examples/saas-commerce.json) with any template. Lightweight sites include a separate server in the same repository. See the [integration guide](templates/commerce/guide.md).
- **SaaS** — Follow the [Commerce setup guide](templates/saas-overlay/docs/xiaoyi-saas-guide.md) for its separate development and upgrade workflow.

## Reference

[Design](templates/shared/docs/experience.md) · [One-time purchases](templates/one-time/docs/one-time.md) · [Ads](templates/ads/docs/ads.md) · [Deployment](templates/shared/docs/deployment.md) · [Upgrades](docs/maintenance.md) · [Early versions](docs/history.md)

Detailed guides are in Chinese. [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

[Contributing](CONTRIBUTING.md) · [Report a vulnerability](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
