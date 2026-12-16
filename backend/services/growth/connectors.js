'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { destinations, competitors } = require('./competitors');

const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const GA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const GSC_ZONE = 'America/Los_Angeles';
const REPORT_LIMIT = 250;
const disconnected = () => ({ status: 'disconnected', rows: [] });
const failed = () => ({ status: 'error', rows: [] });

// Do not fall back to Merchant Center keys, ambient cloud credentials or
// credential-supplied token endpoints. Grant this identity read access only.
function settings() {
  const site = process.env.GROWTH_GSC_SITE;
  const property = process.env.GROWTH_GA4_PROPERTY_ID;
  const file = process.env.GROWTH_GOOGLE_CREDENTIALS ||
    (process.env.CREDENTIALS_DIRECTORY && path.join(process.env.CREDENTIALS_DIRECTORY, 'growth-google.json'));
  let credentials;
  if ((site || property) && file && path.isAbsolute(file)) {
    try {
      const stat = fs.statSync(file);
      if (stat.isFile() && stat.size < 32768) {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (data.type === 'service_account' && typeof data.client_email === 'string' &&
            /^[a-z0-9._-]+@[a-z0-9.-]+\.gserviceaccount\.com$/i.test(data.client_email) &&
            typeof data.private_key === 'string' && data.private_key.startsWith('-----BEGIN PRIVATE KEY-----')) {
          credentials = { email: data.client_email, key: data.private_key };
        }
      }
    } catch { /* Never send a credential path or provider error to the UI. */ }
  }
  const gsc = Boolean(credentials && ['sc-domain:snera.in','https://snera.in/','https://www.snera.in/'].includes(site));
  const ga4 = Boolean(credentials && /^\d{1,20}$/.test(property));
  return { site, property, credentials, gsc, ga4 };
}

function readiness() {
  const { gsc, ga4 } = settings();
  return { gsc, ga4, competitors: Boolean(destinations()?.length) };
}

function windowFor(now, timeZone) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const date = n => new Date(Date.parse(today + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);
  return { startDate: date(28), endDate: date(1), timeZone };
}

function publicQuery(row) {
  const [query, page] = Array.isArray(row?.keys) ? row.keys : [];
  // Drop contact-like and order-specific searches and non-storefront URLs.
  if (typeof query !== 'string' || query.length > 120 || !query.trim() ||
      /[<>\u0000-\u001F@]|(?:\d[\s().+-]*){7}|SNR\d{5}/i.test(query) || typeof page !== 'string') return null;
  let parsed;
  try { parsed = new URL(page); } catch { return null; }
  if (!['https://snera.in','https://www.snera.in'].includes(parsed.origin) || parsed.username || parsed.password ||
      !/^\/(?:(?:collection|product|custom|blog)\/[a-z0-9_-]{1,200}|about|contact|shop|custom|blog|care-guide)?\/?$/i.test(parsed.pathname)) return null;
  const { clicks, impressions, position, ctr } = row;
  if (![clicks, impressions, position, ctr].every(n => Number.isFinite(n) && n >= 0) || ctr > 1) return null;
  return { query: query.trim(), page: parsed.origin + parsed.pathname, clicks, impressions, position, ctr };
}

async function searchConsole(config, now, signal) {
  const { google } = require('googleapis');
  const auth = new google.auth.JWT({ ...config.credentials, scopes: [GSC_SCOPE] });
  const api = google.searchconsole({ version: 'v1', auth });
  const dates = windowFor(now, GSC_ZONE);
  const { data } = await api.searchanalytics.query({
    siteUrl: config.site, requestBody: {
      startDate: dates.startDate, endDate: dates.endDate, dimensions: ['query', 'page'],
      type: 'web', dataState: 'final', rowLimit: REPORT_LIMIT,
    },
  }, { signal, timeout: 10000, retry: false });
  // Search Console returns top rows and can lag. Never add these rows up
  // to infer total traffic, unique visitors or unreported keywords.
  if (data.rows != null && !Array.isArray(data.rows)) throw new Error('Unexpected response');
  const rows = (data.rows || []).slice(0, REPORT_LIMIT).map(publicQuery).filter(Boolean);
  return { status: 'ok', ...dates, rows, coverage: 'Top public web queries, final data only', rowLimit: REPORT_LIMIT };
}

async function analytics(config, now, signal) {
  const { google } = require('googleapis');
  const auth = new google.auth.JWT({ ...config.credentials, scopes: [GA_SCOPE] });
  const api = google.analyticsdata({ version: 'v1beta', auth });
  const { data } = await api.properties.runReport({
    property: 'properties/' + config.property,
    requestBody: {
      dateRanges: [{ startDate: '28daysAgo', endDate: 'yesterday' }],
      dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }],
      limit: '100',
    },
  }, { signal, timeout: 10000, retry: false });
  const rows = (data.rows || []).slice(0, 100).map(row => {
    const channel = row.dimensionValues?.[0]?.value;
    const sessions = row.metricValues?.[0]?.value;
    if (typeof channel !== 'string' || !/^[a-z ()_-]{1,60}$/i.test(channel) ||
        !/^\d+$/.test(sessions) || !Number.isSafeInteger(Number(sessions))) throw new Error('Unexpected report row');
    return { channel, sessions: Number(sessions) };
  });
  const dates = data.metadata?.timeZone ? windowFor(now, data.metadata.timeZone) : { period: 'Previous 28 full property days' };
  return { status: 'ok', ...dates, rows, thresholded: Boolean(data.metadata?.subjectToThresholding) };
}

async function googleReport(enabled, configured, run) {
  if (!enabled) return configured ? failed() : disconnected();
  const controller = new AbortController();
  let timeout;
  try {
    // Also bound the initial token exchange, which precedes the API request.
    const deadline = new Promise((_, reject) => {
      timeout = setTimeout(() => { controller.abort(); reject(new Error('Timeout')); }, 18000);
    });
    return await Promise.race([run(controller.signal), deadline]);
  } catch { return failed(); }
  finally { clearTimeout(timeout); }
}

// Collapse simultaneous refreshes. The worker persists completed snapshots.
// A 28-day snapshot replaces the prior one, it is never a daily increment.
let memo;
async function collect(previous = {}) {
  const config = settings();
  const now = new Date();
  const key = createHash('sha256').update(JSON.stringify([config, process.env.GROWTH_COMPETITOR_URLS,
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now)])).digest('hex');
  if (memo?.key === key) return memo.result;
  const prior = (previous?.previous || previous)?.competitors?.rows;
  const result = Promise.all([
    googleReport(config.gsc, config.site, signal => searchConsole(config, now, signal)),
    googleReport(config.ga4, config.property, signal => analytics(config, now, signal)),
    competitors(Array.isArray(prior) ? prior : []).catch(failed),
  ]).then(([gsc, ga4, competitors]) => {
    const observedAt = new Date().toISOString();
    return { gsc: { ...gsc, observedAt }, ga4: { ...ga4, observedAt }, competitors: { ...competitors, observedAt } };
  });
  memo = { key, result };
  return result;
}

module.exports = { readiness, collect };
