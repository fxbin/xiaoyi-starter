<div align="center">

# XiaoYi Starter

**用一份 JSON 配置生成独立网站，源码由你掌握。**

从目录站、知识库、浏览器工具、分享应用或 SaaS 中选一个起点。

[![Release](https://img.shields.io/github/v/release/fxbin/xiaoyi-starter?style=flat-square&color=087F72&label=release)](https://github.com/fxbin/xiaoyi-starter/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/fxbin/xiaoyi-starter/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-333942?style=flat-square)](LICENSE)
[![5 templates](https://img.shields.io/badge/templates-5-087F72?style=flat-square)](#xy-templates)
[![README in 8 languages](https://img.shields.io/badge/README-8%20languages-285879?style=flat-square)](#xy-languages)

<a name="xy-languages"></a>

[English](README.md) · **简体中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md)

[**在线试用**](https://xiaoyi-starter.vercel.app/zh-CN/templates/browser-tool/) · [快速开始](#xy-start) · [模板选择](#xy-templates) · [详细指南](#xy-guides) · [官网](https://xiaoyi-starter.vercel.app/zh-CN/) · [反馈](https://github.com/fxbin/xiaoyi-starter/issues)

</div>

---

## 试用 Tool 模板

无需安装，打开[列表去重演示](https://xiaoyi-starter.vercel.app/zh-CN/templates/browser-tool/)，粘贴下面三行。

```text
Kyoto
Seoul
Kyoto
```

页面和下载的 TXT 文件都应只剩两行，先是 `Kyoto`，再是 `Seoul`。

<a name="xy-start"></a>

## 快速开始

### 用 AI 编程助手

在 Codex 或 Claude Code 中打开本仓库，复制下面这段话。

```text
阅读 AGENTS.md，用 examples/tool-eight.json 生成一个八语列表去重工具。
先用 --plan 查看文件清单，再把项目生成到仓库外的新目录。
启动本地预览，验证下载的 TXT 已去重，给我预览地址。不要部署。
```

### 用终端

准备 **Node.js 24+** 和 **pnpm 10+**。已在仓库根目录时跳过前两行。目标目录应位于仓库外，可用空目录或新路径。先检查 `--plan` 列出的文件，再执行生成命令。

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

打开终端显示的本地网址，访问 `/zh-CN/`，再试一次上面的去重操作。[八语示例](examples/tool-eight.json)默认使用英文。本地预览带有 `noindex` 标记。

<a name="xy-templates"></a>

## 选一个起点

| 模板 | 适用场景 | 示例配置 |
|---|---|---|
| `lite` | 目录站模板，支持搜索、筛选和收藏 | [目录站](examples/directory.json) |
| `wiki` | Markdown 知识库，支持搜索和双向链接 | [知识库](examples/wiki.json) |
| `tool` | 在浏览器本地处理数据的小工具 | [列表去重](examples/tool-eight.json) · [图片工作台](examples/tool-image.json) |
| `app` | 匿名创建、跨设备收件与撤销 | [Fieldnote](examples/app-invitation.json) · [SQLite / D1](templates/app/docs/app.md) |
| `saas` | 通过 A7s Commerce 提供账号、订阅和积分 | [SaaS 应用](examples/saas-app.json) |

[创作样站（英文界面）](docs/studio.md) · [发布检查](templates/shared/docs/deployment.md)

三种静态模板复用了 [A7s Builder](https://github.com/A7s-AI/a7s-builder) 的设计变量、字体和构建脚本。SaaS 模板调用其 v1.8.0 生成器并启用 Commerce 模块。详见[复用与改编清单](UPSTREAM.md)。

## 改成自己的站

- **品牌与内容**　在新站的 `site.config.json` 修改品牌、主题、网址和 SEO 信息，修改后重新构建。
- **多语言**　三种静态模板内置英语、简体中文、日语、韩语、德语、西班牙语、法语和巴西葡萄牙语。见[八语示例](examples/tool-eight.json)。用 `site.defaultLocale` 和 `site.supportedLocales` 设置默认语言和语言列表，在 `locales` 填写译文。新增路由不会自动翻译内容。参考[双语目录配置](examples/directory-i18n.json)和 [Wiki 翻译指南](templates/wiki/docs/content-guide.md)。
- **本地验收**　按 Ctrl+C 停止预览。安装 Chrome 后，在新静态站运行 `pnpm verify:local`。检查母工程使用 `pnpm lint && pnpm test`。
- [目录运营台](docs/directory-studio.md)支持网址导入、本地 AI 草稿、人工审核和专题。
- **组合能力**　用[预设与能力清单](examples/composed-tool.json)建站。先用 `--plan` 核对依赖。参见[组合指南](docs/capabilities.md)和[独立授权示例](examples/composed-access.json)。
- **可选支付**　五类模板都可选[匿名买断](examples/tool-commerce.json)或[账户收费](examples/saas-commerce.json)。轻量站的支付后端随站生成。见[接入与验收](templates/commerce/guide.md)。
- **SaaS**　开发和升级流程单独维护，见 [Commerce 操作指南](templates/saas-overlay/docs/xiaoyi-saas-guide.md)。

<a name="xy-guides"></a>

## 详细指南与支持

我们用 Lite 模板搭建了[官网](https://xiaoyi-starter.vercel.app/zh-CN/)。你可以在线体验六个演示，或跟着[目录站教程](https://xiaoyi-starter.vercel.app/zh-CN/about/)从头搭一个站。

[官网源码](website/) · [本地运行官网](website/README.md#run-locally) · [智能体建站指引](.agents/skills/xiaoyi-site-launch/SKILL.md) · [纯净版与校验文件](https://github.com/fxbin/xiaoyi-starter/releases/latest)

[设计与体验](templates/shared/docs/experience.md) · [一次性购买](templates/one-time/docs/one-time.md) · [广告](templates/ads/docs/ads.md) · [部署与回滚](templates/shared/docs/deployment.md) · [维护与升级](docs/maintenance.md) · [早期版本](docs/history.md)

[MIT 许可证](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)

[参与贡献](CONTRIBUTING.md) · [私下报告漏洞](SECURITY.md) · [CI](https://github.com/fxbin/xiaoyi-starter/actions/workflows/ci.yml)
