# XiaoYi Starter website

[English](https://xiaoyi-starter.vercel.app/) · [简体中文](https://xiaoyi-starter.vercel.app/zh-CN/) · [日本語](https://xiaoyi-starter.vercel.app/ja/) · [Generator](../README.md)

This directory contains the source of the official website. We generated it with the [Lite directory template in v0.14.0](https://github.com/fxbin/xiaoyi-starter/tree/v0.14.0/templates/lite), then customized the gallery, project collections, eight-language navigation and six interactive demos. The [generator record](starter.json) preserves the original template version and file hashes.

## Run locally

Use Node.js 24+ and pnpm 10+. Start at the repository root. The website uses its own lockfile.

```sh
cd website
pnpm install --frozen-lockfile
pnpm build
pnpm preview --port 4287
```

Open [the local website](http://127.0.0.1:4287/). For Chinese, visit [/zh-CN/](http://127.0.0.1:4287/zh-CN/). If the port is busy, use the URL printed by the preview server.

To check the site, install Chrome and run `pnpm verify:local` from `website/`. With the preview running, use a second terminal in the same directory to run `node scripts/check-demos.mjs http://127.0.0.1:4287`. The security check uses the shared scanner in this repository. Screenshots and reports stay in the ignored `docs/internal/` directory.

## How it works

| Start here | What to change |
| --- | --- |
| [Site configuration](site.config.json) | Languages, brand, canonical origin and search metadata |
| [Template entries](src/data/items.json) | Template descriptions, translations and source references |
| [Static pages](src/render/pages.ts) and [layout](src/render/layout.ts) | Gallery, collections, navigation, metadata and feeds |
| [Demo markup](src/render/show.ts) and [interactions](src/client/detail.ts) | In-browser examples and copyable commands |
| [Interface copy](src/render/copy.ts) and [styles](src/styles/collection.css) | Translated guidance and website styling |
| [Downloads](public/) | Six preview configurations pinned to [v0.17.1](https://github.com/fxbin/xiaoyi-starter/tree/v0.17.1/examples) and a sample dataset |

The homepage also links to two JSON examples on GitHub. The invitation app needs a database for sharing. The image studio processes photos locally. Both examples have an English interface.

The demos run in the browser. The SaaS example is a quote calculator with no checkout. The website and the generator have separate release cycles. When changing the featured release, update its links, commands, downloads and tests together. Keep the original generator record intact.

## Build and publication

`pnpm build` produces a noindex preview in `dist/`. `pnpm build:live` and `pnpm deploy:check:live` create and validate the production build in `dist-live/`. [Repository CI](../.github/workflows/ci.yml) checks both builds. Vercel builds the website from `website/` on `main` and serves only `release/public/`. Preview builds use `noindex`. [Production checks](../.github/workflows/website-indexnow.yml) verify the deployed commit before notifying IndexNow. See [deployment notes](docs/deployment.md) and [third-party notices](../THIRD_PARTY_NOTICES.md).

For your own project, [generate a new Lite site](../README.md) so that the official domain and IndexNow verification file stay with this website.

## 中文说明

官网由 XiaoYi Starter v0.14.0 的 Lite 目录站模板生成。八语导航、模板画廊、项目专题和六个交互示例是官网定制功能。`starter.json` 记录最初的生成版本，官网展示的下载版本单独维护。

从仓库根目录进入 `website/`，按[本地运行步骤](#run-locally)安装依赖、构建并预览。站点源码在这里维护，建站模板在 [templates/lite](../templates/lite/) 维护。修改官网不会改变新站默认内容。

## 日本語

公式サイトは XiaoYi Starter v0.14.0 の Lite テンプレートから生成しました。8 言語のナビゲーション、テンプレート一覧、特集、6 種類のデモを追加しています。[ローカルでの起動手順](#run-locally)を参照してください。
