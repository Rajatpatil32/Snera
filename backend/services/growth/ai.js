'use strict';

// Cost is zero unless a server operator explicitly opts in to billable API calls.
// One small, non-retried request per plan. Never send order, contact, catalogue,
// search or competitor text. This model cannot publish, choose a URL or act.
function readiness() {
  const env = process.env;
  return env.GROWTH_OPENAI_ENABLED === 'true' && env.GROWTH_OPENAI_ALLOW_SPEND === 'true'
    && !!env.OPENAI_API_KEY?.trim() && /^[a-zA-Z0-9_.-]{1,80}$/.test(env.GROWTH_OPENAI_MODEL || '');
}

const fields = ['hook', 'shot', 'test'];
// Every non-content agent may invite the model to choose a review step.
// Only local, audited text can reach the plan. No tools or permissions.
const options = {
  manager: {
    prove_demand: 'Pick one product and one traffic source for a week. Count verified purchases before expanding.',
    isolate_friction: 'Hold the offer and audience constant. Test one change between product selection and payment.',
  },
  seo: {
    buyer_query: 'Compare a specific buying query with the title and the first visible product details.',
    variant_match: 'Check that the search landing page opens the advertised variant and shows its actual price.',
  },
  competitor: {
    checkout_total: 'Compare the same variant and delivery destination. Record any extra charges separately.',
    customisation: 'Compare what buyers can preview before paying and check whether personalisation costs extra.',
  },
  acquisition: {
    buying_question: 'Look for requests naming a model, budget or occasion. Check community rules before preparing a response.',
    demonstration: 'Prepare a short product demonstration for one relevant community that permits commercial posts.',
  },
  conversion: {
    mobile_options: 'On a phone, choose a variant, add it to the bag and check that the photo, choice and amount still match.',
    payment_return: 'In staging, test an interrupted payment and check whether the shopper can resume the same order.',
  },
  retention: {
    repeat_pair: 'Look for a useful companion item among delivered purchases. Draft an opt-in follow-up for review.',
    referral: 'Prepare a voluntary referral link for review. Count only verified orders on its campaign.',
  },
  analytics: {
    reconcile: 'Match a sample of captured amounts and refunds against the store ledger before judging a campaign.',
    attribution: 'Trace a tagged test visit through checkout in staging and verify that opting out leaves it unlinked.',
  },
};
const review = {
  type: 'object', additionalProperties: false, required: Object.keys(options),
  properties: Object.fromEntries(Object.entries(options).map(([key, choices]) =>
    [key, { type: 'string', enum: Object.keys(choices) }])),
};
const schema = {
  type: 'object', additionalProperties: false, required: [...fields, 'review'],
  properties: { ...Object.fromEntries(fields.map(key => [key, { type: 'string' }])), review },
};

const themes = ['phone case', 'personalised gift', 'clothing', 'car frame', 'product'];
const focus = ['checkout completion', 'first purchases', 'repeat purchases'];
function draftSafe(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 140
    && !/[\d₹$%@#<>\r\n:/]|\.\w|\b(best|sale|free|discount|offer|guaranteed|stock|reviews?|customers?|limited|popular|fastest|cheapest|delivery|shipping|claim|rating|price|link|today|now|DM|WhatsApp|www|https?)\b/i.test(value);
}

async function suggest({ theme, objective, signals = {} }) {
  if (!readiness()) return { mode: 'off' };
  if (!themes.includes(theme) || !focus.includes(objective)) return { mode: 'fallback' };
  const flags = ['searchEvidence','competitorEvidence','checkoutDropoff','unverifiedOrders',
    'repeatPurchases','attributedSales','salesDeclined','siteIssues'].filter(key => signals[key] === true);
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
      body: JSON.stringify({
        model: process.env.GROWTH_OPENAI_MODEL, store: false, max_output_tokens: 650,
        instructions: 'You are the SNERA content editor for an Indian shop. Write short, plain English. Produce a buyer question as the hook, a camera instruction as the shot, and a test suggestion starting with Compare. Each must be a single sentence under twenty words. No claims, invented product features, statistics, offers, prices, testimonials, numbers, hashtags, contacts or URLs.',
        input: 'Topic: ' + theme + '. Goal: ' + objective + '. Show a real item and help someone decide whether to buy it. '
          + 'For each team choose a zero-cost review step from its allowed options. Observed signals: '
          + (flags.join(', ') || 'none') + '. Other signals are unknown. Check evidence gaps before suggesting expansion.',
        text: { format: { type: 'json_schema', name: 'snera_copy', strict: true, schema } },
      }),
    });
    if (!response.ok) return { mode: 'fallback' };
    const data = await response.json();
    if (data.status !== 'completed') return { mode: 'fallback' };
    const result = data.output.find(row => row.type === 'message' && row.role === 'assistant');
    const text = result.content.find(item => item.type === 'output_text')?.text;
    const draft = JSON.parse(text);
    if (!fields.every(key => draftSafe(draft[key])) || !draft.hook.endsWith('?') ||
        !/^Compare\b/i.test(draft.test)) return { mode: 'fallback' };
    const steps = {};
    for (const [key, choices] of Object.entries(options)) {
      const choice = draft.review?.[key];
      if (typeof choice === 'string' && Object.hasOwn(choices, choice)) steps[key] = choices[choice];
    }
    return { mode: 'enhanced', hook: draft.hook, shot: draft.shot, test: draft.test, steps };
  } catch {
    return { mode: 'fallback' };
  }
}

module.exports = { readiness, suggest };
