import Outreach from './Outreach';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import API from '../../utils/api';
import { Overview, Research, Agents, when } from './GrowthReports';
import { TaskList, Review, Receipt } from './GrowthTasks';
import './AdminGrowth.css';

const tabs = ['Overview', 'Outreach', 'Tasks', 'Calendar', 'Search & market', 'Agents'];
const endpoint = '/admin/growth';
const errors = {
  403: 'Your admin ID needs Growth access. Ask the store owner to enable it.',
  409: 'This item changed. Review the latest version before trying again.',
  429: 'Too many requests. Please wait and refresh.',
  503: 'Growth is unavailable. Check the Growth settings, database setup and worker on the server.',
};

export default function AdminGrowthPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('Overview');
  const [selection, setSelection] = useState(null);
  const [formError, setFormError] = useState('');
  const latest = useRef();
  const saving = useRef(false);

  const load = useCallback(async () => {
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    const { signal } = controller;
    setLoading(true);
    try {
      const response = await API.get(endpoint, { signal, timeout: 20000 });
      if (signal.aborted) return;
      if (!response.data?.enabled) {
        setData(null);
        setSelection(null);
        setError(errors[503]);
        return;
      }
      setData(response.data);
      setError('');
    } catch (err) {
      if (signal.aborted) return;
      const code = err.response?.status;
      if ([401, 403, 503].includes(code)) {
        setData(null);
        setSelection(null);
      }
      setError(errors[code] || 'Could not refresh Growth. Check your connection and retry.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => latest.current?.abort();
  }, [load]);

  const { tasks = [], report, readiness = {}, running, canApprove, canRun, lastError, nextAt, lastSuccess } = data || {};
  const processing = running || tasks.some(t => t.status === 'running' ||
    (canRun && t.status === 'approved' && t.mode !== 'manual' && Date.parse(t.scheduledFor) <= Date.now()));
  useEffect(() => {
    if (!processing || loading || busy || error) return;
    const id = setTimeout(load, 7000);
    return () => clearTimeout(id);
  }, [processing, loading, busy, error, load]);

  function select(next) {
    setFormError('');
    setSelection(next);
  }

  // Never retry writes on a network error. Refresh the server's durable state.
  async function send(path, body, message) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setFormError('');
    setNotice('');
    try {
      await API.post(endpoint + path, body, { timeout: 20000 });
      setSelection(null);
      setNotice(message);
    } catch (err) {
      const code = err.response?.status;
      const detail = err.response?.data?.error;
      if ((code === 400 || (code === 409 && selection?.receipt)) && selection) {
        setFormError(typeof detail === 'string' ? detail : 'Check the details and try again.');
        return;
      }
      setSelection(null);
      setNotice(errors[code] || 'Could not confirm the result. Check the latest status before retrying.');
    } finally {
      await load();
      saving.current = false;
      setBusy(false);
    }
  }
  const pending = tasks.filter(task => task.status === 'pending').length;
  const actions = {
    open: task => select({ task }),
    add: () => select({ receipt: true }),
    canApprove: canApprove && !error,
  };

  return (
    <div className="growth">
      <header className="gr-row">
        <div>
          <h1>Growth Command Center</h1>
          <p className="gr-note">{report ? 'Last report · ' + when(report.generatedAt) : 'SNERA · First 50 paid orders'}</p>
        </div>
        {data && <div className="gr-buttons">
          <button disabled={loading || busy} onClick={load}>Refresh</button>
          {canRun && <button className="gr-main" disabled={busy || running || loading || !!error}
            onClick={() => send('/run', {}, 'Audit requested. Results appear after processing.')}>
            {running ? 'Auditing…' : 'Run audit'}
          </button>}
        </div>}
      </header>
      {data && tab === 'Overview' && <DailyBuyers report={data.dailyBuyers}/>}
      <StoreTraffic />
      {error && <div className="gr-box gr-row" role="alert"><span>{error}</span><button onClick={load} disabled={loading}>Retry</button></div>}
      {!data && loading && <p role="status">Loading Growth…</p>}
      {notice && <div role="status" className="gr-box gr-row">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
      {data && <>
        <nav className="gr-nav" aria-label="Growth sections">
          {tabs.filter(name => name !== 'Outreach' || canApprove).map(name => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>
            {name}{name === 'Tasks' && pending > 0 && <span aria-label={pending + ' pending'}>{pending}</span>}
          </button>)}
        </nav>
        {lastError && <p role="alert">{lastError} {lastSuccess && 'Last successful audit · ' + when(lastSuccess)}</p>}
        {running && <p className="gr-note" role="status">The audit is in progress. This page refreshes automatically.</p>}
        {tab === 'Outreach' && canApprove && <Outreach/>}
        {tab === 'Agents' && nextAt && <p className="gr-note">Next audit · {when(nextAt)}</p>}
        {tab === 'Overview' && <>
          {report
            ? <Overview report={report} pending={pending} tasks={() => setTab('Tasks')} readiness={readiness} canApprove={canApprove}/>
            : <section className="gr-box">
                <h2>Waiting for the first report</h2>
                <p>{canRun ? 'Run an audit to check payments, review the catalogue and prepare tasks.' : 'A Growth operator can run the first audit.'}</p>
                <p className="gr-note">Sales and traffic will appear here once measured. Review provider access under Agents.</p>
              </section>}
        </>}
        {(tab === 'Tasks' || tab === 'Calendar') &&
          <TaskList key={tab} calendar={tab === 'Calendar'} tasks={tasks} actions={actions} agents={report?.agents || []}/>}
        {tab === 'Search & market' && <Research report={report} tasks={tasks} open={actions.open}/>}
        {tab === 'Agents' && <Agents report={report} readiness={readiness} tasks={tasks}/>}
        {selection?.task && <Review task={selection.task} disabled={busy} allowed={actions.canApprove}
          paused={!canRun} readiness={readiness} error={formError} close={() => select(null)}
          decide={decision => send('/tasks/' + encodeURIComponent(selection.task._id) + '/' + decision,
            { version: selection.task.updatedAt },
            { approve: 'Approval recorded. Check Tasks for the execution status.', reject: 'Task rejected.', complete: 'Completion recorded.' }[decision])}/>}
        {selection?.receipt && <Receipt close={() => select(null)} disabled={busy || !actions.canApprove}
          error={formError} submit={body => send('/receipts', body, 'Receipt submitted. Review it in Tasks before it counts.')}/>}
      </>}
    </div>
  );
}


function DailyBuyers({ report }) {
  const target = 50;
  return <section className="gr-box" style={{overflowX:'auto'}}>
    <h2>Daily paying customers</h2>
    {!report?.days?.length ? <p>Verified daily counts unavailable.</p> : <>
      <p className="gr-note">Goal of {target} per day · IST · Today is partial. Only verified payments count.
        Guest buyers are estimated by email or phone and counted once per day.
        Unidentified orders count only toward orders.</p>
      <table style={{width:'100%',textAlign:'left',lineHeight:2}}>
        <thead><tr><th>Date</th><th>Buyers</th><th>Orders</th><th>To goal</th><th>Unidentified</th></tr></thead>
        <tbody>{report.days.map((day,i) => <tr key={day.date}>
          <th scope="row">{day.date}{i === 0 ? ' (today)' : ''}</th>
          <td>{day.customers}</td><td>{day.orders}</td><td>{Math.max(0,target-day.customers)}</td><td>{day.unknown}</td>
        </tr>)}</tbody>
      </table>
      {report.excluded > 0 && <p>{report.excluded} receipts excluded during verification.</p>}
    </>}
  </section>;
}

function InstagramLinks() {
  const [copied,setCopied]=useState('');
  return <details style={{marginBlock:16}}>
    <summary style={{cursor:'pointer'}}>Instagram bio and story links</summary>
    <p className="gr-note">Use the link that matches your reel. Check Traffic channels for visits from Instagram. Visits are counted only with consent.</p>
    {[
      ['Mini book STL','/stl-files/hanuman-chalisa-mini-book','chalisa_stl',''],
      ['Free test print','/stl-files','free_fit_test','#sample'],
      ['Video invitations','/invitations/invitation-templates.html','invitations',''],
      ['NFC cards','/personalised-nfc','nfc','']
    ].map(([name,path,tag,anchor])=>{
      const url='https://snera.in'+path+'?utm_source=instagram&utm_medium=social&utm_campaign='+tag+anchor;
      return <p key={tag} style={{marginBlock:12,overflowWrap:'anywhere'}}><b>{name}</b> <button type="button" onClick={async()=>{
        try {await navigator.clipboard.writeText(url);setCopied(tag);} catch {setCopied('manual');}
      }}>{copied===tag?'Copied':'Copy link'}</button><br/><a href={url} target="_blank" rel="noreferrer">{url}</a></p>;
    })}
    {copied==='manual' && <p role="status">Select the link and copy it manually.</p>}
  </details>;
}

function StoreTraffic() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    API.get('/admin/store-traffic', { signal:ctrl.signal, timeout:12000 })
      .then(r => setData(r.data)).catch(() => { if (!ctrl.signal.aborted) setFailed(true); });
    return () => ctrl.abort();
  }, []);
  return <section className="gr-box" style={{overflowX:'auto'}}>
    <h2>Store visits &amp; WhatsApp clicks</h2>
    <InstagramLinks/>
    <p className="gr-note">IST · Today is partial. Only consenting sessions appear. A click opens WhatsApp and does not confirm a message.</p>
    {failed ? <p role="alert">Traffic report unavailable. Reload to retry.</p> : !data ? <p>Loading traffic…</p> : <>
      {!data.enabled && <p>Collection is off.</p>}
      <h3>Google Analytics tag loads</h3>
      <p className="gr-note">Daily totals after “Include Google” consent. Reporting began partway through 29 Dec 2026 IST. A single tag load can cover multiple page views. Only GA4 reports can confirm receipt of events.</p>
      {data.tagLoads == null ? <p>Google tag diagnostics unavailable.</p> : data.tagLoads.length ?
        <table style={{textAlign:'left',width:'100%',maxWidth:550,lineHeight:2}}>
          <thead><tr><th>Day (IST)</th><th>Loaded</th><th>Failed to load</th></tr></thead>
          <tbody>{data.tagLoads.map(r=><tr key={r.day}><td>{r.day}</td><td>{r.loaded}</td><td>{r.failed}</td></tr>)}</tbody>
        </table> : <p>No Google tag results reported for this period. This can happen without a Google opt-in or when reporting is blocked.</p>}
      <h3>Digital products by day</h3>
      <p className="gr-note">Consenting sessions with a page view, counted once per day across all digital pages. Repeat views count separately. Preview includes playing a sample or opening an editable design. Customise, HD review and Continue to payment each count sessions that clicked the corresponding control. HD review includes account entry. These clicks cannot confirm a payment. Check Digital Invitations → Orders for sales. HD click tracking began partway through 28 Dec 2026 IST. AI counts recognised assistant referrals, which may omit visits with hidden sources. WhatsApp counts clicks only. Web enquiries count successful forms.</p>
      {data.digitalTotals?.length ? [data.digitalTotals,data.digital].map((rows,i)=>{
        const table = <table style={{textAlign:'left',lineHeight:2,minWidth:820}}>
          <thead><tr><th>Day</th>{!!i && <th>Page</th>}<th>Sessions</th><th>Views</th><th>AI sessions</th><th>Preview</th><th>Customise</th><th>HD review</th><th>Continue to payment</th><th>WhatsApp</th><th>Web enquiries</th><th>Unconfirmed forms</th><th>Free STL clicks</th></tr></thead>
          <tbody>{rows.map(r=><tr key={r._id.day+r._id.page}><td>{r._id.day}</td>
            {!!i && <td><a href={r._id.page} target="_blank" rel="noreferrer">{r._id.page}</a></td>}
            <td>{r.sessions}</td><td>{r.views}</td><td>{r.ai}</td><td>{r.previews}</td><td>{r.edits}</td><td>{r._id.day<'2026-12-28'?'—':r.reviews??'—'}</td><td>{r._id.day<'2026-12-28'?'—':r.continues??'—'}</td><td>{r.clicks}</td><td>{r.enquiries}</td><td>{r.failedForms??'—'}</td><td>{r.samples??'—'}</td></tr>)}</tbody>
        </table>;
        return i ? <details key="pages"><summary style={{cursor:'pointer'}}>Individual digital pages</summary>{table}</details> : <div key="totals">{table}</div>;
      }) : <p>No opted-in digital activity recorded for this period.</p>}
      <h3>Shopping activity by day</h3>
      <p className="gr-note">Sessions with each action since expanded consent. Today and the previous seven days, IST. A missing payment response can also mean a pending order or a closed tab. Reconcile payments in Orders.</p>
      {data.days?.length ? <>
        <div style={{overflowX:'auto'}}><table style={{minWidth:940,lineHeight:2,textAlign:'left'}}>
          <thead><tr>{['Day','Visits','Product','Cart','Checkout','Payment opened','Verified response','Cart without checkout','Checkout without confirmation','WhatsApp','Web enquiries'].map(t=><th key={t}>{t}</th>)}</tr></thead>
          <tbody>{data.days.map(r=><tr key={r._id}>{['_id','visit','product','cart','checkout','payment_attempt','payment_verified','cartWithoutCheckout','checkoutWithoutPayment','whatsapp','enquiry'].map(k=><td key={k}>{r[k]}</td>)}</tr>)}</tbody>
        </table></div>
        <h3>Checkout issues and file downloads</h3>
        <p className="gr-note">Opted-in sessions by day. A session can hit more than one issue and still buy. “Closed” means the payment window was dismissed. A missing confirmation needs checking against Orders. Counts start when this update is installed.</p>
        <div style={{overflowX:'auto'}}><table style={{minWidth:960,lineHeight:2,textAlign:'left'}}>
          <thead><tr>{['Day','Form invalid','Order error','Gateway unavailable','Failed attempt','Closed','Payment under review','Retried','Unconfirmed enquiry','Free STL clicks','Kit orders started','Kit payment issues','ZIP received'].map(t=><th key={t}>{t}</th>)}</tr></thead>
          <tbody>{data.days.map(r=><tr key={r._id}>{['_id','checkout_validation_failed','order_create_failed','gateway_unavailable','payment_failed','payment_closed','payment_review','payment_retry','enquiry_failed','stl_download','stl_order','stl_payment_failed','stl_delivered'].map(k=><td key={k}>{r[k]??'—'}</td>)}</tr>)}</tbody>
        </table></div>
        {['channels','products'].map(group=><details key={group} style={{marginBlock:16}}>
          <summary style={{cursor:'pointer'}}>{group==='products'?'Individual product activity':'Traffic channels'} · {data[group]?.length || 0}</summary>
          <div style={{overflowX:'auto'}}><table style={{minWidth:600,width:'100%',lineHeight:2,textAlign:'left'}}>
            <thead><tr><th>{group==='products'?'Product':'Source'}</th><th>Sessions with visits</th><th>Product views</th><th>Cart</th><th>WhatsApp</th><th>Web enquiries</th></tr></thead>
            <tbody>{data[group]?.map(r=><tr key={r._id}><td>{group==='products'?<a href={'/product/'+r._id} target="_blank" rel="noreferrer">{r._id.replace(/-/g,' ')}</a>:r._id}</td><td>{r.visit}</td><td>{r.product}</td><td>{r.cart}</td><td>{r.whatsapp}</td><td>{r.enquiry}</td></tr>)}</tbody>
          </table></div>
        </details>)}
      </> : <p>Waiting for shoppers who opt into shopping activity measurement.</p>}
      {['stl','store'].map(key => <div key={key}>
        <h3>{key === 'stl' ? 'STL files' : 'Store including STL'}</h3>
        {!data[key]?.length ? <p>No measured activity in this period.</p> :
          <table style={{width:'100%',minWidth:530,textAlign:'left',lineHeight:2}}>
            <thead><tr><th>Period</th><th>Sessions</th><th>Views</th><th>Clicks</th><th>Sessions clicking</th><th>Rate</th></tr></thead>
            <tbody>{[...data[key+'Week'],...data[key]].map(r =>
              <tr key={r._id}><td>{r._id}</td><td>{r.sessions}</td><td>{r.views}</td><td>{r.clicks}</td>
              <td>{r.clicked}</td><td>{(100*r.clicked/r.sessions).toFixed(1)}%</td></tr>)}</tbody>
          </table>}
      </div>)}
    </>}
  </section>;
}

