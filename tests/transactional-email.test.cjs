'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fromBackend = require('node:module').createRequire(require.resolve('../backend/package.json'));
const mail = fromBackend('./services/email');

const order = {
  orderNumber: 'SNR01001', customer: { name: 'R&D <QA>', email: 'buyer@example.invalid', phone: '<mobile>' },
  address: { line1: '<Street>', line2: 'A & B', city: '<city>', state: '<state>', pincode: '452001' },
  items: [{ name: 'A <tee>', size: 'M', qty: 1, price: 100 }],
  subtotal: 100, shippingFee: 0, total: 100, courier: 'Delhivery', trackingId: 'id?x=1&y=<two>',
};

function capture(t) {
  // No network or real mailbox. Each test explicitly selects its provider.
  Object.assign(process.env, {
    SMTP_HOST: 'smtp.example.invalid', SMTP_PORT: '465', SMTP_SECURE: 'true',
    EMAIL_SERVICE: 'GoDaddy', EMAIL_USER: 'store@example.invalid', EMAIL_PASS: 'dummy',
    MAILBOX_ADDRESS: 'store@example.invalid', ORDER_BCC: '',
    EMAIL_FROM: 'store@example.invalid', BREVO_API_KEY: '', FRONTEND_URL: 'https://example.invalid',
  });
  const smtp = [], brevo = [];
  t.mock.method(fromBackend('nodemailer'), 'createTransport', options => ({
    async sendMail(message) { smtp.push({ options, message }); return { accepted: [message.to,message.cc].filter(Boolean) }; },
  }));
  t.mock.method(fromBackend('sib-api-v3-sdk').ApiClient.instance, 'callApi',
    async (...args) => { brevo.push(args[7]); return { data: { messageId: "test-message" } }; });
  return { smtp, brevo };
}

test('shipping uses one SMTP submission with implicit TLS and safe tracking links', async t => {
  const { smtp } = capture(t);
  await mail.sendShippingNotification(order);
  assert.equal(smtp.length, 1);
  const [{ options, message }] = smtp;
  assert.equal(options.port, 465);
  assert.equal(options.secure, true);
  assert.notEqual(options.tls?.rejectUnauthorized, false);
  assert.match(message.html, /R&amp;D &lt;QA&gt;/);
  assert.ok(message.html.includes('/package/' + encodeURIComponent(order.trackingId)));
  assert.doesNotMatch(message.html, /<two>/);
});

test('order confirmation labels the total as paid only when payment status is paid', () => {
  for (const method of ['whatsapp', 'cod', 'razorpay']) {
    for (const status of ['pending', 'failed', 'refunded', 'paid']) {
      const html = mail.buildOrderConfirmationHTML({ ...order, status: 'confirmed', payment: { method, status } });
      assert.equal(html.includes('>Total Paid</td>'), status === 'paid', method + ' ' + status);
      assert.equal(html.includes('>Order total</td>'), status !== 'paid', method + ' ' + status);
    }
  }
  assert.match(mail.buildOrderConfirmationHTML(order), />Order total<\/td>/);
});

test('SMTP order confirmation uses STARTTLS and hides staff recipients', async t => {
  const { smtp } = capture(t);
  process.env.SMTP_PORT = '587';
  process.env.SMTP_SECURE = 'false';
  await mail.sendOrderConfirmation(order);
  const [{ options, message }] = smtp;
  assert.equal(options.secure, false);
  assert.equal(options.requireTLS, true);
  assert.equal(message.to, order.customer.email);
  assert.equal(message.cc, undefined);
  assert.deepEqual(message.bcc, ['store@example.invalid']);
  assert.match(message.html, /&lt;Street&gt;, A &amp; B/);
  assert.doesNotMatch(message.html, /<(QA|mobile|city|state|tee)>/);
});

test('Brevo keeps staff copies private, deduplicates the buyer and avoids fallback on success', async t => {
  const { smtp, brevo } = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  process.env.ORDER_BCC = ' team@example.invalid, Team@example.invalid, invalid, buyer@example.invalid';
  await mail.sendOrderConfirmation(order);
  const [sent] = brevo;
  assert.equal(sent.cc, undefined);
  assert.deepEqual(sent.bcc, [{ email: 'store@example.invalid' }, { email: 'team@example.invalid' }]);
  assert.equal(sent.to[0].email, order.customer.email);
  process.env.ORDER_BCC = 'team@example.invalid';
  const buyer = sent.bcc[0].email.toUpperCase();
  await mail.sendOrderConfirmation({ ...order, customer: { ...order.customer, email: buyer } });
  assert.equal(brevo[1].bcc.length, sent.bcc.length - 1);
  assert.equal(smtp.length, 0);
});

test('enquiry falls back to SMTP once when Brevo rejects the send', async t => {
  const { smtp } = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  const api = fromBackend('sib-api-v3-sdk').ApiClient.instance;
  api.callApi.mock.mockImplementationOnce(async () => { throw Object.assign(new Error(), { status: 401 }); });
  assert.equal(await mail.sendEnquiryNotification({ name: '<buyer>', message: 'A & B' }), true);
  assert.equal(smtp.length, 1);
  assert.match(smtp[0].message.html, /&lt;buyer&gt;/);
});

test('no copy recipients are added when the store is also the buyer', async t => {
  const { brevo } = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  await mail.sendOrderConfirmation({ ...order, customer: { ...order.customer, email: process.env.MAILBOX_ADDRESS } });
  assert.equal(brevo[0].bcc, undefined);
});

test('the contact form sends the reply address in the staff copy only', async t => {
  const { brevo } = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  const email = 'customer@example.invalid';
  assert.equal(await mail.sendEnquiryNotification({ name: 'Test', message: 'Contact us', email }), true);
  assert.match(brevo[0].htmlContent, /customer@example\.invalid/);
  assert.match(brevo[0].htmlContent, /contact form/);
  assert.doesNotMatch(brevo[0].htmlContent, /WhatsApp/);
  assert.equal(brevo[0].to.length, 1);
  assert.notEqual(brevo[0].to[0].email, email);
});

test('WhatsApp reminder uses only Brevo, the customer and the single visible store CC', async t => {
  const { smtp, brevo } = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  process.env.ORDER_BCC = 'another@example.invalid';
  const email = 'buyer+checkout@example.invalid';
  assert.equal(await mail.sendCheckoutReminder({ email, kind: 'whatsapp', cc: 'extra@example.invalid' }), true);
  assert.equal(brevo.length, 1);
  assert.equal(smtp.length, 0);
  const [sent] = brevo;
  assert.deepEqual(sent.to, [{ email }]);
  assert.deepEqual(sent.cc, [{ email: 'snera.store@gmail.com' }]);
  assert.equal(sent.bcc, undefined);
  assert.match(sent.subject, /WhatsApp enquiry/);
  for (const body of [sent.textContent, sent.htmlContent]) {
    assert.match(body, /Hi there,/);
    assert.doesNotMatch(body, /<img|undefined|null|View product/i);
    assert.match(body, /https:\/\/snera\.in\/checkout(?:\s|")/);
    assert.match(body, /already paid/i);
    assert.doesNotMatch(body, /example\.invalid|order confirmed|payment failed/i);
  }
});

test('Razorpay reminder via SMTP is a single message with plain text, HTML and visible CC', async t => {
  const { smtp, brevo } = capture(t);
  const email = order.customer.email;
  assert.equal(await mail.sendCheckoutReminder({ email, kind: 'razorpay', orderNumber:'SNR01001' }), true);
  assert.equal(brevo.length, 0);
  assert.equal(smtp.length, 1);
  const [{ message }] = smtp;
  assert.equal(message.to, email);
  assert.equal(message.cc, 'snera.store@gmail.com');
  assert.equal(message.bcc, undefined);
  assert.match(message.text, /help with your payment/);
  for (const body of [message.text, message.html]) {
    assert.ok(body.includes('https://snera.in/track-order?order=SNR01001'));
    assert.doesNotMatch(body, /snera\.in\/checkout|buyer@example|razorpay_signature/);
  }
  assert.doesNotMatch(message.text, /order confirmed|payment failed/i);
});

test('both reminders pair each product with its own photo and link, including text-only mail', async t => {
  const { smtp, brevo } = capture(t);
  const shirt = {
    name: 'A & B <tee> "Blue"', qty: 2, image: 'https://cdn.snera.in/images/blue%20tee.webp',
    url: 'https://snera.in/product/blue-tee',
  };
  const mug = { name: 'Photo mug', url: 'https://snera.in/product/photo-mug' };
  const details = { email: order.customer.email, name: '  R&D  <QA> ', products: [shirt, mug] };
  await mail.sendCheckoutReminder({ ...details, kind: 'razorpay' });
  process.env.BREVO_API_KEY = 'dummy';
  await mail.sendCheckoutReminder({ ...details, kind: 'whatsapp' });
  assert.equal(smtp.length, 1);
  assert.equal(brevo.length, 1);
  for (const { html, text } of [smtp[0].message, { html: brevo[0].htmlContent, text: brevo[0].textContent }]) {
    assert.match(html, /Hi R&amp;D &lt;QA&gt;,/);
    assert.match(html, /A &amp; B &lt;tee&gt; &quot;Blue&quot;<\/strong> × 2/);
    assert.ok(html.includes(`href="${shirt.url}"><img src="${shirt.image}" alt="A &amp; B &lt;tee&gt; &quot;Blue&quot;"`));
    assert.equal(html.match(/<img /g).length, 1);
    assert.ok(html.includes(`href="${mug.url}"`));
    assert.match(html, /Photo mug/);
    assert.equal(html.match(/View product/g).length, 2);
    assert.doesNotMatch(html, /<QA>|<tee>|order confirmed|payment failed/i);
    assert.ok(text.startsWith('Hi R&D <QA>,'));
    assert.ok(text.includes(`${shirt.name} × 2\n${shirt.url}`));
    assert.ok(text.includes(`${mug.name}\n${mug.url}`));
  }
});

test('untrusted links, hidden fields and malformed photos never enter reminder content', async t => {
  const { smtp } = capture(t);
  const url = 'https://snera.in/product/phone-case';
  const products = [
    null,
    { name: 'Fake', url: 'https://snera.in@bad.invalid/product/tee' },
    { name: 'Fake', url: 'https://snera.in/product/../checkout' },
    { name: 'Fake', url: url + '?private=123' },
    { name: 'Fake', url: 'https://snera.in/product/tee" onclick="alert(1)' },
    { name: 'Phone case', url, qty: '<script>', image: 'https://cdn.snera.in.bad.invalid/images/tee.jpg' },
    { name: 'Phone case', url, image: 'https://cdn.snera.in/images/%2e%2e/private.jpg' },
    { name: 'Phone case', url, image: 'https://cdn.snera.in/images/a.png?private=123', customText: 'private' },
  ];
  await mail.sendCheckoutReminder({ email: order.customer.email, kind: 'whatsapp', name: 'https://bad.invalid', products });
  const { html, text } = smtp[0].message;
  for (const body of [html, text]) {
    assert.match(body, /Hi there,/);
    assert.match(body, /Phone case/);
    assert.ok(body.includes(url));
    assert.doesNotMatch(body, /Fake|bad\.invalid|private|<img|<script>|onclick|undefined|null/i);
  }
});

test('reminders reject header injection, multiple addresses and CC aliases before transport', async t => {
  const { smtp, brevo } = capture(t);
  const invalid = ['buyer@example.invalid\r\nBcc: bad@example.invalid', 'a@b.in,c@d.in', 'a@b.in;c@d.in',
    '<buyer@example.invalid>', 'bad..address@example.invalid', ['a@b.in'], undefined,
    'SNERA.Store@gmail.com', 'snerastore+tag@googlemail.com'];
  for (const email of invalid) {
    await assert.rejects(mail.sendCheckoutReminder({ email, kind: 'whatsapp' }), /Invalid checkout reminder/);
  }
  await assert.rejects(mail.sendCheckoutReminder({ email: order.customer.email, kind: 'cod' }), /Invalid checkout reminder/);
  assert.equal(brevo.length + smtp.length, 0);
});

test('an uncertain Brevo result never retries on SMTP or exposes provider details', async t => {
  const { smtp } = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  const api = fromBackend('sib-api-v3-sdk').ApiClient.instance;
  api.callApi.mock.mockImplementationOnce(async () => { throw new Error('private provider error'); });
  await assert.rejects(mail.sendCheckoutReminder({ email: order.customer.email, kind: 'razorpay' }),
    { message: 'Checkout reminder delivery unconfirmed' });
  assert.equal(api.callApi.mock.callCount(), 1);
  assert.equal(smtp.length, 0);
});

test('SMTP partial reminder acceptance is reported without retry', async t => {
  const { brevo } = capture(t);
  const transporter = fromBackend('nodemailer').createTransport;
  const send = t.mock.fn(async () => ({ rejected: [order.customer.email] }));
  transporter.mock.mockImplementationOnce(() => ({ sendMail: send }));
  await assert.rejects(mail.sendCheckoutReminder({ email: order.customer.email, kind: 'whatsapp' }),
    { message: 'Checkout reminder delivery unconfirmed' });
  assert.equal(send.mock.callCount(), 1);
  assert.equal(brevo.length, 0);
});

test('shipment mail uses one visible store CC and the same tracking link in HTML and text', async t => {
  const { smtp, brevo } = capture(t);
  process.env.ORDER_BCC = 'unrelated@example.invalid';
  const trackingUrl = 'https://www.delhivery.com/tracking?waybill=A123&lang=en';
  assert.equal(await mail.sendShippingNotification({ ...order, status: 'processing', trackingId: 'A123', trackingUrl }), true);
  const { message } = smtp[0];
  assert.equal(message.to, order.customer.email);
  assert.equal(message.cc, 'snera.store@gmail.com');
  assert.equal(message.bcc, undefined);
  assert.ok(message.html.includes(trackingUrl.replace('&','&amp;')));
  assert.ok(message.text.includes(trackingUrl));
  assert.ok(message.text.includes('Tracking ID: A123'));
  assert.match(message.html, /track-order\?order=SNR01001/);
  assert.doesNotMatch(message.html + message.subject, /has shipped|dispatched|is on its way/i);
  process.env.BREVO_API_KEY = 'dummy';
  process.env.EMAIL_PASS = '';
  assert.equal(await mail.sendShippingNotification({ ...order, status: 'shipped' }), true);
  assert.equal(brevo.length, 1);
  const [sent] = brevo;
  assert.deepEqual(sent.to, [{ email: order.customer.email }]);
  assert.deepEqual(sent.cc, [{ email: 'snera.store@gmail.com' }]);
  assert.equal(sent.bcc, undefined);
  assert.match(sent.subject, /SNR01001 has shipped/);
  for (const b of [sent.textContent, sent.htmlContent]) assert.ok(b.includes('/package/' + encodeURIComponent(order.trackingId)));
  assert.equal(smtp.length, 1);
});

test('shipping rejects unsafe recipient lists, deduplicates Gmail aliases, and never retries a provider timeout', async t => {
  const { smtp } = capture(t);
  for (const email of ['buyer@example.invalid,other@example.invalid','buyer@example.invalid\r\nBcc: other@example.invalid']) {
    assert.equal(await mail.sendShippingNotification({...order,customer:{email}}),false);
  }
  assert.equal(await mail.sendShippingNotification({...order,trackingId:''}),false);
  assert.equal(smtp.length,0);
  assert.equal(await mail.sendShippingNotification({...order,customer:{email:'snerastore+test@gmail.com'}}),true);
  assert.equal(smtp[0].message.cc,undefined);
  process.env.BREVO_API_KEY = 'dummy';
  t.mock.method(fromBackend('sib-api-v3-sdk').ApiClient.instance, 'callApi', async () => { throw Error('timeout'); });
  assert.equal(await mail.sendShippingNotification(order),false);
  assert.equal(smtp.length,1);
});

test('tracking normalises sender and requires a receipt, including store CC on SMTP', async t => {
  const {brevo,smtp} = capture(t);
  process.env.BREVO_API_KEY = 'dummy';
  process.env.EMAIL_FROM = 'SNERA <store@example.invalid>';
  assert.deepEqual(await mail.sendTrackingTest(),{accepted:true,provider:'Brevo'});
  assert.equal(brevo[0].sender.email,'store@example.invalid');
  assert.deepEqual(brevo[0].to,[{email:'snera.store@gmail.com'}]);
  assert.equal(brevo[0].cc,undefined);
  const api = fromBackend('sib-api-v3-sdk').ApiClient.instance;
  api.callApi.mock.mockImplementationOnce(async () => ({data:{}}));
  assert.deepEqual(await mail.deliverTracking(order),{accepted:false,provider:'Brevo',issue:'unknown'});
  assert.equal(smtp.length,0);
  api.callApi.mock.mockImplementationOnce(async () => {throw Object.assign(new Error('private'),{status:401});});
  assert.deepEqual(await mail.deliverTracking(order),{accepted:true,provider:'SMTP'});
  assert.equal(smtp.length,1);
  process.env.BREVO_API_KEY = '';
  const transporter = fromBackend('nodemailer').createTransport;
  transporter.mock.mockImplementationOnce(() => ({sendMail:async()=>({accepted:[order.customer.email]})}));
  assert.deepEqual(await mail.deliverTracking(order),{accepted:false,provider:'SMTP',issue:'partial'});
});
