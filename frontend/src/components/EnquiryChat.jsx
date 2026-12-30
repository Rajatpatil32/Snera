import React, { useEffect, useRef, useState } from 'react';
import { useNfcEnquiryRoute } from '../utils/nfcRoute';
import { submitEnquiry } from '../utils/enquiry';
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

export default function EnquiryChat() {
  const nfcRoute = useNfcEnquiryRoute();
  const {pathname,search,tech}=nfcRoute;
  const routeKey = pathname+search;
  const currentPath = useRef(routeKey);
  currentPath.current = routeKey;
  const [open, setOpen]     = useState(false);
  const [text, setText]     = useState('');
  const [status, setStatus] = useState('idle');
  const inFlight = useRef(false);
  const inputRef = useRef(null);

  // Open from anywhere (e.g. the homepage "Can't find it? Ask us" link)
  useEffect(() => {
    const openChat = () => { setOpen(true); };
    window.addEventListener('snera:open-chat', openChat);
    return () => window.removeEventListener('snera:open-chat', openChat);
  }, []);

  useEffect(() => {
    const onWhatsApp = () => trackGrowth('whatsapp');
    window.addEventListener('snera:whatsapp', onWhatsApp);
    return () => window.removeEventListener('snera:whatsapp', onWhatsApp);
  }, []);

  // The shared public widget also serves pages outside React.
  useEffect(() => {
    setOpen(false);
    setText('');
    setStatus('idle');
    window.dispatchEvent(new Event('snera:help-route'));
  }, [pathname,search,tech]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    const origin = document.activeElement;
    inputRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, [open]);

  if (HIDDEN_ON.includes(pathname)) return null;

  const message = text.trim();
  const canSend = message.length >= 2 && (tech || status !== 'pending');
  const send = (e) => {
    e.preventDefault();
    if (!canSend) return;
    if (tech) {
      window.open(buildWhatsAppUrl(message, pathname,nfcRoute), '_blank', 'noopener,noreferrer');
      trackGrowth('whatsapp');
      setStatus('whatsapp');
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setStatus('pending');
    submitEnquiry({ message, page: pathname }).then(accepted => {
      inFlight.current = false;
      if (currentPath.current !== routeKey) return;
      setStatus(accepted ? 'received' : 'unconfirmed');
      if (accepted) {
        setText('');
        trackGrowth('enquiry');
      } else trackGrowth('enquiry_failed');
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
        .snera-chat-launcher { position:fixed; right:16px; bottom:16px; z-index:20; border:0; border-radius:24px; background:#176447; color:white; padding:12px 20px; cursor:pointer; }
        body[data-snera-help] .snera-chat-launcher { display:none; }
        .snera-chat-panel { position: fixed; right: 1rem; bottom: 1rem; z-index: 1050; width: 360px; max-height: calc(100vh - 2rem); display: flex; flex-direction: column;
          background: var(--white, #fff); border: 1px solid var(--sand, #eee); border-radius: 18px; overflow: hidden; box-shadow: 0 18px 50px rgba(0,0,0,.25); }
        @media (max-width: 480px) {
          .snera-chat-panel { left: .5rem; right: .5rem; bottom: .5rem; width: auto; }
        }
      `}</style>

      {!open && <button type="button" className="snera-chat-launcher" aria-label="Tell us what you need — open chat" onClick={() => setOpen(true)}>Chat</button>}
      {open && (
        <section className="snera-chat-panel" role="dialog" aria-label="Tell us what you need">
          <header style={{ display: 'flex', alignItems: 'center', gap: '.7rem', padding: '.9rem 1rem', color: '#fff', background: 'var(--gradient, #6c5ce7)' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: '.92rem' }}>Tell us what you need</div>
              <div style={{ fontSize: '.68rem', opacity: .85 }}>{tech ? 'SNERA Tech Team · personalised NFC' : 'SNERA · custom tees & personalised gifts'}</div>
            </div>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)}
              style={{ border: 0, background: 'transparent', color: '#fff', fontSize: '1.4rem', lineHeight: 1, cursor: 'pointer' }}>×</button>
          </header>

          <div style={{ padding: '1rem', background: 'var(--off, #fafafa)', display: 'grid', gap: '.6rem' }}>
            <div style={{ maxWidth: '88%', padding: '.6rem .85rem', fontSize: '.85rem', lineHeight: 1.45, borderRadius: '14px 14px 14px 2px', background: 'var(--white, #fff)', border: '1px solid var(--sand, #eee)', color: 'var(--ink, #111)' }}>
              Can’t find what you’re looking for? Tell us what you have in mind. Let’s bring your idea to life.
            </div>
            {status !== 'idle' && (
              <div role="status" style={{ maxWidth: '88%', padding: '.6rem .85rem', fontSize: '.8rem', lineHeight: 1.45, borderRadius: '14px 14px 14px 2px', background: 'var(--white, #fff)', border: '1px solid var(--sand, #eee)', color: 'var(--ink, #111)' }}>
                {status === 'whatsapp' && 'Your chat is pre-filled. Press Send in WhatsApp to share your enquiry with the tech team.'}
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
              {status === 'unconfirmed' ? 'Retry website copy only' : 'Connect on WhatsApp →'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}

