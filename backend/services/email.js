/**
 * SNERA Email Service
 * Sends transactional emails via Nodemailer (SMTP / Gmail / Brevo)
 * Configure via .env
 */

const { storeCanonical } = require('./productUrls');

let brevo;
function getBrevo() {
  if (!brevo) {
    const sdk = require('sib-api-v3-sdk');
    sdk.ApiClient.instance.authentications['api-key'].apiKey = process.env.BREVO_API_KEY;
    brevo = new sdk.TransactionalEmailsApi();
  }
  return brevo;
}

function createTransporter() {
  const nodemailer = require('nodemailer');
  const auth = { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS };
  const options = {
    auth, disableFileAccess: true, disableUrlAccess: true,
    connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 30000,
  };
  if (process.env.EMAIL_SERVICE === 'gmail') {
    return nodemailer.createTransport({ ...options, service: 'gmail' });
  }

  const port = Number(process.env.SMTP_PORT || '587');
  const secure = port === 465 || process.env.SMTP_SECURE === 'true';
  // GoDaddy on 465 starts TLS immediately. Submission on 587 upgrades via STARTTLS.
  return nodemailer.createTransport({
    ...options, host: process.env.SMTP_HOST, port, secure, requireTLS: !secure,
  });
}

const fmtAmount = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format;
const withPaise = new Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2}).format;
const fmtINR = n => (Number.isInteger(Number(n)) ? fmtAmount : withPaise)(n);
const esc = (value) => String(value ?? '').replace(/[&<>"]/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[c]);

const { getCourierTrackingUrl } = require('./courierTracking');

// ─── HTML Email Template ──────────────────────────────────────────────────────
function buildOrderConfirmationHTML(order) {
  const siteUrl = process.env.FRONTEND_URL || 'https://snera.in';
  const trackUrl = `${siteUrl}/track-order?order=${encodeURIComponent(order.orderNumber)}`;

  const itemRows = order.items.map(item => `
    <tr>
      <td style="padding:12px 16px;border-bottom:1px solid #F2F0EB;font-size:13px;color:#2E2D29;">
        ${esc(item.name)}
        ${item.size ? `<div style="font-size:11px;color:#A09D96;margin-top:2px;">Size: ${esc(item.size)}</div>` : ''}
        ${item.colour ? `<div style="font-size:11px;color:#A09D96;margin-top:2px;">Colour: ${esc(item.colour)}</div>` : ''}
        ${item.customisation ? `<div style="font-size:11px;color:#6B685F;margin-top:4px;white-space:pre-line;"><b>Your customisation:</b> ${esc(item.customisation)}</div>` : ''}
        ${item.customisationLater ? `<div style="font-size:11px;color:#6B685F;margin-top:4px;"><b>Design / photo:</b> you will send it on WhatsApp</div>` : ''}
      </td>
      <td style="padding:12px 16px;border-bottom:1px solid #F2F0EB;font-size:13px;color:#2E2D29;text-align:center;">${esc(item.qty)}</td>
      <td style="padding:12px 16px;border-bottom:1px solid #F2F0EB;font-size:13px;color:#2E2D29;text-align:right;font-weight:500;">${fmtINR(item.price * item.qty)}</td>
    </tr>
  `).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Order Confirmed — SNERA</title>
</head>
<body style="margin:0;padding:0;background:#F8F7F4;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">

<table width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F4;padding:40px 20px;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <!-- Header -->
        <tr>
          <td style="background:#1C1B18;padding:32px 40px;text-align:center;">
            <div style="font-family:Georgia,serif;font-size:28px;font-weight:400;letter-spacing:6px;color:#FFFFFF;text-transform:uppercase;">SNERA</div>
            <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:rgba(255,255,255,0.5);margin-top:6px;">Premium Essentials</div>
          </td>
        </tr>

        <!-- Order confirmed banner -->
        <tr>
          <td style="background:#FFFFFF;padding:40px 40px 28px;border-bottom:1px solid #F2F0EB;">
            <div style="display:inline-block;width:48px;height:48px;background:#EBF5EE;border-radius:50%;text-align:center;line-height:48px;margin-bottom:16px;">
              <span style="font-size:22px;">✓</span>
            </div>
            <h1 style="margin:0 0 8px;font-family:Georgia,serif;font-size:26px;font-weight:400;color:#1C1B18;letter-spacing:-0.5px;">Order Confirmed</h1>
            <p style="margin:0;font-size:13px;color:#7A776F;line-height:1.7;">
              Thank you, <strong style="color:#1C1B18;">${esc(order.customer.name)}</strong>. Your order has been placed and we're preparing it with care.
            </p>
          </td>
        </tr>

        <!-- Order number + track CTA -->
        <tr>
          <td style="background:#FFFFFF;padding:24px 40px;border-bottom:1px solid #F2F0EB;">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#F8F7F4;border:1px solid #E8E4DC;padding:16px 20px;">
                  <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#A09D96;margin-bottom:4px;">Order Number</div>
                  <div style="font-family:Georgia,serif;font-size:22px;font-weight:400;color:#1C1B18;letter-spacing:1px;">${esc(order.orderNumber)}</div>
                </td>
                <td width="20"></td>
                <td align="right" valign="middle">
                  <a href="${esc(trackUrl)}" style="display:inline-block;background:#1C1B18;color:#FFFFFF;font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:500;padding:12px 24px;text-decoration:none;">Track Order →</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Items table -->
        <tr>
          <td style="background:#FFFFFF;padding:28px 40px 0;">
            <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#A09D96;margin-bottom:14px;">Items Ordered</div>
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #F2F0EB;">
              <thead>
                <tr style="background:#F8F7F4;">
                  <th style="padding:10px 16px;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#A09D96;text-align:left;font-weight:500;">Product</th>
                  <th style="padding:10px 16px;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#A09D96;text-align:center;font-weight:500;">Qty</th>
                  <th style="padding:10px 16px;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#A09D96;text-align:right;font-weight:500;">Amount</th>
                </tr>
              </thead>
              <tbody>${itemRows}</tbody>
            </table>
          </td>
        </tr>

        <!-- Totals -->
        <tr>
          <td style="background:#FFFFFF;padding:0 40px 28px;">
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #F2F0EB;border-top:none;">
              <tr>
                <td style="padding:10px 16px;font-size:12px;color:#7A776F;">Subtotal</td>
                <td style="padding:10px 16px;font-size:12px;color:#7A776F;text-align:right;">${fmtINR(order.subtotal)}</td>
              </tr>
              ${order.discount > 0 ? `<tr>
                <td style="padding:10px 16px;color:#146442">Coupon ${esc(order.couponCode)}</td>
                <td style="padding:10px 16px;color:#146442;text-align:right">−${fmtINR(order.discount)}</td>
              </tr>` : ''}
              <tr>
                <td style="padding:10px 16px;font-size:12px;color:#7A776F;border-top:1px solid #F2F0EB;">Shipping</td>
                <td style="padding:10px 16px;font-size:12px;color:#7A776F;text-align:right;border-top:1px solid #F2F0EB;">${order.shippingFee === 0 ? '<span style="color:#3D7A56;">Free</span>' : fmtINR(order.shippingFee)}</td>
              </tr>
              <tr style="background:#F8F7F4;">
                <td style="padding:14px 16px;font-size:14px;font-weight:600;color:#1C1B18;border-top:2px solid #E8E4DC;">${order.payment?.status === 'paid' ? 'Total Paid' : 'Order total'}</td>
                <td style="padding:14px 16px;font-size:14px;font-weight:600;color:#1C1B18;text-align:right;border-top:2px solid #E8E4DC;">${fmtINR(order.total)}</td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Shipping address -->
        <tr>
          <td style="background:#FFFFFF;padding:0 40px 32px;border-bottom:1px solid #F2F0EB;">
            <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#A09D96;margin-bottom:10px;">Shipping To</div>
            <div style="font-size:13px;color:#2E2D29;line-height:1.8;">
              <strong>${esc(order.customer.name)}</strong><br/>
              ${esc(order.address.line1)}${order.address.line2 ? ', ' + esc(order.address.line2) : ''}<br/>
              ${esc(order.address.city)}, ${esc(order.address.state)} — ${esc(order.address.pincode)}<br/>
              📞 ${esc(order.customer.phone)}
            </div>
          </td>
        </tr>

        <!-- What's next -->
        <tr>
          <td style="background:#FFFFFF;padding:28px 40px 32px;border-bottom:1px solid #F2F0EB;">
            <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#A09D96;margin-bottom:16px;">What Happens Next</div>
            <table width="100%" cellpadding="0" cellspacing="0">
              ${[
      ['📦', 'Order Processing', 'We\'re picking and packing your items carefully.'],
      ['🚚', 'Shipped', 'You\'ll receive a tracking number once dispatched.'],
      ['🏠', 'Delivered', 'Expected within 5–7 business days.'],
    ].map(([icon, title, desc]) => `
                <tr>
                  <td width="36" valign="top" style="padding-bottom:14px;font-size:18px;">${icon}</td>
                  <td style="padding-bottom:14px;padding-left:12px;">
                    <div style="font-size:12px;font-weight:600;color:#1C1B18;margin-bottom:2px;">${title}</div>
                    <div style="font-size:12px;color:#7A776F;">${desc}</div>
                  </td>
                </tr>
              `).join('')}
            </table>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#1C1B18;padding:28px 40px;text-align:center;">
            <div style="font-family:Georgia,serif;font-size:16px;letter-spacing:4px;color:#FFFFFF;margin-bottom:10px;">SNERA</div>
            <div style="font-size:11px;color:rgba(255,255,255,0.45);line-height:1.8;">
              Premium Essentials · Made in India<br/>
              Questions? Reply to this email or visit <a href="${esc(siteUrl)}" style="color:rgba(255,255,255,0.6);">snera.in</a>
            </div>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>

</body>
</html>`;
}

// ─── Shipping notification email ───────────────────────────────────────────────
function buildShippingHTML(order, test = false) {
  const siteUrl = process.env.FRONTEND_URL || 'https://snera.in';
  const trackUrl = `${siteUrl}/track-order?order=${encodeURIComponent(order.orderNumber)}`;
  const courierUrl = getCourierTrackingUrl(order.courier, order.trackingId, order.trackingUrl);
  const shipped = order.status === 'shipped';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><title>Order tracking — SNERA</title></head>
<body style="margin:0;padding:0;background:#F8F7F4;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F4;padding:40px 20px;">
  <tr><td align="center">
    <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
      <tr>
        <td style="background:#1C1B18;padding:32px 40px;text-align:center;">
          <div style="font-family:Georgia,serif;font-size:28px;font-weight:400;letter-spacing:6px;color:#FFFFFF;text-transform:uppercase;">SNERA</div>
        </td>
      </tr>
      <tr>
        <td style="background:#FFFFFF;padding:40px;border-bottom:1px solid #F2F0EB;">
          ${test ? '<p style="margin:0 0 16px;color:#8B5E35;">Test email only. This sample tracking ID is for preview purposes.</p>' : ''}
          <div style="font-size:32px;margin-bottom:12px;">🚚</div>
          <h1 style="margin:0 0 8px;font-family:Georgia,serif;font-size:24px;font-weight:400;color:#1C1B18;">${shipped ? 'Your order is on its way!' : 'Your tracking details are ready'}</h1>
          <p style="margin:0;font-size:13px;color:#7A776F;line-height:1.7;">
            Hi <strong style="color:#1C1B18;">${esc(order.customer.name)}</strong>, here are the latest tracking details for order <strong>${esc(order.orderNumber)}</strong>.
          </p>
        </td>
      </tr>
      <tr>
        <td style="background:#FFFFFF;padding:24px 40px 32px;border-bottom:1px solid #F2F0EB;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F4;border:1px solid #E8E4DC;padding:20px;">
            <tr>
              <td>
                <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#A09D96;margin-bottom:4px;">Courier</div>
                <div style="font-size:16px;font-weight:600;color:#1C1B18;">${esc(order.courier || 'Blue Dart')}</div>
              </td>
              <td>
                <div style="font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#A09D96;margin-bottom:4px;">AWB / Tracking ID</div>
                <div style="font-size:16px;font-weight:600;color:#1C1B18;letter-spacing:1px;">${esc(order.trackingId)}</div>
              </td>
            </tr>
          </table>
          <div style="margin-top:20px;text-align:center;">
            ${courierUrl ? `<a href="${esc(courierUrl)}" style="display:inline-block;background:#8B7355;color:#FFFFFF;font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:500;padding:14px 28px;text-decoration:none;margin-right:10px;">Track on ${esc(order.courier || 'Blue Dart')} →</a>` : ''}
            <a href="${esc(trackUrl)}" style="display:inline-block;background:#1C1B18;color:#FFFFFF;font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:500;padding:14px 28px;text-decoration:none;">Track on SNERA →</a>
          </div>
        </td>
      </tr>
      <tr>
        <td style="background:#1C1B18;padding:24px 40px;text-align:center;">
          <div style="font-size:11px;color:rgba(255,255,255,0.45);">SNERA · Premium Essentials · Made in India</div>
        </td>
      </tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

// ORDER_BCC is an optional comma-separated list of additional staff mailboxes.
// Never expose these recipients to buyers or copy the buyer a second time.
function orderCopies(customerEmail) {
  const addresses = [
    process.env.MAILBOX_ADDRESS || 'contact@snera.in',
    ...(process.env.ORDER_BCC || '').split(','),
  ];
  const copies = new Set();
  for (const raw of addresses) {
    const address = raw.trim().toLowerCase();
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address)) copies.add(address);
  }
  copies.delete(String(customerEmail).trim().toLowerCase());
  return [...copies];
}

async function sendOrderConfirmation(order) {
  const bcc = orderCopies(order.customer.email);

  // Preferred: Brevo transactional API (used in production)
  if (process.env.BREVO_API_KEY) {
    try {
      await getBrevo().sendTransacEmail({
        sender: {
          email: process.env.EMAIL_FROM,
          name: 'SNERA',
        },
        to: [{ email: order.customer.email }],
        ...(bcc.length ? { bcc: bcc.map(email => ({ email })) } : {}),
        subject: `Order Confirmed — ${order.orderNumber}`,
        htmlContent: buildOrderConfirmationHTML(order),
      });
      console.log(`✓ Order confirmation email sent (Brevo)`);
      return;
    } catch (err) {
      console.error('✗ Brevo send failed, falling back to SMTP', err.status || err.responseCode || err.code || '');
      // fall through to SMTP below
    }
  }

  // Fallback: Nodemailer SMTP/Gmail — used when BREVO_API_KEY isn't set
  // (e.g. local development), or if the Brevo call above failed.
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log('⚠ Email not configured (no BREVO_API_KEY and no EMAIL_USER/EMAIL_PASS) — skipping order confirmation email');
    return;
  }
  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: order.customer.email,
      ...(bcc.length ? { bcc } : {}),
      subject: `Order Confirmed — ${order.orderNumber} | SNERA`,
      html: buildOrderConfirmationHTML(order),
    });
    console.log(`✓ Order confirmation email sent (SMTP)`);
  } catch (err) {
    console.error('✗ Failed to send order confirmation email', err.status || err.responseCode || err.code || '');
    // Non-fatal — order still created
  }
}

const STORE_CC = 'snera.store@gmail.com';
const CHECKOUT_URL = 'https://snera.in/checkout';

function singleMailbox(email) {
  // Accept one bare mailbox, never display names, headers or recipient lists.
  if (typeof email !== 'string' || email.length > 254 || /[^!-~]/.test(email)) return false;
  const parts = email.toLowerCase().split('@');
  const [local, domain] = parts;
  if (parts.length !== 2 || local.length > 64 || !/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*$/.test(local) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return false;
  return true;
}

function storeMailbox(email) {
  const [local, domain] = email.toLowerCase().split('@');
  // A Gmail +tag or a different placement of dots still reaches the CC mailbox.
  return ['gmail.com', 'googlemail.com'].includes(domain) &&
      local.split('+')[0].replace(/\./g, '') === STORE_CC.split('@')[0].replace(/\./g, '');
}

// Mail clients can turn raw text into links even when the HTML is escaped.
function reminderName(value) {
  if (typeof value !== 'string' || /@|:\/\/|\b[\w-]+\.[a-z]{2,}\b/i.test(value)) return '';
  return value.replace(/\s+/g, ' ').trim();
}

// Only public catalogue photos. No browser uploads, tracking parameters or arbitrary hosts.
const REMINDER_IMAGE = /^https:\/\/(?:cdn\.)?snera\.in\/images\/[\w-](?:[\w.()-]|%20|%2[BbCc]){0,249}\.(?:jpe?g|png|webp|gif|avif)$/i;

function reminderProducts(products) {
  const rows = [], lines = [];
  for (const item of Array.isArray(products) ? products : []) {
    const name = reminderName(item?.name);
    if (!name || !storeCanonical(item.url)) continue;
    const title = esc(name);
    const url = esc(item.url);
    const qty = Number.isSafeInteger(item.qty) && item.qty > 0 ? ` × ${item.qty}` : '';
    const image = typeof item.image === 'string' && REMINDER_IMAGE.test(item.image) ? item.image : '';
    lines.push(`${name}${qty}\n${item.url}`);
    rows.push(`<tr>
      ${image ? `<td width="76" style="padding:12px 14px 12px 0;vertical-align:middle">
        <a href="${url}"><img src="${esc(image)}" alt="${title}" width="76" style="display:block;width:76px;height:auto;border:0;border-radius:6px"></a>
      </td>` : ''}
      <td${image ? '' : ' colspan="2"'} style="padding:12px 0;vertical-align:middle;overflow-wrap:anywhere;word-break:break-word">
        <a href="${url}" style="color:#1c1b18;text-decoration:none;line-height:1.4">
          <strong>${title}</strong>${qty}<br>
          <span style="display:inline-block;padding-top:5px;color:#24513e;font-size:15px;text-decoration:underline">View product</span>
        </a>
      </td>
    </tr>`);
  }
  if (!rows.length) return { html: '', text: '' };
  return {
    text: lines.join('\n\n'),
    html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e8e4dc;border-bottom:1px solid #e8e4dc">${rows.join('')}</table>`,
  };
}

async function sendCheckoutReminder({ email, kind, name, products, orderNumber } = {}) {
  if (!singleMailbox(email) || storeMailbox(email) || !['whatsapp', 'razorpay'].includes(kind) || !process.env.EMAIL_FROM) {
    throw new Error('Invalid checkout reminder');
  }
  const subject = kind === 'whatsapp' ? 'Your WhatsApp enquiry with SNERA' : 'Need help with your SNERA checkout?';
  const greeting = `Hi ${reminderName(name) || 'there'},`;
  const items = reminderProducts(products);
  const introduction = kind === 'whatsapp'
    ? 'Thanks for your enquiry. If you have questions about sizes, pricing or customisation, reply to this email.'
    : 'If you need help with your payment or would like us to check its status, reply to this email.';
  const notice = 'If you’ve already paid or your account was debited, please don’t pay again.';
  const online = kind === 'razorpay';
  const reference = typeof orderNumber === 'string' && /^SNR\d{5,16}$/.test(orderNumber) ? orderNumber : '';
  const destination = online
    ? 'https://snera.in/track-order' + (reference ? '?order=' + reference : '')
    : CHECKOUT_URL;
  const resume = online
    ? 'Check your original order' + (reference ? ' ' + reference : '') + ' with your checkout email or phone. If no payment is pending or debited, you can finish an eligible order there.'
    : 'To continue, open checkout on the same browser and device you used earlier.';
  const text = [greeting, introduction, items.text, notice, resume, destination, 'The SNERA team'].filter(Boolean).join('\n\n');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
    <body style="margin:0;background:#f8f7f4;color:#1c1b18;font:16px/1.55 Arial,sans-serif">
    <div style="max-width:520px;margin:auto;background:#fff">
      <div style="background:#1c1b18;color:#fff;padding:20px;text-align:center;font:24px Georgia,serif;letter-spacing:6px">SNERA</div>
      <div style="padding:8px 20px 16px;overflow-wrap:anywhere">
        <p style="font:22px Georgia,serif">${esc(greeting)}</p><p>${introduction}</p>
        ${items.html}
        <p><strong>${notice}</strong></p><p>${resume}</p>
        <a style="display:inline-block;background:#24513e;color:#fff;padding:12px 20px;border-radius:5px;text-decoration:none" href="${destination}">${online ? 'Check my payment' : 'Return to checkout'}</a>
        <p>The SNERA team</p>
      </div>
    </div></body></html>`;
  try {
    return await submitCustomerMail({ email, cc: STORE_CC, subject, text, html });
  } catch {
    throw new Error('Checkout reminder delivery unconfirmed');
  }
}

async function submitCustomerMail({ email, cc, subject, text, html }) {
  // One submission only. A failed response may follow successful delivery.
  if (process.env.BREVO_API_KEY) {
    await getBrevo().sendTransacEmail({
      sender: { email: process.env.EMAIL_FROM, name: 'SNERA' },
      to: [{ email }], ...(cc ? { cc: [{ email: cc }] } : {}), subject, textContent: text, htmlContent: html,
    });
  } else {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) throw new Error();
    const result = await createTransporter().sendMail({
      from: process.env.EMAIL_FROM, to: email, ...(cc ? { cc } : {}), subject, text, html,
    });
    if (result?.rejected?.length || result?.pending?.length) throw new Error();
  }
  return true;
}

// Require a positive receipt. A timeout after submission is ambiguous, so never
// submit the same message to a second provider in that case.
async function submitTracking({ email, cc, subject, text, html }) {
  const raw = (process.env.EMAIL_FROM || '').trim();
  const sender = raw.match(/^[^<>\r\n]*<([^<>]+)>$/)?.[1] || raw;
  let failure = { accepted: false, issue: 'configuration' };
  if (process.env.BREVO_API_KEY && singleMailbox(sender)) {
    const provider = 'Brevo';
    try {
      const receipt = await getBrevo().sendTransacEmail({
        sender: { email: sender, name: 'SNERA' }, to: [{ email }],
        ...(cc ? { cc: [{ email: cc }] } : {}), subject, textContent: text, htmlContent: html,
      });
      return receipt?.messageId || receipt?.messageIds?.length
        ? { accepted: true, provider } : { accepted: false, provider, issue: 'unknown' };
    } catch (error) {
      const status = error.status ?? error.response?.status;
      // Only fall back on an explicit authentication failure before acceptance.
      if (status !== 401) {
        const rejected = [400, 403, 404, 422, 429].includes(status);
        return { accepted: false, provider, issue: rejected ? 'rejected' : 'unknown' };
      }
      failure = { accepted: false, provider, issue: 'authentication' };
    }
  }
  const from = singleMailbox(sender) ? sender : process.env.EMAIL_USER;
  if (!singleMailbox(from) || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) return failure;
  const provider = 'SMTP';
  try {
    const info = await createTransporter().sendMail({
      from: { name: 'SNERA', address: from }, to: email, ...(cc ? { cc } : {}), subject, text, html,
    });
    const accepted = (info?.accepted || []).map(address => address.toLowerCase());
    const complete = [email, cc].filter(Boolean).every(address => accepted.includes(address.toLowerCase()));
    if (complete && !info.rejected?.length && !info.pending?.length) return { accepted: true, provider };
    const issue = accepted.length ? 'partial' : info?.rejected?.length ? 'rejected' : 'unknown';
    return { accepted: false, provider, issue };
  } catch (error) {
    const issue = error.code === 'EAUTH' ? 'authentication' : error.responseCode >= 400 ? 'rejected' : 'unknown';
    return { accepted: false, provider, issue };
  }
}

async function deliverTracking(order, test = false) {
  const email = order.customer?.email?.trim();
  const courier = order.courier || 'Blue Dart';
  const link = getCourierTrackingUrl(courier, order.trackingId, order.trackingUrl);
  if (!singleMailbox(email) || !link) return { accepted: false, issue: 'invalid' };
  const track = (process.env.FRONTEND_URL || 'https://snera.in') + '/track-order?order=' + encodeURIComponent(order.orderNumber);
  const subject = order.status === 'shipped'
    ? `Your order ${order.orderNumber} has shipped | SNERA`
    : `Tracking update for order ${order.orderNumber} | SNERA`;
  const text = [
    `Tracking details for SNERA order ${order.orderNumber}`,
    `Courier: ${courier}`, `Tracking ID: ${order.trackingId}`,
    `Track with the courier: ${link}`, `Track on SNERA: ${track}`,
  ].join('\n');
  return submitTracking({
    email, cc: storeMailbox(email) ? undefined : STORE_CC,
    subject: test ? '[TEST] ' + subject : subject,
    text: test ? 'Test only. This is a sample shipment.\n\n' + text : text,
    html: buildShippingHTML(order, test),
  });
}

async function sendShippingNotification(order) {
  return (await deliverTracking(order)).accepted;
}

// No request or customer data can enter the test message.
function sendTrackingTest() {
  return deliverTracking({
    orderNumber: 'SNERA-TEST-01', status: 'confirmed',
    courier: 'Delhivery', trackingId: 'SNERA-DEMO-12345',
    customer: { name: 'SNERA Team', email: STORE_CC },
  }, true);
}

// ─── Homepage enquiry → SNERA inbox ───────────────────────────────────────────
// The customer is also sent to WhatsApp, but a wa.me link only pre-fills the chat — they still have to
// press Send. This email makes sure the lead is never lost if they don't.
async function sendEnquiryNotification(enquiry) {
  const to = process.env.ENQUIRY_TO || 'contact@snera.in';
  const rows = [['Name', enquiry.name], ['Email', enquiry.email], ['Phone', enquiry.phone], ['Interested in', enquiry.interest], ['Quantity', enquiry.quantity], ['Message', enquiry.message], ['Page', enquiry.page]]
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#777">${k}</td><td>${esc(v)}</td></tr>`).join('');
  const html = `<h3>New website enquiry</h3><table>${rows}</table><p style="color:#777">Sent from the snera.in ${enquiry.page === '/checkout' ? 'WhatsApp checkout enquiry' : enquiry.email ? 'contact form' : 'website chat'}.</p>`;
  const subject = `New website enquiry — ${enquiry.name || String(enquiry.message ?? '').slice(0, 40)}`;

  if (process.env.BREVO_API_KEY) {
    try {
      await getBrevo().sendTransacEmail({ sender: { email: process.env.EMAIL_FROM, name: 'SNERA' }, to: [{ email: to }], subject, htmlContent: html });
      return true;
    } catch (err) { console.error('✗ Brevo enquiry email failed, trying SMTP', err.status || err.responseCode || err.code || ''); }
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) { console.log('⚠ Email not configured — enquiry email skipped'); return false; }
  try {
    await createTransporter().sendMail({ from: process.env.EMAIL_FROM, to, subject, html });
    return true;
  } catch (err) { console.error('✗ Enquiry email failed', err.status || err.responseCode || err.code || ''); return false; }
}

module.exports = {
  sendCheckoutReminder,
  sendEnquiryNotification,
  sendOrderConfirmation,
  sendShippingNotification,
  deliverTracking,
  sendTrackingTest,
  getCourierTrackingUrl,
  buildOrderConfirmationHTML, // exported for local testing (see test-email-local.js)
};
