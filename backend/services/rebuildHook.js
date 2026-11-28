/**
 * rebuildHook.js — optional "rebuild the storefront" webhook.
 *
 * The storefront's per-product HTML (title, meta, JSON-LD, crawlable content) is generated at
 * frontend build time by `npm run build` → scripts/prerender.js. When products change, call
 * triggerRebuild() to ping a deploy hook (GitHub Actions workflow_dispatch proxy, Netlify/Vercel
 * build hook, your own CI endpoint …) so the static pages are regenerated.
 *
 *   PRERENDER_REBUILD_HOOK_URL     POST target. Unset = feature is OFF (no-op).
 *   PRERENDER_REBUILD_DEBOUNCE_MS  Coalesce bursts of edits into one rebuild (default 120000).
 *
 * Never throws and never blocks the admin request.
 */
const axios = require('axios');

let timer = null;

function triggerRebuild(reason = 'product-change') {
  const url = process.env.PRERENDER_REBUILD_HOOK_URL;
  if (!url) return;
  const delay = Number(process.env.PRERENDER_REBUILD_DEBOUNCE_MS);
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    timer = null;
    try {
      await axios.post(url, { reason, at: new Date().toISOString() }, { timeout: 15000 });
      console.log(`[rebuild-hook] triggered (${reason})`);
    } catch (err) {
      console.warn(`[rebuild-hook] failed: ${err.message}`);
    }
  }, Number.isFinite(delay) && delay >= 0 ? delay : 120000);
  if (timer.unref) timer.unref();
}

module.exports = { triggerRebuild };