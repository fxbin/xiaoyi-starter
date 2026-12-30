# Contributing to XiaoYi Starter

Start with a user task and the smallest example that reproduces it. For security issues, use [private reporting](SECURITY.md).

## Set up a local checkout

Use Git, Node.js 24+, pnpm 10+ and Chrome for browser checks. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm test
```

## Exercise the change

Choose a JSON file from [examples](examples). Use a fresh directory outside the repository. For a multilingual tool, run

```sh
pnpm create:site --config examples/tool-i18n.json --target ../review-tool --plan
pnpm create:site --config examples/tool-i18n.json --target ../review-tool
cd ../review-tool
pnpm install --frozen-lockfile
pnpm verify:local
```

For UI changes, check the main task on both mobile and desktop. Use synthetic data in screenshots. For SaaS changes, follow the [Commerce guide](templates/saas-overlay/docs/xiaoyi-saas-guide.md). Keep upstream migrations and the A7s manifest intact. Use mock transactions only.

## Official website

The [official website](website/) is maintained in this repository. Run its commands from `website/` using its own lockfile. See [local checks](website/README.md#run-locally). Keep temporary generated sites outside the repository. CI builds and checks the website without deploying it.

## Before opening a pull request

- Describe the problem, expected behavior, test commands and remaining gaps. Add a regression test for a bug fix.
- Keep template-specific behavior in its own template. Update the relevant module map, local guides and all eight root README files when their instructions change. Keep the CLI commands identical and point each README to the matching language on the website. Use the live demo in place of UI screenshots.
- Check the staged diff. Exclude credentials, local reports, real customer data and generated projects. Directory imports become site content.
- Keep copyright notices and document new dependencies, asset sources and licenses in [third-party notices](THIRD_PARTY_NOTICES.md). Submit only work you have the right to share under the applicable license.

CI checks the Git history and current files, runs lint and tests, then builds the directory, Wiki and multilingual tool examples. For a full checkout with Gitleaks 8.30.1 installed, reproduce the history checks with

```sh
node scripts/check-public.mjs
gitleaks git --log-opts="--all --full-history" --redact=100 .
```

Use a clean checkout for `gitleaks dir --redact=100 .` so the scan covers the same files as CI.
