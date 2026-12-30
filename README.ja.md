<div align="center">

# XiaoYi Starter

**JSON ファイル 1 つから、ソースコード付きの独立したサイトを生成。**

リンク集、Wiki、ブラウザーツール、共有アプリ、SaaS の 5 種類から選べます。

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語** · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md)

[**デモを試す**](https://xiaoyi-starter.vercel.app/ja/templates/browser-tool/) · [クイックスタート](#xy-start) · [テンプレート](#xy-templates) · [ガイド](#xy-guides) · [公式サイト](https://xiaoyi-starter.vercel.app/ja/) · [フィードバック](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## Tool テンプレートを試す

インストールは不要です。[重複を取り除くデモ](https://xiaoyi-starter.vercel.app/ja/templates/browser-tool/)を開き、次の 3 行を貼り付けてください。

```text
Kyoto
Seoul
Kyoto
```

画面にもダウンロードした TXT ファイルにも、`Kyoto`、`Seoul` の順で 2 行だけが残ります。

<a name="xy-start"></a>

## クイックスタート

### AI コーディングアシスタントを使う

Codex または Claude Code でこのリポジトリを開き、次の依頼文を貼り付けます。

```text
AGENTS.md を読み、examples/tool-eight.json でリストの重複を除くツールを作ってください。
まず --plan でファイル一覧を確認し、リポジトリの外の新しいフォルダーに生成してください。
ローカルで起動し、TXT 出力に重複がないことを確認してプレビュー URL を教えてください。
デプロイはしないでください。
```

### ターミナルを使う

**Node.js 24 以上**と **pnpm 10 以上**が必要です。すでにリポジトリのルートにいる場合は最初の 2 行を省略します。出力先にはリポジトリ外の空のフォルダーか新しいパスを指定し、`--plan` でファイル一覧を確認してから生成します。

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

表示された URL の `/ja/` を開き、上の例を試してください。[8 言語のサンプル](examples/tool-eight.json)の既定言語は英語です。ローカルプレビューには `noindex` が設定されます。

<a name="xy-templates"></a>

## テンプレートを選ぶ

| テンプレート | 用途 | 設定例 |
|---|---|---|
| `lite` | 検索、絞り込み、ブックマークに対応したリンク集のテンプレート | [ディレクトリ](examples/directory.json) |
| `wiki` | 検索と双方向リンクを備えた Markdown の資料集 | [ナレッジベース](examples/wiki.json) |
| `tool` | ブラウザー内でデータを処理するツール | [リストの重複除去](examples/tool-eight.json) · [画像ツール](examples/tool-image.json) |
| `app` | アカウント不要の招待状と共有の取り消し | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | A7s Commerce によるアカウント、サブスクリプション、クレジットの管理 | [SaaS アプリ](examples/saas-app.json) |

[制作ツールの例（英語 UI）](docs/studio.md) · [リリース前の確認](templates/shared/docs/deployment.md)

3 種類の静的テンプレートは、[A7s Builder](https://github.com/A7s-AI/a7s-builder) のデザイントークン、フォント、ビルドスクリプトを再利用しています。SaaS テンプレートでは、A7s Builder v1.8.0 の生成ツールを実行し、Commerce モジュールを有効にします。[再利用したファイルと変更点（中国語）](UPSTREAM.md)

## サイトをカスタマイズして検証する

- **ブランドとコンテンツ**　生成先の `site.config.json` でブランド、テーマ、URL、SEO 設定を変更し、再ビルドします。
- **多言語対応**　静的サイト用の 3 種類のテンプレートには英語、簡体字中国語、日本語、韓国語、ドイツ語、スペイン語、フランス語、ブラジルポルトガル語の UI 辞書があります。[8 言語の設定例](examples/tool-eight.json)も参照してください。`site.defaultLocale` と `site.supportedLocales` を設定し、`locales` に訳文を追加します。URL を増やしても本文は自動翻訳されません。[2 言語の設定例](examples/directory-i18n.json)と [Wiki の翻訳手順](templates/wiki/docs/content-guide.md)を参照してください。
- **動作確認**　Ctrl+C でプレビューを停止します。Chrome をインストールし、生成した静的サイトで `pnpm verify:local` を実行します。生成ツール自体はリポジトリのルートで `pnpm lint && pnpm test` を実行して確認します。
- [ローカル管理画面](docs/directory-studio.md)では URL の取り込み、ローカル AI での下書き、手動審査、特集の作成ができます。
- **機能の組み合わせ**　[プリセットと機能一覧](examples/composed-tool.json)を選び、`--plan` で依存関係を確認します。[導入ガイド](docs/capabilities.md)と[決済を使わない例](examples/composed-access.json)も参照してください。
- **決済の組み合わせ**　全テンプレートで[匿名購入](examples/tool-commerce.json)または[アカウント課金](examples/saas-commerce.json)を選べます。軽量サイトでは同じリポジトリに専用サーバーを生成します。[導入手順](templates/commerce/guide.md)を参照してください。
- **SaaS**　開発とアップグレードには専用の手順があります。[Commerce ガイド](templates/saas-overlay/docs/xiaoyi-saas-guide.md)を参照してください。

<a name="xy-guides"></a>

## ガイドとサポート

[公式サイト](https://xiaoyi-starter.vercel.app/ja/)も Lite テンプレートで作りました。6 つのデモと[リンク集の作り方](https://xiaoyi-starter.vercel.app/ja/about/)を日本語でご覧いただけます。以下の詳しい技術ガイドは中国語です。

[公式サイトのソース](website/) · [ローカルで起動](website/README.md#run-locally) · [エージェント向け手順](.agents/skills/xiaoyi-site-launch/SKILL.md) · [軽量版 ZIP とチェックサム](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[デザイン](templates/shared/docs/experience.md) · [買い切り決済](templates/one-time/docs/one-time.md) · [広告](templates/ads/docs/ads.md) · [デプロイ](templates/shared/docs/deployment.md) · [保守と更新](docs/maintenance.md) · [初期の変更履歴](docs/history.md)

[MIT ライセンス](LICENSE) · [第三者の権利表記](THIRD_PARTY_NOTICES.md)

[貢献ガイド](CONTRIBUTING.md) · [脆弱性の報告](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
