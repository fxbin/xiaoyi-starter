# 官网静态发布与验收

## 当前生产站

[官网](https://xiaoyi-starter.vercel.app/) 使用静态托管。团队 fxbin，项目 xiaoyi-starter。本站与开源母工程分开发布。本站未绑定 Git 自动部署。在 website/ 内运行本站命令。仓库 CI 仅检查构建和暂存目录。仅在获得生产发布授权后运行下列步骤。

1. 在官网根目录运行 `pnpm verify:local`、`pnpm build:live` 和 `pnpm deploy:check:live`。首次启用 IndexNow 时先执行 `pnpm indexnow:init`。保留既有验证文件。
2. 生成独立上传目录。仅包含 dist-live 的公开文件、许可和 Vercel 配置。排除 .vite 和 Cloudflare 的 _headers。Vercel 配置保留尾斜杠、全站安全头和指纹资源缓存策略。

```sh
stage="$(mktemp -d)/release"
node scripts/stage-vercel.mjs "$stage"
(
  set -e
  cd "$stage"
  vercel link --scope fxbin --project xiaoyi-starter --yes
  node -e "const fs=require('node:fs');if(require('./.vercel/project.json').projectName!=='xiaoyi-starter')process.exit(1);fs.rmSync('.env.local',{force:true})"
  vercel deploy --prod --scope fxbin --yes
)
```

3. 在官网根目录运行 `pnpm verify:live`，并核对匿名访问中文主页、八语菜单、示例下载及规范链接。执行 `pnpm seo:indexnow --dry-run` 核对域名和网址。首次发布提交 `pnpm seo:indexnow`，日常更新指定 `--urls`。通知失败单独重试，不回滚健康版本。
4. 若需回滚，在 Vercel 项目的 Deployments 中确认上一版生产部署和目标域名，按授权切回并重跑验收。不要给预览地址提交收录。
