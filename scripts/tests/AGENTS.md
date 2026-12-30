# scripts/tests/
> L2 | Parent: ../AGENTS.md

- boundaries.test.mjs 验证冻结安装、输入冲突、目录隔离、首次预览与异常路径恢复。
- create-site.test.mjs 校验命令行精选标记、显式数据导入、许可下发、农场、游戏图鉴与普通知识库隔离、静态模板、主题、数据与可选套件。
- live-scripts.test.mjs 用本地 HTTP 服务模拟上线核对。
- maintenance.test.mjs 检查叠加集合、数据库目标、同步和改动归属。
- saas.test.mjs 用临时 Git 样本校验 SaaS 生成与叠加配置。

- capabilities.test.mjs 验证八项能力、零写入、关闭支付、服务隔离和任务卡验收。
- commerce.test.mjs 校验五类预演、策略冲突、迁移原文和组合站源码基线。
- commercial.test.mjs 校验广告与买断的选配边界。

- ui.test.mjs 校验双语任务检索、入口、失效指纹与专项任务扣分。
- operations.test.mjs 核对许可撤回和同源统计边界。

- directory.test.mjs 验证八语生成、专题、导入和审核边界。

- products.test.mjs 检查图片任务、App 生成、冻结安装和接管。
- release-gates.test.mjs 通过回环 HTTP 和本地 Git 检查版本、组合验收、构建中止与恢复。

[PROTOCOL]: Update this header on change, then check AGENTS.md
