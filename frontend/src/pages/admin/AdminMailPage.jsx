import React, { useEffect, useRef, useState } from 'react';
import API from '../../utils/api';
import './AdminMailPage.css';

const BASE = '/admin/mail';
const MAIL_TIMEOUT = 45000;
const icons = {
  compose: 'M13 6 18 11 M5 14 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L10 19l-6 1z',
  inbox: 'M3 12 6 5h12l3 7v7H3z M3 12h5l2 3h4l2-3h5',
  sent: 'M3 3l18 9-18 9 3-9z M6 12h15',
  refresh: 'M20 4v6h-6 M4 20v-6h6 M4 9a8.5 8.5 0 0 1 16 1 M20 15A8.5 8.5 0 0 1 4 14',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z M15 15l6 6',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12 M18 6 6 18',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  reply: 'M10 5 3 12l7 7v-4c5 0 9 1 11 5 0-7-3-11-11-11z',
  paperclip: 'M21 11 11 21a6 6 0 0 1-8-8L14 2a4 4 0 0 1 6 6L9 19a2.1 2.1 0 0 1-3-3l10-10',
};
function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>;
}
function displayDate(value, full = false) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return '';
  const now = new Date();
  const time = { hour: 'numeric', minute: '2-digit' };
  const day = { day: 'numeric', month: 'short' };
  if (full) return date.toLocaleString('en-IN', { ...day, year: 'numeric', ...time });
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString('en-IN', time);
  return date.toLocaleDateString('en-IN', date.getFullYear() === now.getFullYear() ? day : { ...day, year: '2-digit' });
}
function problem(e, fallback) {
  if (e.response?.status === 401) return 'Your session has expired. Sign in again.';
  const error = e.response?.data?.error;
  return typeof error === 'string' ? error : fallback;
}

function Compose({ address, reply, onClose, onSent }) {
  const dialog = useRef(null);
  const inFlight = useRef(false);
  const requestId = useRef(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const [to, setTo] = useState(reply?.replyTo || '');
  const original = reply?.subject || '(No subject)';
  const [subject, setSubject] = useState(reply ? (/^re:/i.test(original) ? original : 'Re: ' + original).slice(0, 160) : '');
  const [body, setBody] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    element.querySelector(reply ? 'textarea' : 'input').focus();
    return () => element.close();
  }, [reply]);

  function close() {
    if (!inFlight.current && (!dirty || window.confirm('Discard this unsent email?'))) onClose();
  }
  function edit(setter) {
    return e => {
      setter(e.target.value);
      setDirty(true);
      requestId.current = null;
    };
  }
  async function submit(e) {
    e.preventDefault();
    if (inFlight.current || !to.trim() || !subject.trim() || !body.trim()) return;
    if (!window.crypto?.randomUUID) {
      setFailure('Use a current browser over HTTPS to send mail.');
      return;
    }
    inFlight.current = true;
    setSending(true);
    setFailure('');
    // Reuse the request ID for retries unless the admin edits the message.
    if (!requestId.current) requestId.current = window.crypto.randomUUID();
    try {
      const { data } = await API.post(BASE + '/send', {
        to: to.trim(), subject: subject.trim(), text: body.trim(),
        requestId: requestId.current, ...(reply && { replyId: reply.id }),
      }, { timeout: 120000 });
      if (!data?.ok) throw new Error('Unconfirmed');
      onSent(data.warning || (data.saved === false ? 'Message sent, but a copy could not be saved to Sent.' : 'Message sent.'));
    } catch (error) {
      setFailure(problem(error, 'Delivery could not be confirmed. Check Sent before trying again.'));
      inFlight.current = false;
      setSending(false);
    }
  }

  return <dialog ref={dialog} className="sm-compose" aria-labelledby="sm-compose-title"
    onCancel={e => { e.preventDefault(); close(); }}>
    <form onSubmit={submit}>
      <div className="sm-line">
        <h2 id="sm-compose-title">{reply ? 'Reply' : 'New message'}</h2>
        <button type="button" className="sm-icon" aria-label="Close" disabled={sending} onClick={close}><Icon name="close"/></button>
      </div>
      <div className="sm-field"><span>From</span><bdi>{address}</bdi></div>
      <label className="sm-field"><span>To</span>
        <input type="email" autoComplete="off" placeholder="recipient@example.com" required readOnly={!!reply}
          maxLength={254} disabled={sending} value={to} onChange={edit(setTo)} />
      </label>
      {reply && <div className="sm-reply-note">This reply will go to <bdi>{to}</bdi>. Check that it matches the intended recipient.</div>}
      <label className="sm-field"><span>Subject</span>
        <input required maxLength={160} disabled={sending} value={subject} onChange={edit(setSubject)} />
      </label>
      <textarea aria-label="Message" required maxLength={10000} placeholder="Write your message…"
        disabled={sending} value={body} onChange={edit(setBody)} />
      {failure && <div className="sm-alert" role="alert">{failure}</div>}
      <div className="sm-line sm-actions">
        <button className="sm-btn" disabled={sending} type="button" onClick={close}>Cancel</button>
        <button className="sm-btn sm-primary" disabled={sending || !to.trim() || !subject.trim() || !body.trim()}>
          <Icon name="sent"/>{sending ? 'Sending…' : 'Send email'}
        </button>
      </div>
    </form>
  </dialog>;
}

export default function AdminMailPage() {
  const [blocked, setBlocked] = useState('');
  useEffect(() => {
    // Unmount the mailbox, including open drafts, when access is lost.
    const sessionChanged = event => {
      if (event.key === 'snera_admin_token' || event.key === null) {
        setBlocked('Your admin session changed. Sign in again to open email.');
      }
    };
    const interceptor = API.interceptors.response.use(undefined, error => {
      if (error.config?.url?.startsWith(BASE + '/') && [401, 403].includes(error.response?.status)) {
        setBlocked(problem(error, 'Mailbox access is unavailable.'));
      }
      return Promise.reject(error);
    });
    window.addEventListener('storage', sessionChanged);
    return () => {
      API.interceptors.response.eject(interceptor);
      window.removeEventListener('storage', sessionChanged);
    };
  }, []);
  if (blocked) return <div className="sm-mail"><p className="sm-alert" role="alert">{blocked}</p>
    <a href="/admin/login">Sign in again</a></div>;
  return <Mailbox/>;
}

function Mailbox() {
  const [account, setAccount] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [statusReload, setStatusReload] = useState(0);
  const [folder, setFolder] = useState('inbox');
  const [term, setTerm] = useState('');
  const [q, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [listError, setListError] = useState('');
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [savingFlag, setSavingFlag] = useState(false);
  const [flagError, setFlagError] = useState('');
  const [compose, setCompose] = useState(null);
  const [notice, setNotice] = useState('');
  const reader = useRef(null);
  const currentView = useRef(null);
  const inbox = folder === 'inbox';
  const label = inbox ? 'Inbox' : 'Sent';

  useEffect(() => {
    const controller = new AbortController();
    setStatusError('');
    API.get(BASE + '/status', { signal: controller.signal, timeout: MAIL_TIMEOUT })
      .then(({ data }) => { if (!controller.signal.aborted) setAccount(data); })
      .catch(err => { if (!controller.signal.aborted) setStatusError(problem(err, 'Could not load the mailbox settings.')); });
    return () => controller.abort();
  }, [statusReload]);

  useEffect(() => {
    if (!account?.canRead) return;
    const controller = new AbortController();
    setListError('');
    setResult(null);
    const options = { signal: controller.signal, timeout: MAIL_TIMEOUT };
    const request = q ? API.post(BASE + '/search', { folder, page, q }, options)
      : API.get(BASE + '/messages', { params: { folder, page }, ...options });
    request
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (page > 1 && !data.items.length) setPage(1);
        else setResult({ ...data, folder });
      })
      .catch(err => { if (!controller.signal.aborted) setListError(problem(err, 'Could not load messages.')); });
    return () => controller.abort();
  }, [folder, page, q, reload, account]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const { signal } = controller;
    currentView.current = signal;
    reader.current?.focus();
    API.get(BASE + '/messages/' + encodeURIComponent(selected), { params: { folder }, signal, timeout: MAIL_TIMEOUT })
      .then(({ data }) => {
        if (signal.aborted) return;
        setMessage(data);
        if (folder === 'inbox' && data.unread) updateFlag(data.id, false);
      })
      .catch(err => { if (!signal.aborted) setDetailError(problem(err, 'Could not open this message.')); });
    return () => controller.abort();
  }, [selected, folder]);

  async function updateFlag(id, unread) {
    // Finish the flag change if the reader opens another email, but only update the original view.
    const signal = currentView.current;
    setFlagError('');
    setSavingFlag(true);
    try {
      await API.post(BASE + '/read', { id, unread, folder: 'inbox' }, { timeout: MAIL_TIMEOUT });
      setResult(prev => prev?.folder === 'inbox' ? { ...prev, items: prev.items.map(item => item.id === id ? { ...item, unread } : item) } : prev);
      if (!signal.aborted) setMessage(prev => prev?.id === id ? { ...prev, unread } : prev);
    } catch (err) {
      if (!signal.aborted) setFlagError(problem(err, 'Could not change read status. Refresh to check.'));
    } finally {
      if (!signal.aborted) setSavingFlag(false);
    }
  }
  function select(id) {
    if (id === selected) return;
    setSelected(id);
    setMessage(null);
    setDetailError('');
    setFlagError('');
    setSavingFlag(false);
  }
  function browse(nextPage, query) {
    select(null);
    setPage(nextPage);
    setTerm(query);
    setQuery(query);
    setReload(n => n + 1);
  }
  function sent(text) {
    setCompose(null);
    setNotice(text);
    if (!inbox) browse(1, '');
  }
  function write(reply) {
    setNotice('');
    setCompose({ reply });
  }
  const total = result?.total || 0;
  const size = result?.pageSize || 20;
  const start = (page - 1) * size;

  return <section className="sm-mail" aria-label="Email">
    <div className="sm-line sm-top">
      <div><h1 className="admin-title">Email</h1>{account?.address && <div className="sm-address">{account.address}</div>}</div>
      <button className="sm-btn sm-primary" disabled={!account?.canSend} onClick={() => write()}>
        <Icon name="compose"/>Compose
      </button>
    </div>
    {notice && <div className="sm-notice sm-line" role="status">{notice}
      <button aria-label="Dismiss" className="sm-icon" onClick={() => setNotice('')}><Icon name="close"/></button>
    </div>}
    {!account?.canRead || !account?.canSend ? (
      <div className="sm-setup">
        {statusError || (!account ? 'Checking mailbox settings…' :
          !account.canRead && !account.canSend ? 'Ask your server administrator to connect the store mailbox for incoming and outgoing email.' :
          !account.canRead ? 'Sending is available. Connect incoming mail to view Inbox and Sent.' : 'Reading is available. Connect outgoing mail to compose and reply.')}
        {(account || statusError) && <button className="sm-btn" onClick={() => setStatusReload(n => n + 1)}>Check again</button>}
      </div>
    ) : null}
    {account?.canRead && <div className={'sm-window' + (selected ? ' sm-open' : '')}>
      <div className="sm-left">
        <div className="sm-folders">
          {['inbox', 'sent'].map(name => <button key={name} aria-pressed={folder === name} onClick={() => {
            if (folder !== name) { setFolder(name); browse(1, ''); }
          }}><Icon name={name}/>{name === 'inbox' ? 'Inbox' : 'Sent'}</button>)}
          <button className="sm-icon" aria-label="Refresh messages" title="Refresh" onClick={() => browse(page, q)}><Icon name="refresh"/></button>
        </div>
        <form className="sm-search" role="search" onSubmit={e => { e.preventDefault(); browse(1, term.trim()); }}>
          <input aria-label="Search mail" type="search" maxLength={100} value={term} onChange={e => setTerm(e.target.value)} placeholder={inbox ? "Sender or subject" : "Recipient or subject"}/>
          {q && <button type="button" className="sm-icon" aria-label="Clear search" onClick={() => browse(1, '')}><Icon name="close"/></button>}
          <button className="sm-icon" aria-label="Search" title="Search"><Icon name="search"/></button>
        </form>
        <div className="sm-list" aria-label={label}>
          {listError ? <div className="sm-empty" role="alert">{listError}<button className="sm-btn" onClick={() => browse(page, q)}>Try again</button></div> :
            !result ? <div className="sm-empty" role="status">Loading messages…</div> :
            !total ? <div className="sm-empty" role="status"><Icon name={folder}/>{q ? 'No matching messages' : inbox ? 'Your inbox is empty' : 'No sent messages yet'}</div> :
            result.items.map(item => <button key={item.id} className={'sm-item' + (inbox && item.unread ? ' sm-unread' : '')}
              aria-current={selected === item.id} onClick={() => select(item.id)}>
              <span className="sm-line">
                <bdi>{inbox && item.unread && <span aria-label="Unread" role="img" className="sm-dot"/>}
                  {inbox ? item.from || 'Unknown sender' : 'To: ' + (item.to || 'Unknown recipient')}</bdi>
                <time title={displayDate(item.date, true)}>{displayDate(item.date)}</time>
              </span>
              <bdi>{item.subject || '(No subject)'}</bdi>
            </button>)}
        </div>
        {total > 0 && <div className="sm-line sm-pager">
          <span>{start + 1}–{Math.min(start + size, total)} of {total}</span>
          <div>
            <button className="sm-icon" aria-label="Previous page" disabled={page === 1} onClick={() => browse(page - 1, q)}><Icon name="prev"/></button>
            <button className="sm-icon" aria-label="Next page" disabled={start + size >= total} onClick={() => browse(page + 1, q)}><Icon name="next"/></button>
          </div>
        </div>}
      </div>
      <article className="sm-detail" tabIndex={-1} ref={reader} key={selected || 'empty'} aria-label="Message">
        {selected && <div className="sm-line sm-tools">
          <button className="sm-icon" onClick={() => select(null)} aria-label={'Back to ' + label} title={'Back to ' + label}><Icon name="prev"/></button>
          {message && inbox && <>
            <button className="sm-btn" disabled={savingFlag} onClick={() => updateFlag(message.id, !message.unread)}>
              {message.unread ? 'Mark as read' : 'Mark as unread'}
            </button>
            <button className="sm-btn sm-primary" disabled={!account.canSend || !message.replyTo} onClick={() => write(message)}><Icon name="reply"/>Reply</button>
          </>}
        </div>}
        {flagError && <div className="sm-alert" role="alert">{flagError}</div>}
        {detailError ? <div className="sm-empty" role="alert">{detailError}</div> :
          !message ? <div className="sm-empty" role="status"><Icon name="mail"/>{selected ? 'Opening message…' : 'Select a message to read it here'}</div> :
          <div className="sm-letter">
            <h2 dir="auto">{message.subject || '(No subject)'}</h2>
            <time>{displayDate(message.date, true)}</time>
            <dl>
              <dt>From</dt><dd><bdi>{message.from || 'Unknown sender'}</bdi></dd>
              <dt>To</dt><dd><bdi>{message.to || 'Undisclosed recipients'}</bdi></dd>
              {inbox && <><dt>Reply to</dt><dd><bdi>{message.replyTo || 'No valid reply address'}</bdi></dd></>}
            </dl>
            <div className="sm-body" dir="auto">{message.text || 'No readable text in this message.'}</div>
            {message.truncated && <p className="sm-note">Open webmail to read the full message.</p>}
            {message.attachments?.length > 0 && <div className="sm-note">
              <strong><Icon name="paperclip"/> Attachments</strong> · View in webmail
              <ul>{message.attachments.map((file, i) => <li key={i}><bdi>{file}</bdi></li>)}</ul>
            </div>}
          </div>}
      </article>
    </div>}
    {compose && <Compose address={account.address} reply={compose.reply} onClose={() => setCompose(null)} onSent={sent}/>}
  </section>;
}
