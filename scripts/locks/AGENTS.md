# scripts/locks/
> L2 | Parent: ../AGENTS.md

四个依赖锁均含 Playwright 1.62.0，仅供开发验收。这些文件由 pnpm 生成。勿手改。依赖变更后在外部临时目录生成对应站。
运行 pnpm install --lockfile-only --no-frozen-lockfile。
按下表复制 pnpm-lock.yaml，运行母工程测试和独立冻结安装。
Dodo 不增加 SDK，使用 plain。若 Wiki 依赖分化，拆出独立锁。

- lite-plain.yaml 固定 Lite 与 Wiki 基础依赖。
- lite-waffo.yaml 固定 Lite 与 Wiki 含 Waffo SDK 的依赖。
- tool-plain.yaml 固定 Tool 与 React 依赖。
- tool-waffo.yaml 固定 Tool 与 React、Waffo SDK 依赖。

[PROTOCOL]: Update this header on change, then check AGENTS.md
