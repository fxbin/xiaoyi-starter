# XiaoYi 界面设计规范

Gemini、Codex 和 Claude 共用这份入口。先读站点规则和 site.config.json。选一个用户任务，写清输入、第一步、可见成果和失败后的返回路径。确认是空站还是已有产品，尊重已有品牌和用户数据。只改当前任务需要的界面。

## 选择与实现

在 [ui-patterns.json](ui-patterns.json) 按 template 和 query 找最近的真实例子。核实 requires 与本站开关。source 相对生成站根目录。只看一个完整场景和对应源码。example 是 Playwright 操作片段。查看 states、avoid 和 verify 后再写代码。找不到合适任务时先给一个小样，不套最近的无关页面。

| 设计选择 | 约定 |
|---|---|
| 版式 | 目录突出候选，阅读页突出搜索和正文，工具优先可编辑区，报价页同时呈现金额和单位。图片不能是唯一信息。 |
| 主题 | 静态站用 theme.direction 设密度与排版，preset 设基础色与字体，mode 设明暗。SaaS 产品页读 src/product-home.json 的 direction。账户沿用上游。 |
| 字与色 | 静态站用 --xy-title、--xy-action、--xy-on、--xy-dim、--xy-rule。SaaS 在 .xy-product 内用 --ink、--leaf、--sheet、--deep。保留状态色。正文纯色对比度至少 4.5，24px 以上大字至少 3。 |
| 控件 | 使用原生链接、按钮、表单标签和已有组件。切换项暴露 aria-pressed 或 aria-current。主操作触控区目标 44px。焦点可见，减少动画时保留反馈。 |
| 状态 | 分开加载、空结果、错误、成功和撤销。显示禁用原因。不要把试用、模拟付款或假数据当作生产状态。 |
| 验收 | 用短文本、长文本和空白输入各走一次。390 与 1440 分别走键盘与触控流程。对照截图检查重叠、窄屏换行和深色对比度。 |

静态站构建后运行 pnpm ux:check。SaaS 从母工程运行 pnpm ux:check --target 站点路径 --origin 本机地址。更换业务时同步替换任务与选择器。交付时列明通过、未测和风险。截图只使用虚构数据，避免令牌、用户输入和商户凭证。模板没有引入 Astryx 运行依赖。
