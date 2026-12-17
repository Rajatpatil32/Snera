import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import API from '../utils/api';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';

/**
 * "Tell us what you need" — a small chat box available on every storefront page.
 * The visitor types a message and is taken straight to WhatsApp with that message pre-filled.
 * A copy also goes to the SNERA inbox (POST /api/enquiries), because a wa.me link only pre-fills the
 * chat — the visitor still has to press Send.
 *
 * Open it from anywhere with:  window.dispatchEvent(new CustomEvent('snera:open-chat'))
 */
const HIDDEN_ON = ['/checkout', '/order-success'];   // never distract from paying
const TEASER_KEY = 'snera-chat-teaser';

async function submitEnquiry(message, page) {
  try {
    // Start before switching apps. A small form body avoids a cross-origin preflight.
    const response = await fetch(API.getUri({ url: '/enquiries' }), {
      method: 'POST', keepalive: true, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', body: new URLSearchParams({ message, page, website: '' }),
    });
    return response.ok && (await response.json())?.ok === true;
  } catch {
    return false;
  }
}

export default function EnquiryChat() {
  const { pathname } = useLocation();
  const [open, setOpen]     = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [text, setText]     = useState('');
  const [status, setStatus] = useState('idle');
  const inFlight = useRef(false);
  const inputRef = useRef(null);

  // Open from anywhere (e.g. the homepage "Can't find it? Ask us" link)
  useEffect(() => {
    const openChat = () => { setOpen(true); setTeaser(false); };
    window.addEventListener('snera:open-chat', openChat);
    return () => window.removeEventListener('snera:open-chat', openChat);
  }, []);

  // One gentle nudge per visit
  useEffect(() => {
    let seen = true;
    try { seen = !!window.sessionStorage.getItem(TEASER_KEY); } catch (_) { /* storage blocked */ }
    if (seen) return undefined;
    const t = setTimeout(() => {
      setTeaser(true);
      try { window.sessionStorage.setItem(TEASER_KEY, '1'); } catch (_) { /* ignore */ }
    }, 9000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    if (inputRef.current) inputRef.current.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (HIDDEN_ON.includes(pathname)) return null;

  const message = text.trim();
  const canSend = message.length >= 2 && status !== 'pending';
  const send = (e) => {
    e.preventDefault();
    if (!canSend || inFlight.current) return;
    inFlight.current = true;
    setStatus('pending');
    submitEnquiry(message, pathname).then(accepted => {
      inFlight.current = false;
      setStatus(accepted ? 'received' : 'unconfirmed');
      if (accepted) {
        setText('');
        trackGrowth('enquiry');
      }
    });
    // Keep the handoff synchronous with the tap. A website-only retry must not reopen WhatsApp.
    if (status !== 'unconfirmed') {
      window.open(buildWhatsAppUrl(message, pathname), '_blank', 'noopener,noreferrer');
      trackGrowth('whatsapp');
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !e.repeat) send(e);
  };

  return (
    <>
      <style>{`
        .snera-chat-launcher { position: fixed; right: 1rem; bottom: 1rem; z-index: 900; display: flex; align-items: center; gap: .55rem;
          border: 0; border-radius: 999px; padding: .85rem 1.15rem; cursor: pointer; color: #fff; background: var(--gradient, #6c5ce7);
          box-shadow: 0 8px 24px rgba(0,0,0,.2); font: 600 .8rem var(--sans, inherit); }
        .snera-chat-teaser { position: fixed; right: 1rem; bottom: 4.6rem; z-index: 900; max-width: 240px; background: var(--white, #fff); color: var(--ink, #111);
          border: 1px solid var(--sand, #eee); border-radius: 14px; padding: .8rem 2rem .8rem .9rem; font-size: .8rem; line-height: 1.45; box-shadow: 0 8px 24px rgba(0,0,0,.12); }
        .snera-chat-panel { position: fixed; right: 1rem; bottom: 1rem; z-index: 1050; width: 360px; max-height: calc(100vh - 2rem); display: flex; flex-direction: column;
          background: var(--white, #fff); border: 1px solid var(--sand, #eee); border-radius: 18px; overflow: hidden; box-shadow: 0 18px 50px rgba(0,0,0,.25); }
        @media (max-width: 768px) {
          .snera-chat-launcher { bottom: 5.4rem; }          /* clear the homepage "Design Your Tee" bar */
          .snera-chat-teaser { bottom: 9rem; }
        }
        @media (max-width: 480px) {
          .snera-chat-launcher span.lbl { display: none; }
          .snera-chat-panel { left: .5rem; right: .5rem; bottom: .5rem; width: auto; }
        }
      `}</style>

      {!open && teaser && (
        <div className="snera-chat-teaser" role="status">
          Not sure what to pick? Tell us what you need.
          <button type="button" aria-label="Dismiss" onClick={() => setTeaser(false)}
            style={{ position: 'absolute', top: 4, right: 8, border: 0, background: 'transparent', cursor: 'pointer', fontSize: '1.1rem', color: 'var(--stone)' }}>×</button>
        </div>
      )}

      {!open && (
        <button type="button" className="snera-chat-launcher" aria-label="Tell us what you need — open chat"
          onClick={() => { setOpen(true); setTeaser(false); }}>
          <span aria-hidden="true">💬</span><span className="lbl">Tell us what you need</span>
        </button>
      )}

      {open && (
        <section className="snera-chat-panel" role="dialog" aria-label="Tell us what you need">
          <header style={{ display: 'flex', alignItems: 'center', gap: '.7rem', padding: '.9rem 1rem', color: '#fff', background: 'var(--gradient, #6c5ce7)' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: '.92rem' }}>Tell us what you need</div>
              <div style={{ fontSize: '.68rem', opacity: .85 }}>SNERA · custom tees &amp; personalised gifts</div>
            </div>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)}
              style={{ border: 0, background: 'transparent', color: '#fff', fontSize: '1.4rem', lineHeight: 1, cursor: 'pointer' }}>×</button>
          </header>

          <div style={{ padding: '1rem', background: 'var(--off, #fafafa)', display: 'grid', gap: '.6rem' }}>
            <div style={{ maxWidth: '88%', padding: '.6rem .85rem', fontSize: '.85rem', lineHeight: 1.45, borderRadius: '14px 14px 14px 2px', background: 'var(--white, #fff)', border: '1px solid var(--sand, #eee)', color: 'var(--ink, #111)' }}>
              Hi! 👋 Tell us what you’re looking for — a custom T-shirt, a personalised gift, a bulk order — and we’ll continue the chat with you on WhatsApp.
            </div>
            {status !== 'idle' && (
              <div role="status" style={{ maxWidth: '88%', padding: '.6rem .85rem', fontSize: '.8rem', lineHeight: 1.45, borderRadius: '14px 14px 14px 2px', background: 'var(--white, #fff)', border: '1px solid var(--sand, #eee)', color: 'var(--ink, #111)' }}>
                {status === 'pending' && 'Sending a copy to SNERA…'}
                {status === 'received' && 'SNERA received your enquiry. Press Send in WhatsApp to start the chat.'}
                {status === 'unconfirmed' && 'We couldn’t confirm the website copy. If you sent your message in WhatsApp, no need to retry.'}
              </div>
            )}
          </div>

          <form onSubmit={send} style={{ padding: '.8rem 1rem', borderTop: '1px solid var(--sand, #eee)', display: 'grid', gap: '.6rem' }}>
            <textarea ref={inputRef} value={text} onChange={e => { setText(e.target.value); setStatus('idle'); }} onKeyDown={onKeyDown} rows={3}
              maxLength={1000} minLength={2} readOnly={status === 'pending'}
              aria-label="Your message" placeholder="Type your message… e.g. I want 20 mugs with our logo"
              className="form-textarea" style={{ resize: 'none' }} />
            {message.length === 1 && <small role="status">Please type at least 2 characters.</small>}
            <button type="submit" className="btn" disabled={!canSend}
              style={{ background: '#25D366', color: '#fff', justifyContent: 'center', opacity: canSend ? 1 : .55 }}>
              {status === 'unconfirmed' ? 'Retry website copy only' : 'Send on WhatsApp →'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
