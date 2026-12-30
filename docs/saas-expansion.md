# SaaS 扩展说明（已切换为方案 A：编排官方 A7s Builder v1.8.0 `modules/commerce`）

**XiaoYi Starter v0.17.1** 支持 [App 匿名分享](studio.md)。需要跨设备访问但不需账号时，先评估 App 的权限和保留期限。纯静态轻量站（**Lite** / **Wiki** / **Tool**）留在自研精简内核；一旦项目需要真正的全栈商业化能力，**`--template saas`** 直接调用锁定提交的官方 **A7s Builder v1.8.0**（`modules/commerce`，15 个不可变迁移 + 三渠道支付 + 争议/退款/Admin），再叠加XiaoYi Overlay（`xiaoyi.overlay.json`、PNG 品牌图、IndexNow、`motion.css`、`docs/internal/` 隔离），确保后续可直接使用官方 `A7s scripts/upgrade.mjs` 升级。

新组合入口见[按能力组合新站](capabilities.md)。可将登录和权益独立于付费功能启用。以下保留旧版站型配置的接入说明。

## 按需组合完整支付

五种站型都能声明 `commerce.enabled`。静态前端保留原构建。完整支付随轻量站生成在同仓库 `commerce-server/`。SaaS 直接接入生成站的 Commerce Worker。两者均需站内 D1 和独立渠道配置。现有 `--with-payments` 轻量套件继续可用，与完整策略互斥。

```sh
pnpm create:site --template tool --config examples/tool-commerce.json --target ../my-tool --plan
pnpm create:site --template saas --config examples/saas-commerce.json --target ../my-app --plan
```

去掉 `--plan` 创建新站。先读[站内支付指南](../templates/commerce/guide.md)。匿名项目使用恢复码。订阅和积分使用账户模式。正式自测与客户实付分开统计。原有站点需先核对商品、历史订单、回调与权益映射。不要用静态同步直接替换账本。

## 1. 为什么静态模板（Lite/Wiki/Tool）默认不装账号、后台和支付？

- 大多数新想法在早期最缺的是**真实用户任务闭环和可被搜索引擎发现的内容/工具**，而不是空的后台管理系统。
- 预装空后台、假结账按钮和 15 个 D1 迁移会大幅拉高维护成本、安全审查面积和本地启动复杂度，并容易让用户误以为已经具备商业交付能力。
- 只有当某个具体项目**满足“立项前七问”并出现明确付费证据或需要跨设备持久化数据**时，才为该项目单独启用对应模块。

## 2. 哪些需求值得启用 A7s Builder 重型模块？

| 真实需求信号 | 值得启用的模块（来自标准 A7s Builder） | 首版替代办法 |
| --- | --- | --- |
| 匿名创作、凭链接读取和撤销 | App 的 Worker 与 D1 | SQLite 回环预览 |
| 需要跨设备保存用户数据、协作空间、私有内容访问控制 | 账号认证（`modules/commerce` Auth / Google OAuth / 密码）+ D1 | 浏览器 `localStorage` + JSON 导入/导出备份 |
| 需要一次性购买、订阅制、按量积分账本、退款/拒付保护 | `modules/commerce`（不可变迁移 `0001..0015` + 原子积分账本） | 免费工具先标「暂无收费计划」，或先用独立落地页/问卷验证付费意愿 |
| 需要托管用户上传的大文件或导出私有生成物 | Cloudflare R2 私有桶 + 签名访问 | 浏览器内存处理与 Blob 下载 |
| 需要调用大模型或音视频生成 API（超过 Worker 同步超时） | 异步队列（Queues）+ 任务状态表 + Cloudflare Containers | 本地纯前端规则计算或静态示例展示 |
| 需要多语言博客 CMS、等候名单、订单与工单后台 | `modules/marketing` + Admin 控制台 | Markdown/JSON 数据驱动 + 静态构建 |

## 3. 未来收款接入原则（已内置可选套件，按项目显式启用）

默认 Lite 与 Tool 站**不安装任何支付依赖**。当具体项目明确要求收款时，可在建站时传 `--with-payments waffo`（或 `--with-payments dodo`）注入 `templates/payments/` 套件（含结账/Webhook 服务端路由、四态账本 SQL、`pnpm payment:simulate` 零网络 RSA-SHA256 演练与 `pnpm waffo:setup --dry-run`），无需提前塞入重型后台。

1. **渠道优先级**：
   - **默认首选**：**Waffo Pancake**（免公司主体、支持个人与 AIGC 场景），接入从[官方 AI 集成文档](https://docs.waffo.ai/zh/integrate/ai-integration)开始。
   - **备选服务**：**Dodo Payments**（用户明确选用时使用），接入从[官方 AI 代码代理文档](https://docs.dodopayments.com/cn/developer-resources/build-with-ai-coding-agents)开始。
2. **四态严格分开记录**，绝不混统计或伪造实付：
   - `simulation`：本地无网络模拟订单/签名回调测试
   - `sandbox`：商户测试环境与官方测试卡联调
   - `live_self_test`：正式环境开发者小额自测（单独标注，不计入客户收入）
   - `live_customer`：真实海外客户实付订单
3. **密钥与隐私边界**：商户私钥、Webhook 签名密钥、API Token 仅保存在本机受限配置（如 `.dev.vars`，已在 `.gitignore` 中）或部署平台 Secrets 中，严禁写进仓库、前端代码、`site.config.json` 或聊天记录。

## 4. 升级路径

已有轻量站可先在空目录用同一站型预演完整支付。对照配置，独立接入 commerce-server 并复测同源路由。如需整体迁到全栈架构，再按下列步骤执行。

1. 使用标准 **A7s Builder**（参考 `UPSTREAM.md` 记录的上游版本）在新仓库生成含 `commerce`（及所需 `marketing`/`media`）的项目。
2. 将当前轻量站已经验证有效的**任务文案、数据 schema、品牌 Tokens（`tokens.css`）和核心工具纯函数（如 `text-cleaner.ts`）**迁移进去。
3. 保留原静态站运行或做 301 重定向，完成沙盒与回滚演练后再切换生产流量。
