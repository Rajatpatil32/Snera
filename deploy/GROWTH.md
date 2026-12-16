# SNERA Growth Command Center

## Start here

Growth lives inside the existing admin at `/admin/growth`. It uses the store's Express API, React app, admin accounts and MongoDB. No additional service or subscription is required for the rules and reports.

**A merge to main starts the live release.** Review the branch and test on an isolated database first. Keep production credentials out of staging. Back up MongoDB and the server environment before activation. The release alone leaves Growth off.

After an approved release, open the server settings as root.

```sh
sudoedit /root/snera-production.env
```

Add these lines once. Replace `admin` with the exact existing SNERA login that should be allowed to approve tasks.

```dotenv
GROWTH_ENABLED=true
GROWTH_ADMIN_IDS=admin
GROWTH_SITE_CHECKS=true
GROWTH_TRACKING_ENABLED=false
GROWTH_OPENAI_ENABLED=false
GROWTH_INSTAGRAM_ENABLED=false
GROWTH_SEO_ENABLED=false
```

Apply the settings.

```sh
systemctl restart snera-api
systemctl is-active snera-api
curl -fsS --retry 5 --retry-connrefused --retry-delay 2 https://api.snera.in/api/health
```

1. Sign in and open **Admin → Growth**. Wait for the first audit. Select **Agents** to see which services are configured. A configured connection still needs a successful data pull.
2. Check **Overview** against actual receipts. Look for unverified payments and failed checks before accepting the baseline.
3. Open **Tasks** and review evidence for the highest priority items. Use **Calendar** for captions, photos and Reel scripts. Use **Search & market** to inspect evidence.
4. For manual work, approve first. Do the work only with appropriate permission and mark it complete afterwards. Approval alone never sends a customer message. External outreach, community posting and recording Reels remain manual.
5. Check the next reports. Compare paid orders, first-time buyers and refunds before repeating a campaign. The worker compares the seven days before and after completion. The comparison cannot prove causation.

## What counts

- The goal is 50 verified orders over available history. A second order from the same buyer can count again. Unique and repeat buyer counts are estimates from matching guest checkout email or phone. They are shown separately.
- The service uses a separate ledger. A store payment flag, cart, click or signature callback alone never qualifies. A live Razorpay capture must match the SNERA order, INR total and payment identifiers. The gateway record's creation time sets the reporting date. Reconciliation reads up to 20 recent and historical orders per audit. History can take several runs.
- For COD or WhatsApp, open **Tasks → Add offline receipt**. Submit the order ID, exact collected amount, time and an opaque receipt reference. Check the original payment proof before approving. The same authorised operator can submit and approve. Use a second reviewer where available. Never enter bank details, email or phone in a reference.
- Cancelled orders, full refunds and mismatched receipts are excluded. Net receipts include shipping and deduct recorded refunds. Product revenue excludes shipping and prorates partial refunds. Neither is profit. Growth does not change fulfilment or payment status. Resolve discrepancies in the order and payment systems.
- Reports show rolling 7-day, 30-day and lifetime windows, plus the preceding week. Snapshots expire after 400 days. Opted-in sessions are a sample. Missing attribution stays unknown. A cart is considered abandoned after a day of inactivity without a linked order. Unverified observations cannot add revenue.

## Optional settings

Use the same private environment file and restart the API after changing it. Do not paste secrets into chat, frontend settings or Git. Keep integrations off until their owners authorise access.

| Need | Settings and checks |
| --- | --- |
| Additional users | Comma-separate exact logins in `GROWTH_ADMIN_IDS`. Use `GROWTH_VIEWER_IDS` for read-only access. Reviewers can approve payments and any enabled publishers. |
| Visitor and checkout data | After reviewing the consent notice, enable `GROWTH_TRACKING_ENABLED=true`. Check both accept and decline on a new browser profile. Opt out on the privacy page. DNT and GPC suppress measurement. MongoDB expires events after 90 days. Active audits remove older order links. Historical session data cannot be reconstructed. |
| Razorpay | Existing live `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` enable read-only reconciliation. For faster updates add `RAZORPAY_ACCOUNT_ID` and a separate `RAZORPAY_WEBHOOK_SECRET`. Configure the live endpoint `https://api.snera.in/api/growth/razorpay` for `payment.captured`, `order.paid` and `refund.processed`. An audit refreshes the dashboard after ledger changes. |
| Google | Grant a dedicated service account read access. Load its private JSON with systemd as `growth-google.json` or supply its absolute, service-readable path in `GROWTH_GOOGLE_CREDENTIALS`. Set `GROWTH_GSC_SITE=sc-domain:snera.in` and/or numeric `GROWTH_GA4_PROPERTY_ID`. Enable the corresponding Google APIs. GA4 needs an existing source of events. Never combine GA4 and internal session totals. |
| Competitors | `GROWTH_COMPETITOR_URLS` accepts a JSON array of up to five permitted HTTPS product URLs on distinct public hosts. Use canonical paths without queries or redirects. Robots rules, unsupported URLs or missing structured offers can prevent a price check. Verify the variant, currency, delivery and terms manually. Leads are research suggestions. |
| Acquisition cost | `GROWTH_COSTS_JSON` takes an object with ISO timestamps `since` and `through` and a `costs` array of entries containing ISO `at` and integer `paise`. Only attest to a fully covered period. An empty list certifies no costs in that period. CAC needs spend coverage and identifiable first-time buyers. |
| AI assistance | Leave off for a ₹0 budget. Requires both `GROWTH_OPENAI_ENABLED=true` and `GROWTH_OPENAI_ALLOW_SPEND=true`, plus `OPENAI_API_KEY` and `GROWTH_OPENAI_MODEL` supporting structured Responses. Each eligible audit can make one billable request. Set a provider spending limit before use. Only a generic product category, objective and predefined business signals are sent. The model drafts copy and selects review ideas. It cannot approve, publish or alter numbers. |

## Publishing controls

- Instagram photo publishing requires a permitted professional account, `GROWTH_INSTAGRAM_ENABLED=true`, `GROWTH_INSTAGRAM_ID`, `GROWTH_INSTAGRAM_TOKEN` and a supported `GROWTH_INSTAGRAM_VERSION` in vNN.0 format. Use Instagram Login with basic and content publishing access. Check the account, exact photo and caption before approval. JPEG is supported. On the VPS only, `GROWTH_INSTAGRAM_CONVERT_LOCAL=true` permits temporary padded JPEG conversion from the store's WebP or PNG images. A crash can leave a temporary image. Inspect the task's private rollback record before cleaning up.
- SEO automation needs `GROWTH_SEO_ENABLED=true` and an approved HTTPS `GROWTH_REBUILD_HOOK_URL`. The Git release timer alone does not rebuild on metadata changes. Leave SEO manual until a rebuild hook is installed and tested. See the allowlist in `backend/services/growth/publish.js`. Only the reviewed product's meta title and description can change. The worker checks the product version and attempts to verify the rebuilt page. To undo, compare the current values with the approved change, restore the saved `growthtasks.rollback.previous` values in the product editor and rebuild.
- Check the destination for any **uncertain** task. Interrupted writes are never automatically sent a second time. Reject pending or approved tasks before changing a publishing account. A worker rechecks permissions, target and approved content before processing. No approval can grant ongoing publishing rights.

## Operations and tests

The API polls MongoDB every minute. The first audit runs at startup when due, then every 24 hours. A lease prevents concurrent audits. Manual runs have a ten-minute cooldown. A failed audit preserves the previous report and backs off. The initial implementation caps active product scans at 2,000. Extend batching before exceeding that limit.

Set `GROWTH_WORKER_DISABLED=true` and restart to pause scheduled jobs and new approvals. This leaves configured event and webhook intake running. To disable all Growth routes and data collection, set `GROWTH_ENABLED=false` and restart. Disable any registered webhook separately. Retain financial records. If leaving the worker disabled permanently, arrange removal of any remaining `growthSession` links after 90 days.

From the repository root with Node 24 and dependencies installed in both apps, run the offline checks.

```sh
node --test tests/*.test.cjs
(cd frontend && CI=true npm test -- --watchAll=false --runInBand)
```

To include database tests, run a disposable MongoDB 7 server bound only to loopback on port 28947, then run the following. The tests use and drop isolated databases on that local instance.

```sh
SNERA_LOCAL_MONGO_TESTS=true node --test tests/*.test.cjs
```

Before enabling publication, verify an unauthorised user cannot access Growth, a viewer cannot approve, a cancelled order is excluded and repeated payment evidence counts once. Test integrations in isolated accounts. Never use customer orders for a test.
