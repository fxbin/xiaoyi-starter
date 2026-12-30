# scripts/lib/
> L2 | Parent: ../AGENTS.md

- a7s-saas.mjs 登记初始基线，校验 A7s 源码、区分基础内核、账户和 Commerce，并叠加站内配置。
- capabilities.mjs 展开预设和传递依赖。记录声明来源，拒绝未知能力与冲突。
- assemble.mjs 编译选配文件格式，生成服务、能力清单与独立验收命令。
- commerce.mjs 校验支付能力组合，按锁定源码锚点接入新站，模拟测试区分匿名与账户买家。
- config-schema.mjs 限制 Wiki 行业选项为 game 或 farm。核验配置、JSON 和 CLI 覆盖项。
- constants.mjs 固定上游版本、目录与静态站验收入口。
- favicon.mjs 复用静态模板的品牌图生成函数。
- generator.mjs 校验建站目录和数据参数，分发模板与选配后端，生成预览指引和文件基线。
- install-source.mjs 根据现有配置给出镜像建议。
- node-version-guard.mjs 复用 Node 版本检查。
- skills-loader.mjs 导入条目、精选标记、标签、译文和专题。默认使用六条示例。
- releases.mjs 从官方发布与标签核对提交，分类文件差异。
- rehearsal.mjs 在隔离目录核对旧站升级和新站叠加路径集合。
- sites.mjs 接管外部项目，接续或归档原型，校验证据并统计四类改动、交付耗时与站点状态。
- weekly.mjs 将发布、站点分层改动与演练结果写入内部周报。
- sync.mjs 快进共享文件及 A7s 叠加层。能力清单和迁移保持人工复核。
- template-files.mjs 生成和同步时排除内部资料、凭证及数据库，标出商业模块与人工迁移。

- directory-import.mjs 限制网页读取目标和本机模型输入。
- directory-review.mjs 校验草稿和版本，批准才写站点数据。

- products.mjs 验证创作页、产物格式、任务断言和产品事件。

[PROTOCOL]: Update this header on change, then check AGENTS.md
