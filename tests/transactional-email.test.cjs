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
    async sendMail(message) { smtp.push({ options, message }); },
  }));
  t.mock.method(fromBackend('sib-api-v3-sdk').ApiClient.instance, 'callApi',
    async (...args) => { brevo.push(args[7]); return { data: {} }; });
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
