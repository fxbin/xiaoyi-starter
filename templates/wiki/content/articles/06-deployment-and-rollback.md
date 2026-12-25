---
slug: deployment-and-rollback
title: Deployment and Rollback
section: Operations
sectionOrder: 3
order: 2
updated: 2026-12-25
summary: Ship static wiki releases to Cloudflare Workers Static Assets with IndexNow verification and simple rollback steps.
tags: [deployment, cloudflare, indexnow]
---

## Build and Verify Locally

Run the full verification sequence before shipping any knowledge base release:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm security:scan
pnpm build:live
pnpm budget:check
pnpm deploy:check:live
```

Confirm that the static bundle stays under the 35 KB gzip home closure budget and that `security:scan` reports zero high or medium findings.

## IndexNow Verification Workflow

Public production wikis receive a unique `<32-hex>.txt` verification key inside `public/`. After confirming the live site and key URL both return HTTP 200, run a dry run first:

```sh
pnpm verify:live -- --dry-run
pnpm seo:indexnow -- --from-dist --dry-run
```

Skip IndexNow submissions on preview, staging, or `noindex` environments.

## Fast Rollback

Because the entire wiki consists of immutable static artifacts generated from Git commits, roll back by redeploying the previous tagged commit or restoring the prior Worker deployment version. Double-check [[seo-and-geo-checklist]] after any rollback, or return to [[overview]].
