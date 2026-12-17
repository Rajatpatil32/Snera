'use strict';
// The DOM never fetches scripts. Fire the SDK load/error events by hand.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const deps = require('node:module').createRequire(path.resolve(__dirname, '../frontend/package.json'));
const { JSDOM } = deps('jsdom');
const dom = new JSDOM('', { url: 'https://shop.example.com/checkout' });
global.window = dom.window;
global.document = window.document;
global.localStorage = window.localStorage;
const React = deps('react');
const h = React.createElement;
const { render, fireEvent, act, cleanup } = deps('@testing-library/react');
const { transformFileSync } = deps('@babel/core');

function component(file, mocks = {}) {
  const { code } = transformFileSync(path.resolve(__dirname, '../frontend/src', file), {
    configFile: false, babelrc: false,
    presets: [deps.resolve('@babel/preset-react')],
    plugins: [deps.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  const exports = {};
  new Function('exports', 'require', code)(exports, name => mocks[name] ?? deps(name));
  return exports;
}

const item = { key: 'test', id: 'test', name: 'Test', category: '3D Car Frames', price: 500, qty: 2 };
const growth = { trackGrowth() {}, useGrowthExposure() {}, growthOrderFields: () => ({}) };
const cart = component('context/CartContext.jsx', { '../utils/growth': growth });
test.afterEach(() => { cleanup(); localStorage.clear(); });
test.after(() => dom.window.close());

test('StrictMode restores the saved cart on the first render, even with a malformed line', () => {
  const counts = [];
  let state;
  function Observe() {
    state = cart.useCart();
    counts.push(state.count);
    return null;
  }
  localStorage.setItem('snera_cart', JSON.stringify([item, null]));
  render(h(React.StrictMode, null, h(cart.CartProvider, null, h(Observe))));
  assert.ok(counts.length && counts.every(count => count === 2));
  assert.equal(state.total, 1000);
  act(() => state.dispatch({ type: 'CLEAR' }));
  assert.equal(localStorage.getItem('snera_cart'), '[]');
});

test('checkout waits for the actual SDK, retries on error and passes the server order to the gateway', async () => {
  const posts = [];
  const api = {
    get: async () => ({ data: {} }),
    post: async url => {
      posts.push(url);
      return url === '/orders' ? { data: { order: { _id: 'abc', orderNumber: 'SNR01001' } } }
        : { data: { id: 'mock_order', amount: 100000, currency: 'INR' } };
    },
  };
  const Checkout = component('pages/CheckoutPage.jsx', {
    'react-router-dom': { useNavigate: () => () => {}, Link: 'a' },
    '../utils/api': { __esModule: true, default: api, fmt: String },
    '../utils/growth': { ...growth, storefrontConfig: () => api.get('/config') },
    '../utils/whatsapp': component('utils/whatsapp.js'),
    '../utils/giftItems': { isGiftItem: () => false },
    '../context/CartContext': { useCart: () => ({ items: [item], total: 1000, toast: () => {} }) },
    '../components/ApprovedCatalogue': { useCollections: () => [] },
    '../components/SEOHead': () => null,
  }).default;
  const view = render(h(Checkout));
  assert.equal(document.querySelector('#rzp-script'), null);
  const form = view.container.querySelector('form');
  for (const [key, value] of Object.entries({ name: 'Test', email: 'test@example.com', phone: '1234567890',
    line1: 'Test', city: 'Test', state: 'Test', pincode: '123456' })) {
    fireEvent.change(form.elements[key], { target: { value } });
  }
  function pay() {
    fireEvent.submit(form);
    fireEvent.click(view.getByText(/No, continue to pay/));
    assert.equal(document.querySelectorAll('#rzp-script').length, 1);
    return document.querySelector('#rzp-script');
  }
  const first = pay();
  await act(async () => { first.onerror(); });
  assert.equal(first.isConnected, false);
  assert.deepEqual(posts, []);
  const second = pay();
  let opened;
  window.Razorpay = class {
    constructor(options) { this.options = options; }
    on() {}
    open() { opened = this.options; }
  };
  await act(async () => { second.onload(); });
  assert.deepEqual(posts, ['/orders', '/orders/payment/create']);
  assert.equal(opened.order_id, 'mock_order');
  assert.equal(opened.amount, 100000);
});
