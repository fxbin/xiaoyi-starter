# AGENTS.md — XiaoYi Starter（自持建站模板母工程）

本工程是面向海外独立开发产品的建站模板生成器，基于 **A7s Builder v1.8.0**（`88de6702858e4d7497622851ee4fbb059d715b75`）深度裁剪重构。

## 目录结构

- `scripts/create-site.mjs`：命令行建站入口（零外部运行时依赖，Node.js 24+）。
- `scripts/lib/`：配置校验、SVG 图标/分享图生成、技能目录读取器（默认使用内置示例）、净室生成器、大陆镜像加速提示（复用自 A7s `install-source.mjs`）。
- `scripts/tests/`：母工程自动化测试（验证 `--plan` 零写入、非空目录保护、`--design` 编译、数据解析、净室生成等）。
- `templates/shared/`：Lite 与 Tool 共用的 A7s 6 层样式令牌（含 10 套预设 + 原创 `designbookmark`）、轻量 `motion.css` 动效规范层（零动效库依赖）、全部 10 套自托管 OFL 字体、`DESIGN.md` 编译引擎与 83 套目录、`.agents/skills/`（`design-theme` / `security-scan` / `launch-audit`）、`asset-headers.ts`、`dev-ports.mjs`、`bundle-budget.mjs`、SEO/本地事件/预览/发布检查/IndexNow 脚本与部署指南。
- `templates/lite/`：内容与导航目录站模板（静态预渲染，分类/方法/隐私/404 零 JS，首页与详情页极轻原生 TS 交互，零 React）。
- `templates/tool/`：浏览器工具站模板（英文「批量整理文本列表」示例，静态预渲染首屏壳 + React 19 + 复用的 A7s Base UI 原语组件 + 零 JS 隐私/404 页）。
- `examples/`：可直接复制修改的站点配置示例（`directory.json`、`text-tool.json`、`directory-rebrand.json`、`text-tool-rebrand.json`）。
- `docs/`：`saas-expansion.md`（SaaS 扩展说明）、`new-site-intake.md`（给后续 AI 的立项需求表）、`verification/`（浏览器双视口验收截图）。

## 硬性规则

1. 只写入明确指定的目标目录。保留参考项目和原始资料。
2. **禁止在母工程内部生成测试站**：实测生成站一律放到母工程外的专用验收目录（如 `../xiaoyi-starter-verify/`）。
3. **默认关闭重型能力**：登录、支付、广告、AI 接口、第三方统计默认全部关闭；收款仅在明确立项时按 Waffo Pancake 首选、Dodo Payments 备选单独接入。
4. **诚实与隐私**：不编造作者、外链、评分或使用数字；未实测技能保持 `tested: false`；用户粘贴或输入的文本严禁上传、写日志或进入统计事件；发起下载只能写“Download started”与 `download_initiated`。
5. **环境要求**：Node.js >= 24.0.0，pnpm >= 10（不硬编码 `packageManager` 版本以免阻断 pnpm 11 环境）。
6. **不擅自操作云端或远端 Git**：不添加 remote、不推送代码、不连接真实支付、不部署 Cloudflare、不向 IndexNow 正式提交。
7. **内部文档不入 Git**：内部调研类与运营复盘类文档统一放在 `docs/internal/`（已加入 `.gitignore`，不提交进 Git、不复制进新站、不进入构建产物）。

## 常用验证命令

```sh
pnpm test
pnpm lint
pnpm create:site --template lite --config examples/directory.json --target ../xiaoyi-starter-verify/demo-directory --plan
pnpm create:site --template tool --config examples/text-tool.json --target ../xiaoyi-starter-verify/demo-tool --plan
```
