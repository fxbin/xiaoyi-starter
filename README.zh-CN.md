# XiaoYi Starter

[English](README.md) · **简体中文** · [日本語](README.ja.md)

XiaoYi Starter 是一款开源建站工具。用一份 JSON 配置就能生成可搜索的目录站、Markdown 知识库、浏览器工具、匿名分享应用或 SaaS 应用。每个新站都有独立的源码和依赖。

我们用 XiaoYi Starter 自己的 Lite 目录站模板搭建了官网。八语界面、模板画廊和六个交互演示的源码都在这个仓库里。

[访问官网](https://xiaoyi-starter.vercel.app/zh-CN/) · [官网源码](website/) · [在本机运行官网](website/README.md#run-locally)

## 选一个起点

| 模板 | 适用场景 | 示例配置 |
|---|---|---|
| `lite` | 目录站模板，支持搜索、筛选和收藏 | [目录站](examples/directory.json) |
| `wiki` | Markdown 知识库，支持搜索和双向链接 | [知识库](examples/wiki.json) |
| `tool` | 在浏览器本地处理数据的小工具 | [列表去重](examples/tool-i18n.json) · [图片工作台](examples/tool-image.json) |
| `app` | 匿名创建、跨设备收件与撤销 | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | 通过 A7s Commerce 提供账号、订阅和积分 | [SaaS 应用](examples/saas-app.json) |

[创作样站（英文界面）](docs/studio.md) · [发布检查](templates/shared/docs/deployment.md)

三种静态模板复用了 [A7s Builder](https://github.com/A7s-AI/a7s-builder) 的设计变量、字体和构建脚本。SaaS 模板调用其 v1.8.0 生成器并启用 Commerce 模块。详见[复用与改编清单](UPSTREAM.md)。

<details>
<summary>桌面与手机示例</summary>

| 目录站 | Wiki 搜索 |
|---|---|
| ![目录站](docs/verification/lite-desktop-1440.png) | ![Wiki 搜索](docs/verification/wiki-search-1440.png) |
| [手机](docs/verification/lite-mobile-390.png) | [手机](docs/verification/wiki-mobile-390.png) |
| **浏览器工具** | **SaaS 账户** |
| [桌面](docs/verification/tool-desktop-1440.png) · [手机](docs/verification/tool-mobile-390.png) | [桌面](docs/verification/saas-a7s-account-1440.png) · [手机](docs/verification/saas-a7s-account-390.png) |

静态站使用示例数据。SaaS 截图来自 A7s Commerce 本地演示。

</details>

## 跑通一个三语工具站

准备 **Node.js 24+** 和 **pnpm 10+**。如已在仓库根目录，跳过前两行。目标目录应位于仓库外，可用空目录或新路径。先看 `--plan` 列出的文件，确认后再执行下一条命令。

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

打开终端显示的本地网址。粘贴几行重复内容，对照去重结果，再下载 TXT 文件。预览默认设置 `noindex`，不会自动上线。

![ListTidy 从多语言名单中删除空行和重复项](docs/readme/zh-CN.png)

## 改成自己的站

- **品牌与内容**　在新站的 `site.config.json` 修改品牌、主题、网址和 SEO 信息，修改后重新构建。
- **多语言**　三种静态模板内置英语、简体中文、日语、韩语、德语、西班牙语、法语和巴西葡萄牙语。见[八语示例](examples/tool-eight.json)。示例可在 `/`、`/zh-CN/` 和 `/ja/` 之间切换。用 `site.defaultLocale` 和 `site.supportedLocales` 设置默认语言和语言列表，在 `locales` 填写译文。新增路由不会自动翻译内容。参考[双语目录配置](examples/directory-i18n.json)和 [Wiki 翻译指南](templates/wiki/docs/content-guide.md)。
- **本地验收**　按 Ctrl+C 停止预览。安装 Chrome 后，在新静态站运行 `pnpm verify:local`。检查母工程使用 `pnpm lint && pnpm test`。
- [目录运营台](docs/directory-studio.md)支持网址导入、本地 AI 草稿、人工审核和专题。
- **组合能力**　用[预设与能力清单](examples/composed-tool.json)建站。先用 `--plan` 核对依赖。参见[组合指南](docs/capabilities.md)和[无支付授权示例](examples/composed-access.json)。
- **可选支付**　五类模板都可选[匿名买断](examples/tool-commerce.json)或[账户收费](examples/saas-commerce.json)。轻量站的支付后端随站生成。见[接入与验收](templates/commerce/guide.md)。
- **SaaS**　开发和升级流程单独维护，见 [Commerce 操作指南](templates/saas-overlay/docs/xiaoyi-saas-guide.md)。

## 详细指南

[设计与体验](templates/shared/docs/experience.md) · [一次性购买](templates/one-time/docs/one-time.md) · [广告](templates/ads/docs/ads.md) · [部署与回滚](templates/shared/docs/deployment.md) · [维护与升级](docs/maintenance.md) · [早期版本](docs/history.md)

[MIT 许可证](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)

[参与贡献](CONTRIBUTING.md) · [私下报告漏洞](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
