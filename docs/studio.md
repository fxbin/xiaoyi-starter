# 从本地工具到匿名应用

在母工程外生成独立项目。Node.js 24，pnpm 10 或更高版本。两个创作示例当前只提供英文界面。默认关闭统计、支付与账号。

| 谁需要什么 | 起点 | 实际交付 |
|---|---|---|
| 本机去重和清洗文本 | [原工具](../examples/text-tool.json) | 万行、撤销、复制与 TXT |
| 给相册做封面或明信片 | [图片工具](../examples/tool-image.json) | 照片留在本机，实时预览，导出图片或打印 |
| 制作后跨设备打开、留言、撤销 | [轻量 App](../examples/app-invitation.json) | 本机 SQLite，另附 Cloudflare Worker 与 D1 入口 |
| 需要账号、订阅与退款 | [SaaS](../examples/saas-app.json) | 现有 A7s Commerce 流程 |

## 运行

```sh
pnpm create:site --config examples/app-invitation.json --target ../event-demo --plan
pnpm create:site --config examples/app-invitation.json --target ../event-demo
cd ../event-demo
pnpm install --frozen-lockfile
pnpm verify:local
pnpm preview
```

将配置换成 `examples/tool-image.json`，换用空目录，即可生成本机图片工具。邀请函支持定时、留言和本机历史，开关在配置的 `app` 下。执行 `pnpm preview` 才会启动本机接口。生成后阅读 [App 运行说明](../templates/app/docs/app.md)。制作时不发请求。只有明确建链才保存。用不同会话检查读写权限。请勿用真实私人资料测试。

## 新业务接入

1. 在生成前设置 `tool.profile` 为 `image` 或 `custom`。`custom` 从图片工作台起步，允许自定义任务判定。生成后修改 `site.config.json` 下的 `studio`。编辑样例入口和画布见 `src/main.tsx`、`src/Studio.tsx`、`src/art.ts`。
2. `pages` 包含 1 至 12 个有独立任务的页面。slug 只用小写英文、数字和连接号。每项填写 title、description、sample、detail 和 format。支持 portrait、square、landscape。公共页生成 HTML、导航、站点地图及 llms.txt。收件凭证放在片段里，`/open/` 不收录。
3. 图片导出名支持 png、jpg、jpeg、webp。打印 PDF 使用浏览器打印功能。另做业务时替换交互、静态文案、交付函数和相应断言。不能仅改文件后缀伪装新格式。
4. `task.selector` 标出首个任务控件，`task.contrast` 指定四个可见元素，`task.checks` 列出必须成功的断言。`tests/primary.mjs` 导出 `exercise({page,width,url,root,browser})`。函数返回命名布尔结果。仅运行可信站点脚本。自动验收只存布尔断言，不保存用户正文。
5. `image` 固定要求 edited、exported、reset。`app` 固定要求 created、isolated、opened、revoked。无论站型都保留六种视口、390 和 1440 双任务、无异常、可见按钮和指纹校验。原文本模板继续使用万行检查。人工评价独立记录。
6. `events` 将动作映射到 `product_` 开头的短事件名。生产统计须另配同意管理和独立统计服务，将相同名单作为逗号分隔的 `PRODUCT_EVENTS` 提供给统计 Worker。例子中的 shared 仅表示复制链接成功。opened 只表示成功读取。事件次数不等于用户人数、实际参加或实付。不得上传文本、链接、密钥或文件。

独立站可先执行 `pnpm verify:local`，再回到母工程执行 `pnpm ui:score --target ../event-demo`。站主修改测试后报告会过期。使用 `sites:ready` 登记时必须重建并重新运行。参见[维护指南](maintenance.md)及[发布检查](../templates/shared/docs/deployment.md)。
