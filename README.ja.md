# XiaoYi Starter

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語**

XiaoYi Starter はオープンソースのサイト生成ツールです。1 つの JSON ファイルから、検索できるリンク集、Markdown の Wiki、ブラウザーツール、招待状アプリ、SaaS アプリを生成できます。各サイトは独自のソースコードと依存関係を持ちます。

この公式サイトも XiaoYi Starter の Lite テンプレートで作りました。8 言語の画面、テンプレート一覧、6 種類のデモのソースコードをこのリポジトリで公開しています。

[公式サイト](https://xiaoyi-starter.vercel.app/ja/) · [公式サイトのソース](website/) · [ローカルで起動](website/README.md#run-locally)

## テンプレートを選ぶ

| テンプレート | 用途 | 設定例 |
|---|---|---|
| `lite` | 検索、絞り込み、ブックマークに対応したリンク集のテンプレート | [ディレクトリ](examples/directory.json) |
| `wiki` | 検索と双方向リンクを備えた Markdown の資料集 | [ナレッジベース](examples/wiki.json) |
| `tool` | ブラウザー内でデータを処理するツール | [リストの重複除去](examples/tool-i18n.json) · [画像ツール](examples/tool-image.json) |
| `app` | アカウント不要の招待状と共有の取り消し | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | A7s Commerce によるアカウント、サブスクリプション、クレジットの管理 | [SaaS アプリ](examples/saas-app.json) |

[制作ツールの例（英語 UI）](docs/studio.md) · [リリース前の確認](templates/shared/docs/deployment.md)

3 種類の静的テンプレートは、[A7s Builder](https://github.com/A7s-AI/a7s-builder) のデザイントークン、フォント、ビルドスクリプトを再利用しています。SaaS テンプレートでは、A7s Builder v1.8.0 の生成ツールを実行し、Commerce モジュールを有効にします。[再利用したファイルと変更点（中国語）](UPSTREAM.md)

<details>
<summary>デスクトップとモバイルの表示例</summary>

| リンク集 | Wiki 検索 |
|---|---|
| ![リンク集](docs/verification/lite-desktop-1440.png) | ![Wiki 検索](docs/verification/wiki-search-1440.png) |
| [モバイル](docs/verification/lite-mobile-390.png) | [モバイル](docs/verification/wiki-mobile-390.png) |
| **ブラウザーツール** | **SaaS アカウント** |
| [デスクトップ](docs/verification/tool-desktop-1440.png) · [モバイル](docs/verification/tool-mobile-390.png) | [デスクトップ](docs/verification/saas-a7s-account-1440.png) · [モバイル](docs/verification/saas-a7s-account-390.png) |

静的サイトにはサンプルデータを使用しています。SaaS の画像は A7s Commerce のローカルデモです。

</details>

## 3 言語対応のツールを試す

**Node.js 24 以上**と **pnpm 10 以上**を用意し、すでにリポジトリのルートにいる場合、最初の 2 行は省略してください。出力先にはリポジトリ外の空のディレクトリか新しいパスを指定してください。`--plan` でファイル一覧を確認してから次のコマンドに進みます。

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

ターミナルに表示されたローカル URL を開きます。重複する行を貼り付け、処理結果を確認して TXT ファイルをダウンロードしてください。プレビューには `noindex` が設定され、サイトは自動で公開されません。

![ListTidy で多言語リストの空行と重複を取り除いた結果](docs/readme/ja.png)

## サイトをカスタマイズする

- **ブランドとコンテンツ**　生成先の `site.config.json` でブランド、テーマ、URL、SEO 設定を変更し、再ビルドします。
- **多言語対応**　静的サイト用の 3 種類のテンプレートには英語、簡体字中国語、日本語、韓国語、ドイツ語、スペイン語、フランス語、ブラジルポルトガル語の UI 辞書があります。[8 言語の設定例](examples/tool-eight.json)も参照してください。サンプルでは `/`、`/zh-CN/`、`/ja/` を切り替えられます。`site.defaultLocale` と `site.supportedLocales` を設定し、`locales` に訳文を追加します。URL を増やしても本文は自動翻訳されません。[2 言語の設定例](examples/directory-i18n.json)と [Wiki の翻訳手順](templates/wiki/docs/content-guide.md)を参照してください。
- **動作確認**　Ctrl+C でプレビューを停止します。Chrome をインストールし、生成した静的サイトで `pnpm verify:local` を実行します。生成ツール自体はリポジトリのルートで `pnpm lint && pnpm test` を実行して確認します。
- [ローカル管理画面](docs/directory-studio.md)では URL の取り込み、ローカル AI での下書き、手動審査、特集の作成ができます。
- **機能の組み合わせ**　[プリセットと機能一覧](examples/composed-tool.json)を選び、`--plan` で依存関係を確認します。[導入ガイド](docs/capabilities.md)と[決済を使わない例](examples/composed-access.json)も参照してください。
- **決済の組み合わせ**　全テンプレートで[匿名購入](examples/tool-commerce.json)または[アカウント課金](examples/saas-commerce.json)を選べます。軽量サイトでは同じリポジトリに専用サーバーを生成します。[導入手順](templates/commerce/guide.md)を参照してください。
- **SaaS**　開発とアップグレードには専用の手順があります。[Commerce ガイド](templates/saas-overlay/docs/xiaoyi-saas-guide.md)を参照してください。

## 関連資料

[デザイン](templates/shared/docs/experience.md) · [買い切り決済](templates/one-time/docs/one-time.md) · [広告](templates/ads/docs/ads.md) · [デプロイ](templates/shared/docs/deployment.md) · [保守と更新](docs/maintenance.md) · [初期の変更履歴](docs/history.md)

詳細ガイドは中国語です。[MIT ライセンス](LICENSE) · [第三者の権利表記](THIRD_PARTY_NOTICES.md)

[貢献ガイド](CONTRIBUTING.md) · [脆弱性の報告](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
