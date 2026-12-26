# scripts/lib/
> L2 | Parent: ../AGENTS.md

- a7s-saas.mjs 追加设计导航，校验 A7s 源码、编排 Commerce 并叠加配置。
- config-schema.mjs 限制 Wiki 行业选项为 game 或 farm。核验配置、JSON 和 CLI 覆盖项。
- constants.mjs 固定上游版本、模块及默认目录。
- favicon.mjs 复用静态模板的品牌图生成函数。
- generator.mjs 按行业隔离样稿和交互代码并写入设计导航，校验新站目录、路由模板、生成文件。
- install-source.mjs 根据现有配置给出镜像建议。
- node-version-guard.mjs 复用 Node 版本检查。
- skills-loader.mjs 读取技能卡片或通用资源，清除本机路径。
- releases.mjs 从官方发布与标签核对提交，分类文件差异。
- rehearsal.mjs 在隔离目录验证旧站升级和新站叠加。
- sites.mjs 从登记与本地清单生成站点状态和验收指标。
- weekly.mjs 将发布、站点与演练结果写入内部周报。
- sync.mjs 分别快进静态共享文件、商业模块或 SaaS 叠加文件。
- template-files.mjs 统一生成和同步的文件筛选，标出商业模块与人工迁移。

[PROTOCOL]: Update this header on change, then check AGENTS.md
