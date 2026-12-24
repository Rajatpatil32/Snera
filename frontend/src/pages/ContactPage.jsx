import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';
import { WA_LABEL, whatsAppLink } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';
import API from '../utils/api';

const CONTACT_EMAIL = 'contact@snera.in';
const emptyForm = { name: '', email: '', subject: '', message: '' };
const subjectLabel = element => element.elements.namedItem('subject').selectedOptions[0].textContent;

const greetingTypes = new Map(Object.entries({
  snow:'Christmas greeting like the Snowfall sample', gold:'New Year greeting like the Golden sky sample', disco:'party invitation like the Midnight club sample',
  custom:'custom greeting or invitation', christmas:'Christmas greeting video', newyear:'New Year 2027 greeting video',
  party:'New Year’s Eve party invitation', business:'business greeting with my logo', memories:'couple or family memories video',
  wedding:'wedding or engagement invitation', birthday:'birthday invitation', occasion:'custom celebration invitation'
}));

export default function ContactPage() {
  const { state, search } = useLocation();
  const greeting = greetingTypes.get(new URLSearchParams(search).get('greeting'));
  useEffect(() => {
    if (greeting) document.getElementById('design-request')?.scrollIntoView?.({block:'start'});
    else window.scrollTo(0, 0);
  }, [greeting]);
  const [form, setForm] = useState(() => typeof state?.productDraft === 'string'
    ? {...emptyForm, subject:'product', message:state.productDraft.slice(0,1000)}
    : greeting ? {...emptyForm,subject:'design',message:'Hi SNERA! Please share options, pricing and timing for a '+greeting+'.'} : emptyForm);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const pending = status === 'pending';
  const inFlight = useRef(false);
  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    setStatus('idle');
    setError('');
  };

  const openDraft = (element) => {
    if (inFlight.current || !element.reportValidity()) return;
    const subject = subjectLabel(element);
    const body = [form.message.trim(), '', form.name.trim(), form.email.trim()].join('\r\n');
    // Leave the form intact in case this device has no default mail app.
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    if (e.nativeEvent.submitter?.value === 'draft') return openDraft(e.currentTarget);
    const name = form.name.trim();
    const email = form.email.trim();
    const message = form.message.trim();
    if (name.length < 2 || name.length > 80) return setError('Enter a name with 2 to 80 characters.');
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address.');
    if (!form.subject) return setError('Choose a subject.');
    if (message.length < 2 || message.length > 1000) return setError('Enter a message with 2 to 1,000 characters.');

    inFlight.current = true;
    setStatus('pending');
    setError('');
    try {
      const { data } = await API.post('/enquiries', {
        source: 'contact', name, email, interest: subjectLabel(e.currentTarget),
        message, page: '/contact', website: '',
      }, { timeout: 25000 });
      if (data?.ok !== true) throw new Error('Enquiry unconfirmed');
      setForm(emptyForm);
      setStatus('received');
    } catch {
      setStatus('idle');
      setError('We couldn’t confirm your enquiry. Your message is still here. Try again or open an email draft.');
      return;
    } finally {
      inFlight.current = false;
    }
    trackGrowth('enquiry', undefined, state?.productSlug);
  };

  const schemas = useSEO({
    type: 'webpage',
    pageUrl: '/contact',
    pageName: 'Contact SNERA for Orders & Product Support',
    pageDescription: "Get in touch with SNERA's team. We respond within 24–48 hours, Monday–Saturday.",
    datePublished: '2025-05-01',
    breadcrumbs: [
      { name: 'Home', url: '/' },
      { name: 'Contact', url: '/contact' },
    ],
  });

  const inputStyle = {
    width: '100%',
    border: '1px solid var(--sand)',
    padding: '.85rem 1rem',
    fontFamily: 'var(--sans)',
    fontSize: '1rem',
    fontWeight: 300,
    background: 'var(--white)',
    color: 'var(--ink)',
    transition: 'border-color var(--t)',
  };

  const labelStyle = {
    fontSize: '.62rem',
    letterSpacing: '.2em',
    textTransform: 'uppercase',
    fontWeight: 500,
    color: 'var(--stone)',
    display: 'block',
    marginBottom: '.5rem',
  };

  return (
    <>
      <SEOHead
        title="Contact Us | SNERA"
        description="Get in touch with SNERA's team. We respond within 24–48 hours, Monday–Saturday."
        url="https://snera.in/contact"
        schemas={schemas}
      />
    <div style={{ background: 'var(--white)', minHeight: '100vh', paddingTop: 'var(--nav-h)' }}>
      {/* Header */}
      <div style={{ background: 'var(--off)', borderBottom: '1px solid var(--sand)', padding: 'clamp(3rem,6vw,5rem) 0' }}>
        <div className="container">
          <span className="label">Get In Touch</span>
          <h1 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: 'clamp(2rem,5vw,3.5rem)', letterSpacing: '-.01em', marginTop: '.5rem' }}>
            Contact Us
          </h1>
          <p style={{ fontSize: '.85rem', color: 'var(--stone2)', marginTop: '1rem', maxWidth: '50ch', lineHeight: 1.8 }}>
            We'd love to hear from you. Whether it's a question about an order, a product, or just a hello — we're here.
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="container" style={{ padding: 'clamp(2.5rem,5vw,4rem) clamp(1.25rem,4vw,3rem)' }}>
        <div className="contact-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '4rem', alignItems: 'start' }}>

          {/* Left: Contact Info */}
          <div>
            <div style={{ marginBottom: '2.5rem' }}>
              <span className="label">Email</span>
              <p style={{ fontSize: '.9rem', color: 'var(--ink)' }}>
                <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: 'var(--accent)' }}>{CONTACT_EMAIL}</a>
              </p>
              <p style={{ fontSize: '.78rem', color: 'var(--stone2)', marginTop: '.35rem' }}>
                We respond within 24–48 hours on business days.
              </p>
            </div>

            <div style={{ marginBottom: '2.5rem' }}>
              <span className="label">WhatsApp</span>
              <p style={{ fontSize: '.9rem' }}>
                <a href={whatsAppLink()} target="_blank" rel="noopener noreferrer"
                  onClick={() => trackGrowth('whatsapp')} style={{ color: 'var(--accent)' }}>
                  {WA_LABEL}
                </a>
              </p>
            </div>

            <div style={{ marginBottom: '2.5rem' }}>
              <span className="label">Business Hours</span>
              <p style={{ fontSize: '.85rem', color: 'var(--ink)', lineHeight: 1.8 }}>
                Monday – Saturday<br />
                10:00 AM – 6:00 PM IST
              </p>
            </div>

            <div style={{ marginBottom: '2.5rem' }}>
              <span className="label">Order Support</span>
              <p style={{ fontSize: '.78rem', color: 'var(--stone2)', lineHeight: 1.8 }}>
                For order tracking, returns, and exchanges, please have your order number ready when reaching out.
              </p>
            </div>

            <div>
              <span className="label">Quick Links</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
                {[
                  ['Track Your Order', '/track-order'],
                  ['Return & Refund Policy', '/refund-policy'],
                  ['Shipping Policy', '/shipping-policy'],
                ].map(([label, href]) => (
                  <a key={label} href={href} style={{ fontSize: '.8rem', color: 'var(--stone2)', textDecoration: 'underline', transition: 'color var(--t)' }}>
                    {label}
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Contact Form */}
          <div>
            <form id="design-request" onSubmit={handleSubmit} style={{ scrollMarginTop:'150px',display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {greeting && <div><h2>Request a custom design</h2><p>Include your preferred language, event date and when you need the video. We’ll reply by email with the next steps.</p></div>}
              <div className="contact-name-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label htmlFor="contact-name" style={labelStyle}>Name</label>
                  <input
                    type="text"
                    id="contact-name" name="name"
                    autoComplete="name" maxLength={80} disabled={pending}
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Your name"
                    required
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" style={labelStyle}>Email</label>
                  <input
                    type="email"
                    id="contact-email" name="email"
                    autoComplete="email" maxLength={254} disabled={pending}
                    value={form.email}
                    onChange={handleChange}
                    placeholder="your@email.com"
                    required
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" style={labelStyle}>Subject</label>
                <select
                  id="contact-subject" name="subject"
                  disabled={pending}
                  value={form.subject}
                  onChange={handleChange}
                  required
                  style={{ ...inputStyle, cursor: 'pointer' }}
                >
                  <option value="">Select a subject</option>
                  <option value="order">Order Inquiry</option>
                  <option value="return">Return / Refund</option>
                  <option value="shipping">Shipping Query</option>
                  <option value="product">Product Question</option>
                  <option value="design">Custom video greeting or invitation</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor="contact-message" style={labelStyle}>Message</label>
                <textarea
                  id="contact-message" name="message"
                  maxLength={1000} disabled={pending}
                  value={form.message}
                  onChange={handleChange}
                  placeholder="Tell us how we can help..."
                  required
                  rows={6}
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
              </div>

              <p style={{ fontSize: '.82rem', lineHeight: 1.5 }}>
                Send directly from this page, or open a draft in your email app and press Send there.
              </p>
              {error && <p role="alert">{error}</p>}
              {status === 'received' && <p role="status">SNERA received your enquiry. We’ll reply by email.</p>}
              <div className="contact-actions">
                <button type="submit" className="btn btn-dark" disabled={pending}>
                  {pending ? 'Sending…' : 'Send to SNERA'}
                </button>
                <button type="submit" value="draft" className="btn btn-outline" disabled={pending}
                  onClick={event => {
                    // Keep drafts separate even on browsers without SubmitEvent.submitter.
                    event.preventDefault();
                    openDraft(event.currentTarget.form);
                  }}>
                  Open email draft
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <section className="container" style={{maxWidth:820,lineHeight:1.75,paddingBlock:'2rem'}}><h2>What to include in your message</h2><h3>Questions before ordering</h3><p style={{marginBottom:'1rem'}}>Choose Product Question and paste the link to the item you are considering. Include the colour, size or design you selected. For a phone case, send the model name from Settings. Leave out the serial number and device identifiers. For a frame, give us the available wall or shelf measurements and tell us whether you are comparing a print with a mounted model.</p><h3>Orders and deliveries</h3><p style={{marginBottom:'1rem'}}>For an existing purchase, choose Order Inquiry and include the order number and the item that needs attention. If the question concerns a shipment, choose Shipping Query and tell us the latest tracking update and the date it appeared. For a parcel containing several items, list which ones arrived and which ones you are asking about. Avoid posting your address in a public comment.</p><h3>Returns and product concerns</h3><p style={{marginBottom:'1rem'}}>Choose Return or Refund and describe what you received, the date of delivery and how the item differs from your order. Keep the packaging and photographs available. If a picture would help, ask us how to share it privately. Check the refund policy for eligibility and exclusions before sending an item back.</p><h3>Digital orders and custom projects</h3><p style={{marginBottom:'1rem'}}>For an invitation, include the template name and the step where you need help, such as preview, payment or download. For a custom project, send the quantity, the date you need it and a short description of the artwork. Keep private guest information out of the initial message. Never include passwords, verification codes or full payment card numbers.</p><p style={{marginBottom:'1rem'}}>If you use the email draft option, check the recipient and press send in your email app. Opening a draft alone does not deliver the message.</p></section>
      <style>{`
        .contact-actions { display: flex; flex-wrap: wrap; gap: .75rem; }
        .contact-actions .btn { min-height: 46px; justify-content: center; padding-inline: 1rem; }
        .contact-actions .btn:disabled { opacity: .65; cursor: wait; }
        @media (max-width: 768px) {
          .contact-grid, .contact-name-grid { grid-template-columns: minmax(0, 1fr) !important; }
          .contact-actions { flex-direction: column; }
        }
      `}</style>
    </div>
    </>
  );
}
