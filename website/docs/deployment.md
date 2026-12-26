# 官网的 Vercel 自动部署

[生产站](https://xiaoyi-starter.vercel.app/) 对应 Vercel 团队 fxbin 的 xiaoyi-starter 项目。源码为 GitHub 仓库 fxbin/xiaoyi-starter 下的 website/。生产分支为 main。项目根目录、安装、构建和输出设置应与 [vercel.json](../vercel.json) 一致。

## 构建与隔离

- 官网从 Lite v0.14.0 生成。保留 starter.json 和 package.json 的生成来源。package.json 的 version 指向官网当前推荐的版本。
- GitHub CI 在仓库内检查站点，Vercel 使用官网自己的依赖和锁文件构建。两者独立运行。不要向公开仓库写入部署凭证。
- 正式站运行 `npm run vercel:build`。脚本要求生产环境、main 分支及完整提交号。构建和检查通过后仅发布 release/public/。revision.txt 记录这次构建的提交号。
- 预览构建强制 noindex，移除 IndexNow 验证文件和生产提交号。生产站保留根目录唯一的验证文件，更新站点时复用原值。
- 发布新版本时，同步更新六份样例、下载来源、教程与版本号。用 `pnpm verify:local` 和 `pnpm build:live && pnpm deploy:check:live` 检查页面和链接。

## 自动核验

[上线核验](../../.github/workflows/website-indexnow.yml) 只响应原仓库 main 的 website/ 改动。它等待官网返回本次提交号，检查首页、站点地图、robots 和 IndexNow 验证文件，再预演并通知 IndexNow。网址导入抽检和通知失败只告警。推送成功后无需重复手动提交。

## 手动核验与回滚

核对 Vercel 的正式域名，确认 revision.txt 与拟发布的提交一致。在官网目录执行 `pnpm verify:live`。检查中文和英文入口、语言切换、版本与配置下载。首次上线或全站改版先运行 `pnpm seo:indexnow --dry-run` 核对站点地图，再运行 `pnpm seo:indexnow`。局部更新使用 `--urls` 指定路径。通知失败单独重试。

如需回滚，先在项目 Deployments 中核对上一份已验收的生产部署和正式域名。按授权回滚并重新验证线上页面。恢复自动分配域名前，核对后续要发布的提交。
