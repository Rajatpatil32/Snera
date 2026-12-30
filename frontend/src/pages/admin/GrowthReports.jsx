import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../utils/api';
import { money } from './orderDisplay';

const date = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
});
export const when = value => value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) + ' IST' : '—';
const number = value => Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—';
export const rupees = paise => Number.isFinite(paise) ? money(paise / 100) : '—';
const percent = value => Number.isFinite(value) ? number(value) + '%' : '—';
export const label = value => String(value || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

export function SafeLink({ url, children }) {
  if (typeof url !== 'string' || !/^(?:https:\/\/|\/(?!\/))[^\\\s]+$/i.test(url)) return null;
  return <a target="_blank" rel="noopener noreferrer" href={url}>{children || url} ↗</a>;
}

function Metric({ title, value }) {
  return <div><dt>{title}</dt><dd>{value}</dd></div>;
}

function Goal({ totals = {}, ready }) {
  const count = totals.paidOrders;
  return (
    <section aria-label="First 50 paid orders" className="gr-goal">
      <div>
        <h2>Verified paid orders · All time</h2>
        <div className="gr-total">{number(count)} <span>/ 50</span></div>
        {Number.isFinite(count) && <progress aria-label="Progress to 50 paid orders" max="50" value={Math.min(50, count)}/>}
        {count >= 50 && <p>First 50 reached</p>}
      </div>
      <dl className="gr-stats">
        <Metric title="Net revenue" value={rupees(totals.revenuePaise)}/>
        <Metric title="Paying customers" value={number(totals.payingCustomers)}/>
        <Metric title="Repeat customers" value={number(totals.repeatCustomers)}/>
      </dl>
      <p>Customer counts are estimates based on matching guest contact details.
        {!ready && ' Razorpay verification is disconnected. Totals may be incomplete.'}
        {totals.unverifiedOrders > 0 && ' Awaiting payment verification · ' + number(totals.unverifiedOrders)}
        {totals.excludedReceipts > 0 && ' · Excluded receipts · ' + number(totals.excludedReceipts)}
      </p>
    </section>
  );
}

function Table({ headers, rows, empty = 'No measurements for this period.' }) {
  if (!rows.length) return <p className="gr-note">{empty}</p>;
  return (
    <table>
      <thead><tr>{headers.map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((value, j) => (
        <td key={headers[j]} data-label={headers[j]}>{value}</td>
      ))}</tr>)}</tbody>
    </table>
  );
}

const pipelineSteps = [
  ['visits', 'Visits'], ['product', 'Viewed product'], ['cart', 'Added to cart'], ['checkout', 'Checkout'],
  ['whatsapp', 'WhatsApp click'], ['enquiry', 'Enquiry'], ['payment_attempt', 'Payment attempt'], ['paid', 'Verified purchase'],
];

function Pipeline({ metrics }) {
  const stages = metrics.pipeline || {};
  const max = Math.max(1, ...pipelineSteps.map(([key]) => stages[key] || 0));
  return (
    <section className="gr-box">
      <h2>Acquisition pipeline</h2>
      {metrics.visitors == null ? <p className="gr-note">No opted-in sessions available.</p> :
        <>
          <ol className="gr-pipeline">{pipelineSteps.map(([key, title]) =>
            <li key={key}><span>{title}</span>
              <span aria-hidden="true"><i style={{ width: 100 * (stages[key] || 0) / max + '%' }}/></span>
              <strong>{number(stages[key])}</strong>
            </li>)}</ol>
          <p className="gr-note">Sessions at each step can overlap. A WhatsApp click only indicates intent.</p>
        </>}
    </section>
  );
}


export function PaymentDiagnostic() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);
  async function check() {
    setBusy(true); setError(false); setResult(null);
    try {
      const { data } = await API.get('/admin/growth/payment-diagnostic', { timeout: 30000 });
      setResult(data);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  const descriptions = {
    matched_capture_order_paid:'Captured, matches paid store order',
    matched_capture_order_not_paid:'Captured, matches order not marked paid — review',
    matched_fully_refunded:'Matched, fully refunded',
    matched_partially_refunded:'Matched, partially refunded',
    no_payment_attempt:'No provider payment attempt (possible abandonment)',
    authorized_not_captured:'Authorized, not captured',
    failed_attempts_only:'Only failed attempts',
    uncompleted_attempts:'Uncompleted payment attempts',
    provider_reference_rejected:'Provider rejected reference',
    provider_reference_not_found:'Provider reference not found',
    provider_access_denied:'Provider access denied',
    provider_rate_limited:'Provider rate limited',
    provider_unavailable:'Provider unavailable',
    provider_timeout:'Provider timeout',
    invalid_provider_response:'Invalid provider response',
    payment_or_receipt_mismatch:'Payment or order mismatch',
    verification_unavailable:'Verification unavailable',
    missing_provider_order:'Missing provider order',
    invalid_provider_payment:'Invalid provider payment reference',
  };
  return <section className="gr-box">
    <h2>Razorpay payment diagnostic</h2>
    <p className="gr-note">Read-only check of up to 12 recent existing Razorpay order references. No paid-order counts, customer details, transactions, receipt updates or messages are generated.</p>
    <button type="button" disabled={busy} onClick={check}>{busy ? 'Checking existing references…' : 'Check Razorpay references'}</button>
    {error && <p role="alert">Payment diagnostic unavailable. No payment or order was changed.</p>}
    {result && <div role="status">
      <p>Checked {number(result.checked)} · {when(result.checkedAt)} · Live verification {result.reconciliation ? 'configured' : 'off'} · Webhook {result.webhook ? 'configured' : 'off'}</p>
      <Table headers={['Provider outcome','Orders']} rows={Object.entries(result.outcomes || {}).map(([key,count]) => [descriptions[key] || 'Unclassified outcome', number(count)])} empty="No provider references checked."/>
      {Array.isArray(result.orderOutcomes) && result.orderOutcomes.length > 0 && <>
        <h3>Individual order outcomes</h3>
        <Table headers={['Order','Provider outcome','Order created']} rows={result.orderOutcomes.map(row => [
          row.orderNumber || '—', descriptions[row.outcome] || 'Unclassified outcome', when(row.orderCreatedAt),
        ])}/>
      </>}
      {Array.isArray(result.failedAttempts) && result.failedAttempts.length > 0 && <>
        <h3>Failed payment attempts</h3>
        <Table headers={['Order','Method','Provider reason / code','Source / step','Attempt time']} rows={result.failedAttempts.map(row => [
          row.orderNumber || '—', label(row.method),
          <>{label(row.reason)}<br/><small>{row.code || '—'}</small></>,
          <>{label(row.source)}<br/><small>{label(row.step)}</small></>, when(row.createdAt),
        ])}/>
      </>}
      {Array.isArray(result.referenceErrors) && result.referenceErrors.length > 0 && <>
        <h3>Unresolved order references</h3>
        <Table headers={['Order','Outcome','Provider reason / code','Source / step','Order created']} rows={result.referenceErrors.map(row => [
          row.orderNumber || '—', descriptions[row.outcome] || 'Unclassified outcome',
          <>{label(row.reason)}<br/><small>{row.code || '—'}</small></>,
          <>{label(row.source)}<br/><small>{label(row.step)}</small></>, when(row.orderCreatedAt),
        ])}/>
      </>}
      <p className="gr-note">A matched capture is diagnostic evidence only; unverified or unresolved records are not counted as new sales by this check.</p>
    </div>}
  </section>;
}

const periods = { week: 'Last 7 days', month: 'Last 30 days', lifetime: 'All time' };

export function Overview({ report, pending, tasks, readiness, canApprove }) {
  const [period, setPeriod] = useState('week');
  const m = report[period] || {};
  const previous = report.previous;
  const slices = [
    ['Paid orders', number(m.paidOrders)], ['Net revenue', rupees(m.revenuePaise)],
    ['First-time customers', number(m.firstTimeCustomers)], ['Repeat customers', number(m.repeatCustomers)],
    ['Tracked sessions', number(m.visitors)], ['Organic search sessions', number(m.organicVisitors)],
    ['Paid conversion', percent(m.conversionRate)], ['Acquisition cost', rupees(m.cacPaise)],
  ];
  return <>
    <Goal totals={report.lifetime} ready={readiness.reconciliation}/>
    {report.reconciliation?.configured && <p className="gr-note">
      Latest Razorpay check · {number(report.reconciliation.checked)} checked · {number(report.reconciliation.verified)} verified · {number(report.reconciliation.pending)} pending · {number(report.reconciliation.errors)} errors. Older records are checked in batches.
    </p>}
    {report.reconciliation?.errors > 0 && report.reconciliation?.errorReasons && (
      <p className="gr-note">Verification errors: {Object.entries(report.reconciliation.errorReasons).map(([reason,count]) => {
        const labels = { provider_reference_not_found:'Provider reference not found', provider_reference_rejected:'Provider rejected reference', provider_access_denied:'Provider access denied',
          provider_rate_limited:'Provider rate limited', provider_unavailable:'Provider unavailable', provider_timeout:'Provider timeout',
          invalid_provider_response:'Invalid provider response', payment_or_receipt_mismatch:'Payment or receipt mismatch',
          verification_unavailable:'Verification unavailable' };
        return (labels[reason] || 'Unclassified error') + ' · ' + number(count);
      }).join(' · ')}. Unresolved errors are not verified payments.</p>
    )}
    {canApprove && <PaymentDiagnostic/>}
    <div className="gr-box gr-next gr-row">
      <div><h2>Recommended next step</h2><p>{report.strategy || 'Review the latest tasks and their evidence.'}</p></div>
      <button onClick={tasks}>{pending ? 'Review pending (' + pending + ')' : 'View tasks'}</button>
    </div>
    <div className="gr-row">
      <h2>Performance</h2>
      <div className="gr-buttons" role="group" aria-label="Reporting period">
        {Object.entries(periods).map(([id, title]) => <button key={id} aria-pressed={period === id} onClick={() => setPeriod(id)}>{title}</button>)}
      </div>
    </div>
    <section className="gr-box gr-metrics" aria-label={periods[period]}>
      {m.to && <p className="gr-note">{m.from ? when(m.from) : 'All available history'} – {when(m.to)}</p>}
      <dl className="gr-stats">{slices.map(([title, value]) => <Metric key={title} {...{ title, value }}/>)}</dl>
      {period === 'week' && previous && <p className="gr-compare">
        Prior 7 days · {number(previous.paidOrders)} paid orders · {rupees(previous.revenuePaise)} net revenue · {percent(previous.conversionRate)} paid conversion
      </p>}
      <p className="gr-note">Paid conversion measures opted-in sessions with a verified purchase. A dash means data is unavailable.
        {m.cacPaise == null && ' Acquisition cost needs recorded spend and new customers.'}
        {m.trackingStart && ' Session data starts ' + when(m.trackingStart) + '.'}
        {!readiness.tracking && ' Session tracking is disabled.'}
      </p>
    </section>
    <div className="gr-pair">
      <Pipeline metrics={m}/>
      <section className="gr-box">
        <h2>Traffic sources</h2>
        <Table headers={['Source', 'Sessions', 'Paid orders', 'Revenue']}
          rows={(m.channels || []).map(c => [label(c.channel), number(c.visitors), number(c.paidOrders), rupees(c.revenuePaise)])}/>
        <p className="gr-note">{number(m.attributedOrders)} of {number(m.paidOrders)} verified orders attributed.
          {' '}{number(m.abandonedCarts)} carts inactive for 24 hours with no order placed.
        </p>
      </section>
    </div>
    {!!m.campaigns?.length && <section className="gr-box">
      <h2>Campaigns</h2>
      <Table headers={['Campaign', 'Source', 'Sessions', 'Paid orders', 'Revenue']}
        rows={m.campaigns.map(c => [c.campaign, label(c.channel), number(c.visitors), number(c.paidOrders), rupees(c.revenuePaise)])}/>
    </section>}
    <section className="gr-box">
      <h2>Top products by paid orders</h2>
      <Table headers={['Product', 'Units', 'Paid orders', 'Product revenue']}
        rows={(m.products || []).map(p => [p.name, number(p.units), number(p.paidOrders), rupees(p.revenuePaise)])}
        empty="No verified product sales in this period."/>
      <p className="gr-note">Product revenue excludes shipping and prorates partial refunds.</p>
    </section>
  </>;
}

function Source({ title, source, headers, cells }) {
  const rows = source?.rows || [];
  return <section className="gr-box">
    <h2>{title}</h2>
    {source?.startDate && <p className="gr-note">{source.startDate} – {source.endDate} · Reported rows only</p>}
    {source?.status === 'partial' && <p className="gr-note">Some sources could not be checked.</p>}
    <Table headers={headers} rows={rows.map(cells)}
      empty={({ error: 'Could not verify this source.', ok: 'No matching rows.', disconnected: 'Not connected.' })[source?.status] || 'No verified observations yet.'}/>
  </section>;
}

export function Research({ report, tasks, open }) {
  const { audit, sources } = report || {};
  const drafts = tasks.filter(t => t.agent === 'seo' && t.status === 'pending');
  return <>
    <section className="gr-box">
      <div className="gr-row">
        <h2>SEO opportunities</h2>
        <Link to="/admin/seo">Open SEO Health →</Link>
      </div>
      {audit && <p>{number(audit.complete)} of {number(audit.pages)} pages passed all on-page checks. {number(audit.excluded)} excluded.</p>}
      <p className="gr-note">Search rankings are measured separately in Search Console.</p>
      {sources?.site && sources.site.status !== 'disconnected' && <>
        <p>Live checks · {number(sources.site.checked)} sampled pages · {number(sources.site.issues?.length)} findings</p>
        {sources.site.issues?.map((item, i) => <p className="gr-note" key={i}>
          <SafeLink url={item.path}>{item.path}</SafeLink> · {item.problem}
        </p>)}
      </>}
      {drafts.map(task => <button className="gr-draft" key={task._id} onClick={() => open(task)}>Review · {task.title}</button>)}
    </section>
    <Source title="Google Search Console" source={sources?.gsc} headers={['Search query', 'Page', 'Clicks', 'Impressions', 'CTR', 'Position']}
      cells={r => [r.query, <SafeLink url={r.page}>{r.page?.replace(/^https:\/\/[^/]+/, '') || '/'}</SafeLink>,
        number(r.clicks), number(r.impressions), percent(r.ctr == null ? null : r.ctr * 100), number(r.position)]}/>
    <section className="gr-box">
      <h2>Suggested stores to compare</h2>
      <p>For personalised phone cases, compare model selection and the design preview with <SafeLink url="https://www.yourprint.in/product-category/phone-covers/">yourPrint</SafeLink>. For desk gifts, check quantity and personalisation options at <SafeLink url="https://www.igp.com/corporate-gifts/desktop-organisers">IGP</SafeLink>.</p>
      <p className="gr-note">These are research leads. Only approved product pages with a verified public offer appear below.</p>
    </section>
    <Source title="Competitor observations" source={sources?.competitors} headers={['Product', 'Observed price', 'Previous price', 'Checked']}
      cells={r => [<SafeLink url={r.url}>{r.title || r.url}</SafeLink>,
        (r.offerType === 'from' ? 'From ' : '') + r.currency + ' ' + number(r.price),
        Number.isFinite(r.previousPrice) ? r.currency + ' ' + number(r.previousPrice) : '—', when(r.observedAt)]}/>
    <Source title="Google Analytics 4" source={sources?.ga4} headers={['GA4 channel', 'Sessions']}
      cells={r => [r.channel, number(r.sessions)]}/>
  </>;
}

const access = {
  reconciliation: 'Razorpay verification', webhook: 'Razorpay webhook', tracking: 'Session tracking',
  gsc: 'Search Console', ga4: 'Google Analytics', competitors: 'Competitor sources', openai: 'OpenAI',
  site: 'Live page checks', seo: 'SEO publishing', instagram: 'Instagram publishing',
};

export function Agents({ report, readiness, tasks }) {
  return <>
    <section className="gr-box">
      <h2>Agent activity</h2>
      <p className="gr-note">{({
        enhanced: 'Drafts include AI suggestions. Check product details before approval.',
        fallback: 'The AI call was unavailable. Recommendations use store rules.',
        off: 'AI generation is off. Recommendations use store rules.',
      })[report?.ai] || 'Waiting for an audit.'}</p>
      <div className="gr-agents">{report?.agents?.map(agent => {
        const work = tasks.filter(task => task.agent === agent.id);
        return <article key={agent.id}>
          <h3>{agent.name}</h3><p>{agent.summary}</p>
          <small>{work.filter(t => t.status === 'pending').length} pending · {work.filter(t => t.status === 'completed').length} completed</small>
        </article>;
      })}</div>
    </section>
    <section className="gr-box">
      <h2>Integrations</h2>
      <p className="gr-note">Server configuration only. A successful data pull is shown in Search & market.</p>
      <dl className="gr-integrations">{Object.entries(access).map(([key, name]) =>
        <div className="gr-row" key={key}><dt>{name}</dt><dd className={'gr-pill ' + (readiness[key] ? 'gr-good' : '')}>{readiness[key] ? 'Configured' : 'Off'}</dd></div>
      )}</dl>
    </section>
  </>;
}

