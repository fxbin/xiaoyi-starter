# 从用户任务决定首屏

先读[设计规范](ui-system.md)和[任务示例](ui-patterns.json)。先写一句可观察的完成条件。用一份真实的典型输入和一份最差输入设计布局。用户应在第一个视口看到可操作的入口。品牌口号不能盖住输入框、搜索框或产品演示。

## 选设计方向

在 site.config.json 的 theme 中设置 direction。preset 或 designSlug 决定主题，direction 控制标题、卡片、信息密度和留白。切换后重新构建。预设选择不会替代业务设计。

| direction | 适合的任务 | 落地与检查 |
|---|---|---|
| utility | 整理、转换、导出 | 手机单栏，结果计数常显。长明细分页。先展示成果，再解释过程。 |
| editorial | 阅读和查阅 | 衬线标题、短行正文、分节细线。用长标题、代码块和窄屏验证。 |
| gallery | 发现和选择 | 大标题配辅助说明，类别色签与文字并用。提供紧凑列表。 |
| professional | 审核、工作台 | 收紧圆角，先给可复核的数字与主操作。 |
| playful | 节庆和轻娱乐 | 强边界与字重，保留一个主要动作。避免让动效成为入口。 |
| premium | 付费成果展示 | 大留白和居中标题。用具体样张解释价格。 |

布局仍取决于模板。切换方向不改变业务流程。工具输入、导航目录、长文阅读各有独立结构。品牌色需检查明暗对比。只使用有权发布的资产。设计复查时同时看空状态、完成、失败和恢复，不能只看首页。

## 本地验收

安装 Chrome。在新静态站执行 pnpm verify:local。也可分步执行 pnpm build、pnpm launch:check、pnpm ux:check。预览构建生成 docs/internal/ux/build.json。修改源码、配置或产物后重建并重新验收。后者使用开发依赖 Playwright，默认选 Chrome。已安装对应 Chromium 时可设 XY_BROWSER=chromium。报告在 docs/internal/ux。六档宽度查横向溢出、主标题、首个任务位置和无名称按钮。390 与 1440 另验示例实际操作。换业务后改 scripts/ux-check.mjs 的任务选择器和断言。用户渲染输入和下载文件不要放进截图。

确认画面后执行 pnpm ux:check --baseline，再次执行 pnpm ux:check 逐文件比对。固定操作系统、浏览器和字体，避免跨环境像素差异。不要用更新基线掩盖失败。截图检查不等同于完整的无障碍、实机或线上性能评估。另用键盘检查焦点和返回路径。用 pnpm budget:check 检查首页依赖闭包。动态脚本、广告及真实网络耗时单独测。

## 可选同意管理

不开广告或统计时不需要此步骤。开启任一功能时，在站点 integrations/consent.js 中对接自己的同意管理平台。生产构建复制到 /consent.js。不要把供应商脚本提前放进公共 HTML。下方示意中的 cmp 由站点提供，需替换成实际接口。

```js
window.xiaoyiConsent.connect({
  openPreferences: () => cmp.openSettings(),
  subscribe(update) {
    const read = () => update({
      metrics: cmp.analyticsAllowed() === true,
      ads: cmp.publisherAllowed() === true,
    })
    cmp.onConsentChanged(read)
    read()
  },
})
```

先持久化拒绝，再通知桥接脚本。两项许可分别判断。撤回广告时页面重载。上线前用真实平台测试拒绝、授权、撤回和再次访问。脚本存在性检查不能证明授权有效。预览站不加载该适配器。

## 可选第一方计数

配置顶层 `"metrics":{"enabled":true,"revision":"release-001"}`。默认关闭。仅正式站按同意状态加载 outcomes.js。为 /api/outcomes 和 /api/outcomes/health 单独绑定 scripts/outcome-worker.mjs。独立统计库名为 METRICS，用 scripts/metrics.sql 初始化。设置 SITE_ORIGIN 为 HTTPS 源，CHANNEL 为 production，REVISION 与站点版本一致。付费站将此路径优先路由到统计服务，/api/pass 和 /api/webhooks 仍由支付 Worker 提供。

统计只接收固定事件名。同一页同一动作最多一次。预览、自动化浏览器、test_traffic=1 不进入生产计数。收到许可前发生的动作不补报。计数包含页面、工具开始、复制或导出、来源点击、发起购买、文章反馈、搜索失败和前端异常。计数不能代表去重用户或实际收入。公网计数可被伪造，按站配置限流。实际付款与退款须按商户回调和订单核对。

```sql
SELECT day,revision,event,total FROM outcomes ORDER BY day DESC,revision,event;
```

公开站在获准发布后执行 pnpm verify:live。它核对首页、索引文件、已启用的服务和脚本，失败返回非零。另行验收真实支付、回调、领取、退款及广告填充。

## 创作页面验收

创作站配置 `studio.task` 的主控件、四个对比度选择器和必过断言。在 `tests/primary.mjs` 维护站点任务。仅运行可信项目。六档布局及任务结果由母工程和生成站共用同一份验收规则。产品统计须在客户端和服务端分别列出允许的事件名。禁止上报文件、姓名、作品链接、密钥或其他用户输入。
