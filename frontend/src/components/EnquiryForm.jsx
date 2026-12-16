import React, { useState } from 'react';
import API from '../utils/api';
import { buildWhatsAppUrl, normalizePhone } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';

/**
 * "Tell us what you need" — the visitor describes the product they want and is taken straight to a
 * WhatsApp chat with SNERA, pre-filled. The same details are also sent to the SNERA inbox
 * (POST /api/enquiries) so the lead is not lost if they never press Send in WhatsApp.
 */
export default function EnquiryForm({ options = [] }) {
  const [form, setForm]   = useState({ name: '', phone: '', interest: '', quantity: '', message: '', website: '' });
  const [error, setError] = useState('');
  const [sent, setSent]   = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = (e) => {
    e.preventDefault();
    const phone = normalizePhone(form.phone);
    if (form.name.trim().length < 2) return setError('Please enter your name');
    if (!phone)                      return setError('Please enter a valid 10-digit mobile number');
    setError('');

    // Open WhatsApp synchronously (inside the click) so mobile/popup blockers allow it;
    // the inbox copy is fire-and-forget and never blocks the visitor.
    const url = buildWhatsAppUrl({ ...form, phone });
    window.open(url, '_blank', 'noopener');
    if (!form.website) trackGrowth('whatsapp');
    API.post('/enquiries', { ...form, phone })
      .then(({ data }) => { if (data?.ok && !form.website) trackGrowth('enquiry'); }).catch(() => {});
    setSent(true);
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Product enquiry" style={{ display: 'grid', gap: '1rem' }}>
      {/* Honeypot — real visitors never see or fill this */}
      <input type="text" name="website" value={form.website} onChange={e => set('website', e.target.value)}
        tabIndex={-1} autoComplete="off" aria-hidden="true"
        style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />

      <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '1rem' }}>
        <div className="form-group">
          <label className="form-label" htmlFor="enq-name">Your name *</label>
          <input id="enq-name" className="form-input" value={form.name} onChange={e => set('name', e.target.value)} autoComplete="name" placeholder="e.g. Asha" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="enq-phone">Mobile number *</label>
          <input id="enq-phone" className="form-input" type="tel" inputMode="tel" value={form.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" placeholder="10-digit number" />
        </div>
      </div>

      <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '1rem' }}>
        <div className="form-group">
          <label className="form-label" htmlFor="enq-interest">What are you looking for?</label>
          <select id="enq-interest" className="form-select" value={form.interest} onChange={e => set('interest', e.target.value)}>
            <option value="">Select a product…</option>
            {options.map(o => <option key={o} value={o}>{o}</option>)}
            <option value="Bulk / corporate order">Bulk / corporate order</option>
            <option value="Something else">Something else</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="enq-qty">Quantity (optional)</label>
          <input id="enq-qty" className="form-input" inputMode="numeric" value={form.quantity} onChange={e => set('quantity', e.target.value)} placeholder="e.g. 1, 10, 50" />
        </div>
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="enq-msg">Tell us about your idea (optional)</label>
        <textarea id="enq-msg" className="form-textarea" rows={3} value={form.message} onChange={e => set('message', e.target.value)}
          placeholder="Design, text or logo, colours, occasion, deadline…" />
      </div>

      {error && <p role="alert" style={{ color: '#b3261e', fontSize: '.8rem', margin: 0 }}>{error}</p>}

      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="submit" className="btn btn-dark">Continue on WhatsApp →</button>
        {sent && (
          <span role="status" style={{ fontSize: '.8rem', color: 'var(--stone)' }}>
            WhatsApp should have opened with your message — press <b>Send</b> there to start the chat.
          </span>
        )}
      </div>
    </form>
  );
}
