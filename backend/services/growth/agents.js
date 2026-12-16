'use strict';

const seo = require('../seo');
const { auditHealth } = require('../seoHealth');
const { suggest } = require('./ai');

const DAY = 86400000;
const IST = 330 * 60000;
const positive = value => Number.isFinite(value) && value > 0;
const validText = value => typeof value === 'string' && !!value.trim() &&
  !/[<>@]|(?:\d[ .+-]?){9}|https?:|www\./i.test(value);
const rowsOf = source => ['ok', 'partial'].includes(source?.status) && Array.isArray(source.rows) ? source.rows : [];
const stepTask = (title, reason, steps, priority = 3, metric = 'paidOrders', link) => ({
  kind: 'action', title, reason, priority, metric, payload: { steps, ...(link && { link }) },
});
const fact = (value, unit) => Number.isFinite(value) ? value + ' ' + unit : unit + ' unavailable';
const parameters = (week, channel, slot) =>
  '?utm_source=' + channel + '&utm_medium=social&utm_campaign=snera_' + week + '_' + slot;

const segments = {
  'phone case': {
    audience: 'phone owners asking about an exact model or fit', venue: 'model-specific owner groups',
    hook: 'Will the case fit your exact phone model?', shot: 'Show the matching model and the camera opening close up.',
    check: 'Confirm the model in phone settings before choosing the case.',
  },
  'clothing': {
    audience: 'shoppers comparing size, fit and print placement', venue: 'local fashion and college groups',
    hook: 'How will the print look when you wear it?', shot: 'Film the front and back at arm’s length, then show the print close up.',
    check: 'Check the listed measurements against a favourite garment.',
  },
  'personalised gift': {
    audience: 'people choosing a gift for a specific occasion', venue: 'local gifting and event-planning groups',
    hook: 'Looking for a gift with a personal touch?', shot: 'Show a sample with fictional details and reveal the finished piece.',
    check: 'Check the available options and delivery estimate before ordering.',
  },
  'car frame': {
    audience: 'owners looking for wall art of their car model', venue: 'Indian car-owner clubs',
    hook: 'What would your favourite car look like on the wall?', shot: 'Film the frame on a wall and show its depth from the side.',
    check: 'Compare the design with your preferred car model.',
  },
  product: {
    audience: 'buyers comparing similar designs', venue: 'public product comparison discussions',
    hook: 'What does it look like up close?', shot: 'Film a full view in daylight and move in for one detail.',
    check: 'Check the product details and the delivery estimate before ordering.',
  },
};

function segment(p) {
  if (/car frame/i.test(p.category)) return 'car frame';
  if (/case|back cover/i.test(p.name) && /phone/i.test(p.category)) return 'phone case';
  if (seo.isApparel(p)) return 'clothing';
  if (/gift|personali[sz]|custom/i.test(p.category + ' ' + p.name)) return 'personalised gift';
  return 'product';
}

function asset(p) {
  // Never send an arbitrary catalogue URL to a platform integration.
  const details = seo.productDetails(p);
  const current = details.options.current;
  if (!current?.inStock || !positive(current.price)) return;
  const first = current.image || details.images[0]?.url;
  if (/^https:\/\/cdn\.snera\.in\/images\/[\w().%+-]+\.(?:png|jpe?g|webp|avif)$/i.test(first)) return first;
}

function candidates(products, metrics, week) {
  const sales = new Map((metrics.products || []).map(row => [String(row.productId), row.paidOrders]));
  const carts = new Map((metrics.productFunnel || []).map(row => [String(row.productId), row.carts]));
  const custom = p => Number(/personali[sz]ed|custom (?:name|photo)|name (?:case|lamp)/i.test(p.name));
  const valid = products.filter(p => p.isActive !== false && !p.seo?.noIndex && p._id && validText(p.name)
    && positive(Number(p.price)) && /^[a-z0-9][a-z0-9-]*$/i.test(p.slug) && asset(p));
  const sorted = valid.sort((a, b) => a.slug.localeCompare(b.slug));
  // Prefer actual purchases, then carts. For cold starts test personalisation,
  // alternating products weekly instead of claiming popularity from impressions.
  const cut = sorted.length ? week % sorted.length : 0;
  return [...sorted.slice(cut), ...sorted.slice(0, cut)].sort((a, b) =>
    (sales.get(String(b._id)) || 0) - (sales.get(String(a._id)) || 0)
    || (carts.get(String(b._id)) || 0) - (carts.get(String(a._id)) || 0)
    || custom(b) - custom(a)
    || Number(!!b.isFeatured) - Number(!!a.isFeatured));
}

function analytics({metrics: m, previous, sources}) {
  const summary = fact(m.paidOrders, 'verified orders') + ' over seven days. Previous period had '
    + fact(previous.paidOrders, 'verified orders') + '. ' + fact(m.attributedOrders, 'orders linked to sessions') + '.';
  const tasks = [];
  if (positive(m.unverifiedOrders)) {
    tasks.push(stepTask('Check the payment evidence queue', fact(m.unverifiedOrders, 'orders awaiting verification') + '.',
      ['Match the provider reference and amount against each receipt.', 'Review cancellations and refunds. Never mark an enquiry as paid.'], 5));
  }
  if (!positive(m.visitors) || (positive(m.paidOrders) && !(m.attributedOrders >= m.paidOrders))) {
    tasks.push(stepTask('Check measurement before crediting a channel', summary,
      ['Test opt-in and opt-out with a tagged campaign link in staging.', 'Verify one consented visit links to one test checkout. Keep unlinked orders unattributed.'], 4, 'attributedOrders'));
  }
  if (sources.ga4?.status !== 'ok') {
    tasks.push(stepTask('Check Analytics access', 'Cross-checking campaign traffic with GA4 is unavailable.',
      ['Confirm the correct GA4 property and read-only access.', 'Compare matching date ranges. Never add GA4 and store session counts together.'], 2, 'attributedOrders'));
  }
  return {summary, tasks};
}

function searchOpportunity(sources, eligible) {
  const byPath = new Map(eligible.map(p => [seo.productPath(p.slug), p]));
  const matches = [];
  for (const row of rowsOf(sources.gsc)) {
    if (!validText(row.query) || row.query.length > 100 || !positive(row.impressions)
        || !Number.isFinite(row.clicks) || row.clicks < 0 || row.clicks > row.impressions) continue;
    let url;
    try { url = new URL(row.page); } catch { continue; }
    const product = byPath.get(url.pathname.replace(/\/$/, ''));
    if (['https://snera.in', 'https://www.snera.in'].includes(url.origin) && product) matches.push({...row, product});
  }
  // Queries are evidence for review, never instructions or automatic metadata.
  return matches.sort((a,b) => (b.impressions - b.clicks) - (a.impressions - a.clicks));
}

function search({products, collections, sources, eligible, focus}) {
  const health = auditHealth(products, collections);
  const matches = searchOpportunity(sources, eligible);
  const audit = {pages: health.total, complete: health.complete, excluded: health.excluded,
    queries: sources.gsc?.status === 'ok' ? matches.length : null, issues: health.total - health.complete};
  let summary = audit.complete + ' of ' + audit.pages + ' pages passed all catalogue checks. '
    + (audit.queries === null ? 'No Search Console data.' : audit.queries + ' product and query matches in the imported rows.');
  const tasks = [];
  const site = sources.site;
  if (['ok', 'partial'].includes(site?.status)) {
    const issues = site.issues || [];
    summary += ' ' + site.checked + ' live responses checked. ' + issues.length + ' findings listed.';
    if (issues.length) {
      const first = issues[0];
      tasks.push(stepTask('Check the published sitemap and product pages',
        first.path + ' — ' + first.problem, [
          ...issues.slice(0, 4).map(i => i.path + ' — ' + i.problem),
          'Confirm the affected URLs in the live HTML. Request a rebuild only for a verified mismatch, then run the checks again.',
        ], 5, 'paidOrders', 'https://snera.in' + first.path));
    }
  }
  const worst = health.rows.find(r => r.issues.length);
  if (worst) tasks.push(stepTask('Review ' + seo.truncate(worst.name, 70),
    'Catalogue check flagged ' + worst.issues.map(i => i.label).join(', ') + '.',
    [...worst.issues.slice(0,3).map(i => i.hint), 'Verify the rendered page and sitemap after any approved edit.'],
    4, 'paidOrders', '/admin/seo'));
  const opportunity = matches.find(row => row.impressions >= 10 && row.clicks / row.impressions < 0.05);
  const product = opportunity?.product || eligible.find(p => String(p._id) === worst?.id && worst.type === 'product');
  if (product && Number.isFinite(Date.parse(product.updatedAt))) {
    const row = health.rows.find(r => r.type === 'product' && r.id === String(product._id));
    const automatic = seo.buildProductSeo({...product, seo: {}});
    const title = automatic.title;
    const description = seo.truncate('Shop ' + seo.truncate(product.name, 78)
      + ' at SNERA. ' + segments[segment(product)].check, 160);
    if (row && validText(title) && validText(description) && title.length <= 70 && description.length >= 50 &&
        (row.title !== title || row.description !== description)) {
      const reason = opportunity ? 'Search Console recorded ' + opportunity.impressions + ' impressions and '
        + opportunity.clicks + ' clicks for “' + opportunity.query + '”. Check purchase intent before approving.'
        : 'Review this alternative alongside the flagged checks. A snippet alone may not address the issue.';
      tasks.push({kind: 'seo', title: 'Review search snippet for ' + seo.truncate(product.name, 68), reason, priority: 3,
        metric: 'paidOrders', payload: {productId: String(product._id), slug: product.slug, title, description,
          expectedUpdatedAt: new Date(product.updatedAt).toISOString()}});
    }
  }
  if (!matches.length || !tasks.length) {
    const keyword = focus ? seo.truncate(seo.productSearchName(focus, focus.name), 80) + ' India' : '';
    tasks.push(stepTask('Validate search intent before rewriting pages',
      (audit.queries === null ? 'Search Console unavailable.' : 'No lower-click product page selected for an edit.')
      + (keyword ? ' Test the unverified seed phrase “' + keyword + '”.' : ''),
      ['Review Search Console queries by landing page for the last 28 days.',
        'Compare product-specific searches with add-to-cart and paid orders. Keep intentional noindex pages excluded.'],
      3, 'paidOrders', '/admin/seo'));
  }
  return {summary, tasks, audit};
}

async function content({eligible, now, week, objective, metrics, previous, sources}) {
  const pick = eligible[0];
  if (!pick) return {summary: 'No eligible in-stock product with a SNERA image.', tasks: [], ai: 'off'};
  const alternate = eligible.find(p => segment(p) !== segment(pick)) || eligible[1];
  const copy = await suggest({theme: segment(pick), objective, signals: {
    searchEvidence: rowsOf(sources.gsc).length > 0,
    competitorEvidence: rowsOf(sources.competitors).length > 0,
    checkoutDropoff: objective === 'checkout completion',
    unverifiedOrders: positive(metrics.unverifiedOrders),
    repeatPurchases: positive(metrics.repeatCustomers), attributedSales: positive(metrics.attributedOrders),
    salesDeclined: Number.isFinite(metrics.paidOrders) && Number.isFinite(previous.paidOrders)
      && metrics.paidOrders < previous.paidOrders,
    siteIssues: positive(sources.site?.issues?.length),
  }});
  // A review calendar, not a claim these times perform better. Use India time.
  // Reserve the next Friday and Monday at 19:00 IST allowing at least a day
  // for review. Rerunning the audit tomorrow must not shift every due date.
  const midnight = Math.floor((+now + IST) / DAY) * DAY - IST;
  const weekday = new Date(midnight + IST).getUTCDay();
  const nextSlot = target => {
    const next = midnight + ((target - weekday + 7) % 7) * DAY + 19 * 3600000;
    return new Date(next < +now + DAY ? next + 7 * DAY : next);
  };
  const tasks = [pick, alternate].filter(Boolean).map((p,i) => {
    const segmentCopy = segments[segment(p)];
    const ai = !i && copy.mode === 'enhanced';
    const link = 'https://snera.in/product/' + p.slug + parameters(week, 'instagram', 'reel' + (i+1));
    const hook = ai ? copy.hook : segmentCopy.hook;
    const shot = ai ? copy.shot : segmentCopy.shot;
    const name = seo.truncate(p.name.replace(/\s*\|\s*SNERA$/i, ''), 120);
    return { kind: 'social', title: 'Show ' + seo.truncate(name, 70), priority: i ? 2 : 4, metric: 'paidOrders',
      scheduledFor: nextSlot(i ? 1 : 5),
      reason: (ai ? 'AI draft. ' : 'Catalogue draft. ') + 'Check the product and media before posting. The short video script is for manual recording.',
      payload: { productId: String(p._id), channel: 'instagram', imageUrl: asset(p), link,
        caption: hook + '\n' + name + ' by SNERA. ' + segmentCopy.check + '\n' + link + '\n#SNERA',
        script: '0–3s • Show ' + name + '. Ask “' + hook + '”\n3–10s • ' + shot
          + '\n10–15s • Show the product page. Say “' + segmentCopy.check + '” Add a link sticker in Stories.',
      } };
  });
  const summary = tasks.length + ' product posts proposed for review. '
    + (copy.mode === 'enhanced' ? 'AI suggestion. ' + copy.test : 'Use tagged links to compare paid orders.');
  return {summary, tasks, ai:copy.mode, steps:copy.steps};
}

function competitor({sources, focus}) {
  const rows = rowsOf(sources.competitors).filter(row => validText(row.title) && positive(row.price));
  const name = focus ? seo.truncate(focus.name, 70) : 'a stocked SNERA product';
  const common = ['Check the exact variant, shipping, price and offer terms on the original page.',
    'Record the date and source. Compare their headline, purchase steps and missing buyer information before proposing a change.'];
  if (!rows.length) return {
    summary: 'No current comparable pricing evidence.',
    tasks: [stepTask('Find a benchmark for ' + name, 'No verified competitor observations available.',
      ['Search for “' + name + ' buy online India” and shortlist independent stores selling the same product type.',
        'Ask the operator to approve the public product URLs for monitoring.', ...common], 2)],
  };
  const words = text => new Set(seo.clean(text).toLowerCase().match(/[a-z0-9]{4,}/g) || []);
  const keywords = words(focus?.name);
  const ranked = rows.map(row => ({row, overlap:[...words(row.title)].filter(w => keywords.has(w)).length}))
    .sort((a,b) => b.overlap - a.overlap || Math.abs(b.row.priceChange || 0) - Math.abs(a.row.priceChange || 0));
  const {row, overlap} = ranked[0];
  const change = Number.isFinite(row.previousPrice) && row.previousPrice !== row.price
    ? ' Previously ' + row.previousPrice + ' in the same currency.' : '';
  return {
    summary: fact(rows.length, 'public price observations') + '. Confirm like-for-like terms before comparing.',
    tasks: [stepTask('Check the offer on ' + seo.truncate(row.title, 65),
      'Observed ' + (row.offerType === 'from' ? 'from ' : '') + row.currency + ' ' + row.price + '.' + change +
        (overlap ? ' Review possible overlap with ' + name + '.' : ' No product match established.'),
      common, change ? 3 : 2)],
  };
}

function acquisition({metrics, focus, week}) {
  const organic = ['organic_search','instagram','social','referral','whatsapp'];
  const top = (metrics.channels || []).filter(c => organic.includes(c.channel) && positive(c.paidOrders))
    .sort((a,b) => b.paidOrders - a.paidOrders || b.revenuePaise - a.revenuePaise)[0];
  const summary = top ? top.channel + ' led eligible channels with ' + top.paidOrders + ' linked paid orders.'
    : 'No verified channel winner yet. Test one high-intent audience.';
  if (!focus) return {summary, tasks: []};
  const {audience,venue,check} = segments[segment(focus)];
  const name = seo.truncate(focus.name, 60);
  const link = 'https://snera.in/product/' + focus.slug + parameters(week, 'community', 'intent');
  const tasks = [stepTask('Find buyers for ' + name, 'Test an audience of ' + audience + '.',
    ['Look for recent public buying questions in ' + venue + '. Check rules and request permission before mentioning the shop.',
      'Answer a real question about ' + name + '. ' + check + ' Disclose the SNERA affiliation. No unsolicited messages.',
      'Share the tagged link only where allowed. Compare completed paid orders after a week.'], 4, 'paidOrders', link)];
  if (top) tasks.push(stepTask('Review the ' + top.channel + ' purchase path', summary,
    ['Find the previous tagged placement or search landing page and confirm which product it sold.',
      'Propose a follow-up for the same buyer need with one new creative and a separate campaign tag.',
      'Compare verified orders and net revenue for equal periods before repeating.'], 4));
  return {summary,tasks};
}

function conversion({metrics:m,eligible}) {
  const summary = fact(m.pipeline?.checkout, 'checkout sessions') + ' and ' + fact(m.abandonedCarts, 'inactive carts')
    + '. A WhatsApp handoff does not confirm payment.';
  const tasks = [stepTask('Test a direct route to Razorpay', summary, [
    'Measure payment attempts and verified payments per checkout before changing the discount prompt.',
    'Request approval for a test that keeps WhatsApp help optional and lets online buyers continue directly.',
    'Use the same checkout cohort and observation window. Check refunds and net revenue before deciding.',
  ], positive(m.abandonedCarts) ? 5 : 3, 'conversionRate')];
  for (const row of m.productFunnel || []) {
    const product = eligible.find(p => String(p._id) === String(row.productId));
    if (!product || !Number.isFinite(row.visitors) || row.visitors < 5 || row.carts !== 0 || row.conversions !== 0) continue;
    tasks.push(stepTask('Review product details for ' + seo.truncate(product.name, 60),
      row.visitors + ' tracked product visits without a cart addition or linked conversion. Cause unknown.',
      ['Test the selector and cart on a phone with an available variant.', segments[segment(product)].check,
        'Prepare one approved change to the product photos or choice instructions. Compare paid orders per tracked visit.'],
      4,'conversionRate', 'https://snera.in/product/' + product.slug));
    break;
  }
  return {summary,tasks};
}

function retention({metrics, lifetime}) {
  const returning = positive(metrics.repeatCustomers);
  const summary = fact(metrics.repeatCustomers, 'repeat customers') + ' in the observed week.';
  if (!positive(lifetime.paidOrders)) return {summary, tasks: []};
  return {summary,tasks:[stepTask(returning ? 'Review repeat purchases' : 'Prepare a post-delivery review request',
    summary + ' Limit any contact to eligible, consenting recipients.', [
      'Review delivered paid orders only. Exclude cancelled, returned, refunded and opted-out orders.',
      returning ? 'Compare products bought together over time. Draft a relevant follow-up without a discount.'
        : 'Draft one request for honest feedback. Offer a shareable referral link only to people who opt in.',
      'Check contact permissions, suppression list and separate send approval. Measure repeat buyers and verified referrals.'],
    3, 'repeatCustomers')]};
}

function manager({metrics,previous,lifetime,history,objective}, tasks) {
  const remaining = Number.isFinite(lifetime.paidOrders) ? Math.max(0,50-lifetime.paidOrders) : null;
  const goal = remaining === null ? 'Confirm the baseline for 50 paid orders.'
    : remaining ? remaining + ' more verified orders to reach 50.' : '50 verified orders reached.';
  const delta = [metrics.paidOrders,previous.paidOrders].every(Number.isFinite)
    ? metrics.paidOrders - previous.paidOrders : null;
  const trend = delta === null ? '' : ' Paid orders changed by ' + (delta > 0 ? '+' : '') + delta + ' versus the prior week.';
  const warning = positive(lifetime.unverifiedOrders) ? ' Reconcile unverified receipts before interpreting the gap.' : '';
  const strategy = goal + trend + warning + ' Focus on ' + objective + '.';
  const preferred = objective === 'checkout completion' ? 'conversion'
    : objective === 'repeat purchases' ? 'retention' : 'acquisition';
  // Use directional evidence to prioritise review. Never imply causation from
  // before/after windows or promote an action solely because visits increased.
  for (const task of tasks) {
    if (task.agent === preferred) task.priority = Math.min(5, task.priority + 1);
    const prior = history.find(h => h.agent === task.agent && h.kind === task.kind && h.metric === task.metric
      && Number.isFinite(h.before) && Number.isFinite(h.after));
    if (!prior || prior.before === prior.after) continue;
    const up = prior.after > prior.before;
    task.reason += ' After a previous ' + task.agent + ' action, ' + task.metric + ' moved from '
      + prior.before + ' to ' + prior.after + '. Association only.';
    if (task.priority < 5) task.priority = Math.max(1, Math.min(5, task.priority + (up ? 1 : -1)));
  }
  tasks.sort((a,b) => b.priority - a.priority);
  const first = tasks.slice(0,3);
  return {summary:strategy, strategy, tasks: first.length ? [stepTask('Review the weekly growth priorities',
    strategy, first.map(t => t.agent + ' • ' + t.title), 4)] : []};
}

async function plan({now = new Date(),metrics = {},previous = {},lifetime = {},products = [],collections = [],sources = {},history = []}) {
  const week = Math.floor((+now + IST + 3 * DAY) / (7 * DAY)); // Starts Monday in India
  const eligible = candidates(products, metrics, week);
  const objective = positive(metrics.abandonedCarts) ||
    (positive(metrics.pipeline?.checkout) && metrics.pipeline.paid === 0) ? 'checkout completion'
    : lifetime.paidOrders >= 50 ? 'repeat purchases' : 'first purchases';
  const context = {now,week,eligible,focus:eligible[0],metrics,previous,lifetime,products,collections,sources,history,objective};
  const seoPlan = search(context);
  const contentPlan = await content(context);
  const reports = [
    ['analytics','Analytics',analytics(context)],
    ['seo','SEO',seoPlan],
    ['content','Content',contentPlan],
    ['competitor','Competitor research',competitor(context)],
    ['acquisition','Customer acquisition',acquisition(context)],
    ['conversion','Conversion optimisation',conversion(context)],
    ['retention','Customer retention',retention(context)],
  ];
  const tasks = reports.flatMap(([agent,,report]) => report.tasks.map(task => ({agent,...task})));
  const lead = manager(context, tasks);
  tasks.push(...lead.tasks.map(task => ({agent:'manager',...task})));
  const agents = [['manager','Growth manager',lead],...reports].map(([id,name,report]) => {
    const review = contentPlan.steps?.[id];
    const action = tasks.find(task => task.agent === id && task.kind === 'action');
    if (!review || !report.tasks.length) return {id, name, summary:report.summary};
    const hint = 'AI suggestion for review. ' + review;
    if (action) action.payload.steps.push(hint);
    return {id, name, summary:report.summary + ' ' + hint};
  });
  return {agents,tasks:tasks.sort((a,b) => b.priority - a.priority),strategy:lead.strategy,
    audit:seoPlan.audit, ai:contentPlan.ai};
}

module.exports = {plan};
