# Security policy

Security fixes target the current `main` branch. Generated sites are independent copies. Review changes and test them locally before updating a deployed site.

## Report a vulnerability privately

Use [Report a vulnerability](https://github.com/fxbin/xiaoyi-starter/security/advisories/new) when available. If that option is unavailable, use the contact email on the [maintainer’s GitHub profile](https://github.com/fxbin) to request a private channel. Send only a brief description in the first message. Keep sensitive details out of public issues, pull requests and build logs.

Include the affected commit, template, prerequisites, expected behavior and impact. Provide a minimal reproduction using synthetic data in a local test project. Remove credentials, personal paths, customer details and payment identifiers. Test only systems you own or have permission to test.

## If a secret was exposed

Revoke or rotate it at the provider immediately. Review access logs and update affected deployments. Coordinate cleanup of Git history, clones, logs and artifacts privately. Deleting a file does not revoke a credential.

## Updating generated sites

For static sites, inspect `pnpm sync:plan --target ../my-site` from the generator repository. For SaaS, review the [Commerce upgrade steps](templates/saas-overlay/docs/xiaoyi-saas-guide.md) and the overlay separately. Retest the affected flow using a local preview before release.
