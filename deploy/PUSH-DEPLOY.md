# SNERA push-to-deploy

The production storefront and store API use the pinned VPS release controller in `deploy/snera.py`. Push reviewed application changes to `main` (prefer merging a tested pull request). The VPS polls this branch every two minutes, stages a build under the unprivileged site account, runs its release checks, and switches the live release only after successful staging. A failed activation restores the previous storefront and API.

## Verify a release

1. Copy the current commit SHA from GitHub's `main` branch.
2. Open https://api.snera.in/api/health. A healthy deployed release reports `status: ok` and the first 12 characters of its Git commit as `release`.
3. Allow for dependency installation and storefront build time. Check the storefront and affected routes after the SHAs match. A SHA mismatch is not a successful deployment; investigate before retrying.
4. No customer charge or order creation is needed for a deployment smoke check.

This mechanism covers the storefront, its admin, and the store API. Catalog updates made in the authenticated admin are data updates, not Git releases. The invitation API and rendering worker have their own deployment units and require separate verified release automation; a store API health response does not establish that those services were updated.

Production environment settings, uploaded media, database data, and deployment credentials remain outside Git. The installed root-owned release controller is intentionally pinned rather than automatically executed from the repository.

This documentation-only change does not edit application logic, pricing, payments, customer records, or the deployment controller. It can be used to verify that a push reaches the live store automatically.
