# SNERA Digital Invitations production rollout

This module must use the same existing SNERA MongoDB URI and Razorpay merchant account. It runs as a separate API service and a limited-concurrency render worker so long FFmpeg jobs do not block the store. No separate DB is created. The installation loads /root/snera-production.env via the existing systemd credential format; invitation-only settings live in /etc/snera-invitations.env. Never put credentials in GitHub or chat.

## Prerequisites

The installer prefers a dedicated root-owned Node.js distribution at /opt/snera-node24/bin/node with npm alongside it. If absent, it checks the existing store runtime. Keep the store runtime unchanged. On small servers, monitor available memory and worker memory during a full render before enabling sales.

- Node.js >=22, FFmpeg with libx264 + AAC, ffprobe, Linux fontconfig and Noto fonts for Indian scripts. Ubuntu: install ffmpeg fonts-noto-core via the operator's package manager.
- Existing SNERA MongoDB URI: review the exact existing database name and set INVITES_EXPECTED_DB_NAME in /etc/snera-invitations.env to that name. The backend does not select a different database.
- Existing Razorpay merchant account. Keep checkout disabled until sandbox validation and digital product refund/terms are approved. Configure auto capture, dedicate a webhook URL /invitations/api/webhooks/razorpay with a distinct secret; event types payment.captured, refund.processed, subscription.charged, subscription.activated, subscription.authenticated, subscription.pending, subscription.halted, subscription.cancelled, subscription.completed, subscription.paused, subscription.resumed, subscription.updated. The same merchant can receive physical orders; unrelated gateway events are ignored.
- Optional recurring plans: create four plans in Razorpay Dashboard matching the configured INR amounts and billing intervals, then set the corresponding INVITES_RAZORPAY_PLAN_* IDs. Plans with no ID are not sold. IDs/prices must match the server's configured amount and duration. Confirm the prices with the business owner.
- SMTP reset emails are optional; set invitation SMTP configuration, then test delivery. Password-reset feature is unavailable when SMTP is not configured.

## Deployment sequence

1. Review and merge the SNERA PR. Deploy the existing storefront and backend changes using the established SNERA release/rebuild process, including the digital-product guard and product detail link. Do not expose the product yet.
2. On the VPS, set INVITES_EXPECTED_DB_NAME in /etc/snera-invitations.env using the exact database name already used by SNERA. A first install with no settings file creates a disabled configuration and exits before switching services. Run the installer from the merged repository root after configuration.

    sudo bash invitations/deploy/install.sh

   The installer checks the environment, runs tests, and starts a dedicated loopback service and worker. It does not overwrite the established SNERA services or nginx configuration.
3. Add the exact locations from invitations/deploy/snera-invitations.nginx.conf inside the existing HTTPS snera.in server block, then run:

    sudo nginx -t && sudo systemctl reload nginx
    curl -fsS https://snera.in/invitations/api/health
    curl -fsS https://snera.in/invitations/api/templates

4. Populate the SNERA product and collection as inactive. Use the systemd credential location to avoid copying or printing any existing SNERA keys:

    sudo systemd-run --wait --pipe --collect --property=User=snera --property=Group=snera --property=WorkingDirectory=/var/www/snera/invitations --property=LoadCredential=production.env:/root/snera-production.env --property=EnvironmentFile=/etc/snera-invitations.env /usr/bin/env node server/link-store-product.js

   If Node is not on PATH, substitute the exact Node path from systemctl show -p ExecStart snera-invitations-api.service.
5. Validate in Razorpay Test mode without altering SNERA store key configuration. Use an invite-only override in /etc/snera-invitations.env for test keys, dedicated webhook secret, exact public origin and checked plan IDs. Restart only the invitation services. Verify a captured test payment (not merely authorized), wrong amount rejection, refund, webhooks, subscription renewal, cancellation, and final private MP4 download. Test from mobile; inspect logs with journalctl -u snera-invitations-api -u snera-invitations-worker.
6. Configure approved live invitation checkout settings using the merchant's existing keys, separate webhook secret and live plan IDs. Never issue a live charge merely to verify deployment. Confirm checkout is enabled only after documented staging success:

    sudo systemctl restart snera-invitations-api snera-invitations-worker
    curl -fsS https://snera.in/invitations/api/health

7. Verify the SNERA digital detail route shows Customize invitation, not Add to Cart. Activate product/collection by rerunning the seed command in step 4 with --activate --confirm-storefront-ready after the script name. Regenerate storefront catalog/SEO cache using usual SNERA release process.
   - Product: https://snera.in/product/personalized-video-invitation
   - Studio: https://snera.in/invitations/
   - Admin: https://snera.in/invitations/#admin
8. Monitor active render queue and failed jobs. Admin users may retry a failed paid render; refunds are managed through Razorpay dashboard with signed refund webhooks revoking downloads. Enable backups for MongoDB and /var/lib/snera-invitations/renders. Confirm disk capacity and customer support/refund policies before opening public sales.

## Rollback

Deactivate only the invitation product and collection using the SNERA admin; do not drop invitation collections. Set INVITES_CHECKOUT_ENABLED=false and restart invite services. Stop/revert the invitation service release if necessary using the timestamped installer backup, and remove the added Nginx locations after checking config. Keep existing paid orders, subscription data and render files intact. Physical-product checkout remains unaffected.
