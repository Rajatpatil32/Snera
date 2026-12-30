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
  "film-christmas":"custom video inspired by the Christmas wishes · Home for Christmas sample",
  "film-newyear":"custom video inspired by the New Year 2027 · Sparklers at midnight sample",
  "film-party":"custom video inspired by the New Year’s Eve party · Meet us at Midnight sample",
  "film-business":"custom video inspired by the Corporate wishes · A note of thanks sample",
  "film-memories":"custom video inspired by the Family memory film · Our year sample",
  "film-royal-vows":"custom video inspired by the Wedding · Royal Vows sample",
  "film-blush-bloom":"custom video inspired by the Wedding · Blush & Bloom sample",
  "film-emerald-elegance":"custom video inspired by the Wedding · Emerald Elegance sample",
  "film-heritage-wedding":"custom video inspired by the Wedding · Heritage Celebrations sample",
  "film-garden-wedding":"custom video inspired by the Wedding · Garden of Love sample",
  "film-nikah":"custom video inspired by the Wedding · Noor-e-Nikah sample",
  "film-ring-affair":"custom video inspired by the Engagement · A Ring Affair sample",
  "film-golden-promise":"custom video inspired by the Engagement · Golden Promise sample",
  "film-enchanted-rings":"custom video inspired by the Engagement · Enchanted Rings sample",
  "film-birthday-dream":"custom video inspired by the Birthday · Birthday Dream sample",
  "film-little-party":"custom video inspired by the Birthday · A Little Party sample",
  "film-birthday-royal":"custom video inspired by the Birthday · Royal Birthday sample",
  "film-little-miracle":"custom video inspired by the Baby Shower · Little Miracle sample",
  "film-moon-and-stars":"custom video inspired by the Baby Shower · Moon & Stars sample",
  "film-godh-bharai":"custom video inspired by the Baby Shower · Golden Blessings sample",
  "film-date-in-bloom":"custom video inspired by the Save the Date · Date in Bloom sample",
  "film-mark-the-date":"custom video inspired by the Save the Date · Mark the Date sample",
  "film-divine-light":"custom video inspired by the Festivals & Pooja · Divine Light sample",
  "film-festive-glow":"custom video inspired by the Festivals & Pooja · Festive Glow sample",
  "film-reception":"custom video inspired by the Reception · Evening of Elegance sample",
  "film-mehndi":"custom video inspired by the Mehndi · Mehndi Ki Raat sample",
  "film-haldi":"custom video inspired by the Haldi · Sunshine Haldi sample",
  "film-roka":"custom video inspired by the Roka · A Beautiful Beginning sample",
  "film-anniversary":"custom video inspired by the Anniversary · Forever Together sample",
  "film-naming":"custom video inspired by the Naming Ceremony · Named with Love sample",
  "film-house":"custom video inspired by the House Warming · A New Home sample",
  "film-mundan":"custom video inspired by the Mundan · Little Blessings sample",
  "film-thread":"custom video inspired by the Thread Ceremony · Sacred Thread sample",
  "film-inauguration":"custom video inspired by the Inauguration · New Beginnings sample",
  "film-retirement":"custom video inspired by the Retirement · A New Chapter sample",
  "film-annaprashan":"custom video inspired by the Annaprashan · First Taste of Joy sample",
  "film-cradle":"custom video inspired by the Cradle Ceremony · Welcome Little One sample",
  "film-rajput-saga":"custom video inspired by the Rajasthani Wedding · Palace of Promises sample",
  "film-bengali-shubho":"custom video inspired by the Bengali Wedding · Shubho Bibaho sample",
  "film-punjabi-phulkari":"custom video inspired by the Punjabi Wedding · Phulkari Forever sample",
  "film-tamil-temple":"custom video inspired by the Tamil Wedding · Temple of Love sample",
  "film-south-indian":"custom video inspired by the South Indian Wedding · Jasmine & Vows sample",
  "film-christian-garden":"custom video inspired by the Christian Wedding · Graceful Vows sample",
  "film-nikah-noor":"custom video inspired by the Muslim Wedding · Noor of Nikah sample",
  "film-hindi-royal":"custom video inspired by the Hindi Wedding · Shubh Vivah sample",
  "film-gujarati-ganesh":"custom video inspired by the Gujarati Wedding · Lagna Utsav sample",
  "film-marathi-mangal":"custom video inspired by the Marathi Wedding · Mangal Vivah sample",
  "film-buddhist-mandala":"custom video inspired by the Buddhist Wedding · Lotus Vows sample",
  "film-hindu-mandap":"custom video inspired by the Hindu Wedding · Sacred Mandap sample",
  "film-mayra":"custom video inspired by the Mayra Ceremony · Mayra Celebration sample",
  "film-chandla":"custom video inspired by the Chandla Vidhi · Chandla Vidhi sample",
  "film-kanku":"custom video inspired by the Kanku Pagla · Kanku Pagla sample",
  "film-jal":"custom video inspired by the Jal Vidhi · Jal Vidhi sample",
  "film-sakharpuda":"custom video inspired by the Sakharpuda · Sweet Beginnings sample",
  "film-gol-dhana":"custom video inspired by the Gol Dhana · Gol Dhana sample",
  "film-baat-pakki":"custom video inspired by the Baat Pakki · A Promise Sealed sample",
  "film-seemantham":"custom video inspired by the Seemantham · Jasmine Blessings sample",
  "film-simant":"custom video inspired by the Simant Sanskar · Simant Sanskar sample",
  "film-godh":"custom video inspired by the Godh Bharai · Godh Bharai sample",
  "film-ear-piercing":"custom video inspired by the Ear Piercing Ceremony · Tiny Jewels sample",
  "film-half-saree":"custom video inspired by the Half Saree Function · Blossoming Grace sample",
  "film-announcement":"custom video inspired by the Announcement · Wonderful News sample",
  "film-dhoti":"custom video inspired by the Dhoti Ceremony · Sacred Cloth Ceremony sample",
  "film-dhund":"custom video inspired by the Dhund Utsav · Dhund Celebration sample",
  "film-chhathi":"custom video inspired by the Chhathi Ceremony · Baby Blessings sample",
  "film-upnayan":"custom video inspired by the Upnayan Sanskar · Sacred Beginnings sample",
  "film-janmashtami":"custom video inspired by the Janmashtami · Krishna Celebration sample",
  "film-rath-yatra":"custom video inspired by the Rath Yatra · Journey of Devotion sample",
  "film-teej":"custom video inspired by the Teej · Swing of Spring sample",
  "film-onam":"custom video inspired by the Onam · Pookalam Festival sample",
  "film-ganesh":"custom video inspired by the Ganesh Chaturthi · Ganesh Utsav sample",
  "film-mata":"custom video inspired by the Mata Ki Chowki · Divine Blessings sample",
  "film-akhand":"custom video inspired by the Akhand Path · Sacred Reading sample",
  "film-pooja":"custom video inspired by the Pooja · Prayers & Light sample",
  "film-diwali":"custom video inspired by the Diwali · Festival of Lights sample",
  "film-anniversary-gold":"custom video inspired by the Anniversary · Golden Years sample",
  "film-roka-punjabi":"custom video inspired by the Roka · A New Bond sample",
  "film-reception-luxe":"custom video inspired by the Reception · Reception under Stars sample",
  snow:'Christmas greeting like the Snowfall sample', gold:'New Year greeting like the Golden sky sample', disco:'party invitation like the Midnight club sample',
  custom:'custom greeting or invitation', christmas:'Christmas greeting video', newyear:'New Year 2027 greeting video',
  party:'New Year’s Eve party invitation', business:'business greeting with my logo', memories:'couple or family memories video',
  wedding:'wedding or engagement invitation', birthday:'birthday invitation', occasion:'custom celebration invitation'
}));

export default function ContactPage() {
  const { state, search } = useLocation();
  const greeting = greetingTypes.get(new URLSearchParams(search).get('greeting'));
  useEffect(() => {
    if (greeting || state?.productDraft) document.getElementById('design-request')?.scrollIntoView?.({block:'start'});
    else window.scrollTo(0, 0);
  }, [greeting, state?.productDraft]);
  const quick = Boolean(greeting || state?.productDraft);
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
        message, page: greeting ? '/custom-greetings' : '/contact', website: '',
      }, { timeout: 25000 });
      if (data?.ok !== true) throw new Error('Enquiry unconfirmed');
      setForm({...emptyForm,subject:quick ? form.subject : ''});
      setStatus('received');
    } catch {
      setStatus('idle');
      trackGrowth('enquiry_failed');
      setError('We couldn’t confirm your enquiry. Your message is still here. Try again or open an email draft.');
      return;
    } finally {
      inFlight.current = false;
    }
    trackGrowth('enquiry', undefined, state?.productSlug, greeting ? '/custom-greetings' : undefined);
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
              {greeting && <div><h2>Get a free video quote</h2><p>Your sample is selected. Add your deadline or language if you like. We’ll confirm price and timing by email.</p></div>}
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

              <div hidden={quick && Boolean(form.subject)}>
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
                  rows={quick ? 3 : 6}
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
                  {pending ? 'Sending…' : greeting ? 'Request my quote' : 'Send to SNERA'}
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
