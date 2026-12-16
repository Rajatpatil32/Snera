import React, { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { label, rupees, SafeLink, when } from './GrowthReports';

const statuses = ['pending', 'approved', 'running', 'completed', 'rejected', 'expired', 'failed', 'uncertain'];
const statusNames = { pending: 'Pending approval', uncertain: 'Check outcome' };
const statusName = status => statusNames[status] || label(status);
const methods = { instagram: 'Instagram photo', manual: 'Manual task', seo: 'Apply SEO changes', receipt: 'Verify receipt' };

function State({ status }) {
  return <span className={'gr-pill gr-' + status}>{statusName(status)}</span>;
}

export function TaskList({ tasks, actions, agents, calendar }) {
  const [filter, setFilter] = useState(calendar || !tasks.some(t => t.status === 'pending') ? '' : 'pending');
  const [agent, setAgent] = useState('');
  const available = calendar ? tasks.filter(t => t.kind === 'social') : tasks;
  const visible = available.filter(t => (!agent || t.agent === agent) && (!filter || t.status === filter));
  if (calendar) visible.sort((a, b) => new Date(a.scheduledFor) - new Date(b.scheduledFor));
  else visible.sort((a, b) => b.priority - a.priority || new Date(b.createdAt) - new Date(a.createdAt));
  const name = id => agents.find(a => a.id === id)?.name || label(id);
  return <section className="gr-box">
    <div className="gr-row">
      <h2>{calendar ? 'Content calendar' : 'Tasks & approvals'}</h2>
      {!calendar && actions.canApprove && <button onClick={actions.add}>Add offline receipt</button>}
    </div>
    <p className="gr-note">{calendar
      ? 'Planned times are in India time. Open a draft for its script, photo and caption.'
      : 'Priority 5 is highest. Open a task to check its evidence, proposed action and approval status.'}</p>
    <div className="gr-buttons">
      <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Task status">
        <option value="">All statuses ({available.length})</option>
        {statuses.map(s => <option key={s} value={s}>{statusName(s)} ({available.filter(t => t.status === s).length})</option>)}
      </select>
      {!calendar && <select value={agent} onChange={e => setAgent(e.target.value)} aria-label="Agent">
        <option value="">All agents</option>
        {[...new Set(available.map(t => t.agent))].map(id => <option key={id} value={id}>{name(id)}</option>)}
      </select>}
    </div>
    {!visible.length && <p className="gr-note">No {calendar ? 'content' : 'tasks'} in this view.</p>}
    {visible.map(task => <article className="gr-task" key={task._id}>
      <div>
        <small>{calendar ? when(task.scheduledFor) : name(task.agent) + ' · Priority ' + task.priority} · {methods[task.mode]}</small>
        <h3>{task.title}</h3>
        <p>{task.reason}</p>
      </div>
      <State status={task.status}/>
      <button aria-label={'Open ' + task.title} onClick={() => actions.open(task)}>
        {task.status === 'pending' && actions.canApprove ? 'Review' : 'Details'} →
      </button>
    </article>)}
  </section>;
}

function Panel({ title, close, children, disabled }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el.showModal) el.showModal();
    else el.setAttribute('open', '');
    return () => el.close?.();
  }, []);
  return <dialog className="gr-modal" ref={ref} aria-labelledby="gr-title"
    onCancel={e => { e.preventDefault(); if (!disabled) close(); }}>
    <div className="gr-row">
      <h2 id="gr-title">{title}</h2>
      <button disabled={disabled} onClick={close}>Close</button>
    </div>
    {children}
  </dialog>;
}

function Details({ task }) {
  const p = task.payload;
  if (task.kind === 'receipt') return <dl className="gr-fields">
    <div><dt>Order</dt><dd><Link to={'/admin/orders/' + p.orderId}>{p.orderId} →</Link></dd></div>
    <div><dt>Payment method</dt><dd>{p.method === 'cod' ? 'COD' : 'WhatsApp'}</dd></div>
    <div><dt>Reference</dt><dd>{p.reference}</dd></div>
    <div><dt>Collected</dt><dd>{rupees(p.amountPaise)} · {when(p.paidAt)}</dd></div>
  </dl>;
  if (task.kind === 'seo') return <dl className="gr-fields">
    <div><dt>Product</dt><dd><SafeLink url={'/product/' + p.slug}/></dd></div>
    <div><dt>Proposed title</dt><dd>{p.title}</dd></div>
    <div><dt>Proposed meta description</dt><dd>{p.description}</dd></div>
    <div><dt>Product version</dt><dd>{when(p.expectedUpdatedAt)}</dd></div>
  </dl>;
  if (task.kind === 'social') return <div className="gr-fields">
    {p.imageUrl && /^https:\/\/cdn\.snera\.in\/images\//i.test(p.imageUrl) &&
      <img width="180" src={p.imageUrl} referrerPolicy="no-referrer" alt="Preview of the Instagram post"/>}
    <SafeLink url={p.imageUrl}/>
    {task.mode === 'instagram' && /\.(webp|png)$/i.test(p.imageUrl) &&
      <p>Instagram will receive a 1080 × 1080 JPEG with white padding where needed. The full design stays visible.</p>}
    <h3>Draft caption</h3><p>{p.caption}</p>
    <h3>Draft Reel script · planning only</h3><p>{p.script}</p>
    <SafeLink url={p.link}/>
  </div>;
  return <div className="gr-fields">
    <ol>{p.steps?.map((step, i) => <li key={i}>{step}</li>)}</ol>
    <SafeLink url={p.link}/>
  </div>;
}

const explanations = {
  manual: 'Approval only adds this task to your work list. Complete the steps yourself and record the result here.',
  instagram: 'Approval authorises the worker to publish the photo and exact caption to Instagram at the scheduled time, or immediately if due.',
  seo: 'Approval authorises the worker to change this product’s SEO fields on SNERA.',
  receipt: 'Verify the amount, date and reference against proof of payment. Once verified, this sale can count towards the target.',
};
const approvalLabels = {
  manual: 'Approve manual task',
  instagram: 'Approve Instagram publishing',
  seo: 'Approve SEO changes',
  receipt: 'Approve verified receipt',
};

function observed(metric, value) {
  if (!Number.isFinite(value)) return '—';
  if (metric === 'revenuePaise') return rupees(value);
  if (metric === 'conversionRate') return value + '%';
  return value.toLocaleString('en-IN');
}

export function Review({ task, disabled, allowed, readiness, close, decide, error, paused }) {
  const [confirmed, setConfirmed] = useState(false);
  const { mode, kind, status, payload, scheduledFor, target } = task;
  const manual = mode === 'manual' && status === 'approved';
  const pending = status === 'pending';
  const supported = mode === 'manual'
    ? ['action', 'social', 'seo'].includes(kind)
    : ({ instagram: 'social', seo: 'seo', receipt: 'receipt' })[mode] === kind;
  const ready = supported && !!task.updatedAt && !!payload && (!pending || !paused) &&
    (mode !== 'instagram' || (target && payload.caption && payload.imageUrl && scheduledFor)) &&
    ((mode !== 'instagram' && mode !== 'seo') || readiness[mode]);
  const outcome = task.outcome;
  return <Panel title={task.title} {...{ close, disabled }}>
    <div className="gr-row"><State status={status}/><span>{methods[mode]}{target && mode !== 'manual' && ' · ' + target}</span></div>
    <p>{task.reason}</p>
    {scheduledFor && kind === 'social' && <p>Scheduled for {when(scheduledFor)}</p>}
    {payload && supported ? <Details task={task}/> : <p role="alert">Task content unavailable. Refresh to review.</p>}
    {!!task.metric && <p className="gr-note">Measure · {label(task.metric)}</p>}
    {task.approvedAt && <p className="gr-note">Approved · {when(task.approvedAt)}</p>}
    {task.completedAt && <p className="gr-note">Completed · {when(task.completedAt)}</p>}
    {task.result?.message && <p>{task.result.message}</p>}
    {outcome && <p>Observed in the 7 days before and after · {observed(outcome.metric, outcome.before)} → {observed(outcome.metric, outcome.after)}. Other changes may have affected these results.</p>}
    {status === 'uncertain' && <p role="alert">Check the destination before taking any further action. A previous attempt may have succeeded.</p>}
    {status === 'approved' && allowed &&
      <button disabled={disabled} onClick={() => decide('reject')}>Withdraw approval</button>}
    {(pending || manual) && allowed && <>
      {task.expiresAt && <p className="gr-note">Review by {when(task.expiresAt)}</p>}
      {ready ? <label className="gr-confirm">
        <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={disabled}/>
        <span>{manual ? 'I completed these steps outside Growth.' : explanations[mode]}</span>
      </label> : <p role="alert">Approval unavailable. Check the integration, worker and task details.</p>}
      <div className="gr-buttons">
        {pending && <button onClick={() => decide('reject')} disabled={disabled}>Reject</button>}
        <button className="gr-main" disabled={disabled || !confirmed || !ready}
          onClick={() => decide(manual ? 'complete' : 'approve')}>{manual ? 'Mark complete' : approvalLabels[mode] || 'Approve'}</button>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </Panel>;
}

export function Receipt({ close, disabled, error, submit }) {
  const [warning, setWarning] = useState('');
  function save(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const orderId = form.get('orderId').trim().replace(/^https:\/\/snera\.in\/admin\/orders\//, '');
    const amountPaise = Math.round(Number(form.get('amount')) * 100);
    const date = new Date(form.get('paidAt') + ':00+05:30');
    if (!/^[a-f\d]{24}$/i.test(orderId)) return setWarning('Paste the order page link or its 24-character ID.');
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) return setWarning('Enter the full amount collected.');
    if (!Number.isFinite(+date) || +date > Date.now()) return setWarning('Choose a valid payment date in the past.');
    setWarning('');
    submit({ orderId, amountPaise, paidAt: date.toISOString(), reference: form.get('reference').trim() });
  }
  return <Panel title="Add offline receipt" {...{ close, disabled }}>
    <p>For COD and WhatsApp payments only. Check the actual payment first. Keep customer details out of the reference.</p>
    <form className="gr-receipt" onSubmit={save}>
      <label>Admin order link or ID<input name="orderId" required/></label>
      <label>Receipt reference<input name="reference" required minLength={4} maxLength={80}/></label>
      <label>Received amount in ₹<input name="amount" required type="number" min="0.01" step="0.01"/></label>
      <label>Payment time in India<input name="paidAt" required type="datetime-local"/></label>
      {(warning || error) && <p role="alert">{warning || error}</p>}
      <button className="gr-main" disabled={disabled}>Submit for review</button>
    </form>
  </Panel>;
}
