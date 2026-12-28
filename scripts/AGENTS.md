# scripts/
> L2 | Parent: ../AGENTS.md

- check-public.mjs 读取可达 Git 对象，拦截个人路径、私人邮箱和内部文件。
- ui.mjs 查询设计场景、核验报告指纹与自动分项并比对 Astryx 版本。
- create-site.mjs 说明目录数据默认值，解析建站参数并输出前端及可选后端清单。
- sync-site.mjs 区分差异预演与快进写入。
- maintain.mjs 解析发行检查、演练、站点登记、接管、接续、归档及叠加同步参数。
- lib/ 执行建站、配置校验与同步。
- locks/ 保存静态站首次安装的冻结依赖。
- tests/ 校验生成物及本地 HTTP 行为。

- directory-studio.mjs 按需启动 Lite 回环审核服务。
- studio/ 提供运营台页面和浏览器交互。

[PROTOCOL]: Update this header on change, then check AGENTS.md
