import React, { useEffect, useState } from 'react';
import API from '../../utils/api';

const date = new Intl.DateTimeFormat('en-IN', {
  timeZone:'Asia/Kolkata', day:'numeric', month:'short', hour:'numeric', minute:'2-digit',
});
const labels = {contact:'Contact form', checkout:'Checkout request', chat:'Website chat'};

function Messages() {
  const [request, setRequest] = useState({before:null});
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(false);
    setResult(null);
    API.get('/enquiries/admin', { signal, timeout:10000, params:{before:request.before} })
      .then(({data}) => {
        if (!Array.isArray(data?.items)) throw Error();
        if (!signal.aborted) setResult(data);
      }).catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [request]);

  if (error) return <p role="alert">Couldn’t load enquiries. <button type="button" onClick={()=>setRequest({...request})}>Retry enquiries</button></p>;
  if (!result) return <p role="status">Loading enquiries…</p>;
  return <>
    <p>Website submissions in the last 30 days · IST. A WhatsApp click alone doesn’t send a message.</p>
    <div className="dash-actions">
      <button type="button" onClick={()=>setRequest({before:null})}>{request.before ? 'Newest enquiries' : 'Refresh enquiries'}</button>
      {result.next && <button type="button" onClick={()=>setRequest({before:result.next})}>Older enquiries</button>}
    </div>
    {!result.items.length && <p>No {request.before ? 'older ' : ''}website enquiries recorded.</p>}
    {result.items.map(item=><article key={item._id}>
      <p><strong>{item.interest || labels[item.source]}</strong> · <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></p>
      <p>{[item.name, item.email, item.phone].filter(Boolean).join(' · ') || 'No contact details supplied'}</p>
      {item.quantity && <p>Quantity requested · {item.quantity}</p>}
      {item.message && <p>{item.message}</p>}
      <small>{item.page && item.page + ' · '}{item.notified === true ? 'Email copy accepted by provider' :
        item.notified === false ? 'Email copy failed. Follow up from this inbox.' : 'Email copy unconfirmed'}</small>
    </article>)}
  </>;
}

// Load personal details only on request and remove them on close or sign-out.
export default function EnquiryInbox() {
  const [open, setOpen] = useState(false);
  return <section className="dash-enquiries" aria-labelledby="website-enquiries">
    <div className="dash-heading">
      <h2 id="website-enquiries">Website enquiries</h2>
      <button type="button" aria-expanded={open} aria-controls="enquiry-list" onClick={()=>setOpen(!open)}>
        {open ? 'Hide enquiries' : 'View enquiries'}
      </button>
    </div>
    <div id="enquiry-list" hidden={!open}>{open && <Messages/>}</div>
  </section>;
}
