# 匿名邀请函

在项目根目录用 Node 24 和 pnpm 10 以上运行。首次执行 `pnpm install --frozen-lockfile`。`pnpm dev` 构建后启动本机预览。修改页面后重新构建。`pnpm verify:local` 使用单独的内存库。验收依赖当前项目安装的 Playwright 和系统 Chrome。

## 页面与能力

在 `site.config.json` 编辑 `studio.pages`。每页包括 slug、标题、描述、样例标题、样例详情和画幅。首页使用第一项。每项单独生成公开页。创建时只保存文字、画幅对应的 slug、色板及可选解锁时间。已分享作品依赖原有 slug 对应的画幅。更换画幅应使用新 slug。

| 配置 | 开启后的效果 |
|---|---|
| `history` | 当前浏览器记住最近 20 份管理凭证。公共设备建议关闭 |
| `scheduledUnlock` | 接受一年内的未来时间。未解锁时只返回开放时间 |
| `collaboration` | 生成独立留言链接。每件作品最多 40 条，每条最多 180 个字符 |

编辑和导出不调用作品接口。点击建链才写库。收件和邀请链接的随机凭证只在片段内。打开后向同源接口提交 JSON。收件链接可被转发。私有入口 `/open/` 强制 noindex，且排除在 sitemap 与 llms.txt 外。收件者只能读，留言者只能追加。管理密钥可以永久删除作品和留言。撤销无法收回已下载或截取的副本。无账号找回机制。

## 数据边界

- 本机 `.local-data/works.sqlite` 使用 Node SQLite，仅绑定回环地址。只用虚构测试资料。
- `migrations/0001_works.sql` 由本地和 D1 共用。`server/works.mjs` 定义请求与权限。只保存凭证摘要。禁止在日志、统计、截图、错误追踪中包含明文链接、消息或管理密钥。
- `wrangler.example.jsonc` 是配置示例。App 需要 Worker 和 D1。只上传 dist-live 无法收件。获准使用测试资源后，先建独立预发布配置，填入专用数据库 ID 和 APP_ORIGIN。后者必须等于 site.url 的 origin。不与正式资源共用。用本机 Wrangler 的 `d1 execute DB --local --file migrations/0001_works.sql` 和 `dev --local` 可在独立测试目录验证接口。测试域名与端口须和配置一致。
- 正式公开前必须确定数据库地区、备份、滥用限额、内容举报和删除政策。按域名和可信客户端来源限制创建与留言频率。应用只限制请求大小、角色及单作品留言量。未自动开通托管、认证、邮件、支付或云端限流。业务数据默认留至主动撤销。
- 生产验收除 `pnpm verify:live` 外，使用虚构数据跑一轮创建、独立留言、定时收件和撤销。单独核对站点绑定、迁移结果、回退点和回收测试数据。迁移后禁止用旧快照覆盖新作品。
