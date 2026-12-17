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
            ? <Overview report={report} pending={pending} tasks={() => setTab('Tasks')} readiness={readiness}/>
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
