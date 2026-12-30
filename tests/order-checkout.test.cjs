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
  if (file === 'pages/CheckoutPage.jsx' || file === 'pages/TrackOrderPage.jsx') {
    mocks['../utils/onlinePayment'] = component('utils/onlinePayment.js');
  }
  new Function('exports', 'require', code)(exports, name => mocks[name] ?? deps(name));
  return exports;
}

const item = { key: 'test', id: '1234567890abcdef01234567', name: 'Test', category: '3D Car Frames', price: 500, qty: 2 };
const growth = { trackGrowth() {}, useGrowthExposure() {}, growthOrderFields: () => ({}) };
const enquiry = component('utils/enquiry.js', {
  './api': { __esModule:true, default:{ getUri: ({url}) => 'https://api.example.invalid/api'+url } },
});
const cart = component('context/CartContext.jsx', { '../utils/growth': growth, '../utils/api': { fmt: String } });
test.afterEach(() => { cleanup(); localStorage.clear(); window.sessionStorage.clear(); });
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


test('eligible New Year savings apply automatically, can be removed and restored, and end at expiry', async t => {
  let time = Date.parse('2026-12-30T12:00:00+05:30');
  t.mock.method(Date, 'now', ()=>time);
  localStorage.setItem('snera_cart',JSON.stringify([{...item,price:1200,qty:2},{...item,key:'low',price:999,qty:1}]));
  let state;
  function Observe() { state=cart.useCart(); return h(cart.CouponPanel); }
  const view=render(h(cart.CartProvider,null,h(Observe)));
  assert.equal(state.discount,240);
  assert.equal(state.couponCode,'NEWYEAR10');
  fireEvent.click(view.getByRole('button',{name:'Remove code'}));
  assert.equal(state.discount,0);
  assert.equal(state.couponCode,'');
  cleanup();
  const restored=render(h(cart.CartProvider,null,h(Observe)));
  assert.equal(state.discount,0);
  fireEvent.click(restored.getByRole('button',{name:'Apply'}));
  assert.equal(state.discount,240);
  cleanup();
  time=Date.parse('2027-01-06T00:00:00+05:30');
  render(h(cart.CartProvider,null,h(Observe)));
  assert.equal(state.discount,0);
  assert.equal(state.couponCode,'');
});

test('checkout waits for the actual SDK, retries on error and passes the server order to the gateway', async () => {
  const posts = [];
  const api = {
    get: async () => ({ data: {} }),
    post: async url => {
      posts.push(url);
      return url === '/orders' ? { data: { success: true, order: { _id: 'abc', orderNumber: 'SNR01001', payment: { method: 'razorpay', status: 'pending' } } } }
        : { data: { id: 'mock_order', amount: 100000, currency: 'INR' } };
    },
  };
  const Checkout = component('pages/CheckoutPage.jsx', {
    'react-router-dom': { useNavigate: () => () => {}, Link: 'a' },
    '../utils/api': { __esModule: true, default: api, fmt: String },
    '../utils/growth': { ...growth, storefrontConfig: () => api.get('/config') },
    '../utils/whatsapp': component('utils/whatsapp.js'),
    '../utils/enquiry': enquiry,
    '../utils/checkoutActivity': { useCheckoutActivity() {}, rememberCheckoutActivity() {}, clearCheckoutActivity() {}, cancelCheckoutReminder() {} },
    '../utils/giftItems': { isGiftItem: () => false },
    '../context/CartContext': { CouponPanel: () => null, useCart: () => ({ items: [item], total: 1000, toast: () => {} }) },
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

function successScreen(query, state) {
  const { OrderSuccessPage } = component('pages/OrderSuccessPage.jsx', {
    'react-router-dom': {
      Link: 'a', useSearchParams: () => [new URLSearchParams(query)], useLocation: () => ({ state }),
    },
    '../components/SEOHead': ({ title }) => h('span', { 'data-testid': 'title' }, title),
  });
  return render(h(OrderSuccessPage));
}

test('an old WhatsApp link, missing reference or an arbitrary URL cannot announce a purchase', () => {
  for (const [query, state] of [
    ['order=SNR01001&method=whatsapp', null],
    ['order=SNR01001&method=whatsapp', { confirmedOrder: 'SNR01001' }],
    ['order=SNR01001', null],
    ['order=SNR01001', { confirmedOrder: 'SNR01002' }],
    ['', null],
  ]) {
    const screen = successScreen(query, state);
    assert.doesNotMatch(screen.container.textContent, /order confirmed|confirmation will be sent|begin processing/i);
    assert.equal(screen.container.querySelector('svg'), null);
    assert.ok(screen.getByText('Track Order'));
    cleanup();
  }
});

const mockFields = { name: 'Test', email: 'test@example.invalid', phone: '9876543210', line1: 'Sample address',
  city: 'Indore', state: 'MP', pincode: '452001' };

async function checkoutFixture(post, {fill = true} = {}) {
  const calls = [], navigations = [], actions = [], events = [], links = [];
  const Checkout = component('pages/CheckoutPage.jsx', {
    'react-router-dom': { useNavigate: () => (...args) => navigations.push(args), Link: 'a' },
    '../utils/api': { __esModule: true, default: {
      post: async (url, body) => { calls.push({url, body}); return post(url, body); },
    }, fmt: String },
    '../utils/growth': { ...growth, trackGrowth: name => events.push(name), storefrontConfig: async () => ({ data: { codEnabled: true } }) },
    '../utils/whatsapp': component('utils/whatsapp.js'),
    '../utils/enquiry': enquiry,
    '../utils/checkoutActivity': { useCheckoutActivity() {}, rememberCheckoutActivity() {}, clearCheckoutActivity() {}, cancelCheckoutReminder() {} },
    '../utils/giftItems': { isGiftItem: () => false, instructionLine: () => '' },
    '../context/CartContext': { CouponPanel: () => null, useCart: () => ({ items: [item], total: 1000, toast: () => {}, dispatch: action => actions.push(action) }) },
    '../components/ApprovedCatalogue': { useCollections: () => [] },
    '../components/SEOHead': () => null,
  }).default;
  let view;
  await act(async () => { view = render(h(Checkout)); });
  const form = view.container.querySelector('form');
  if (fill) {
    for (const [key, value] of Object.entries(mockFields)) fireEvent.change(form.elements[key], {target: { value }});
  }
  const submit = async method => {
    fireEvent.click(form.querySelector('input[value="' + method + '"]'));
    await act(async () => { fireEvent.submit(form); });
  };
  return { view, submit, calls, navigations, actions, events, links };
}

function checkSuccess(fixture) {
  assert.deepEqual(fixture.actions, [{ type: 'CLEAR' }]);
  assert.equal(fixture.navigations.length, 1);
  const [url, options] = fixture.navigations[0];
  assert.equal(url, '/order-success?order=SNR01001');
  cleanup();
  const screen = successScreen(url.split('?')[1], options.state);
  assert.match(screen.getByRole('heading').textContent, /order confirmed/i);
}

test('COD needs an actual confirmed order response before clearing the cart', async () => {
  const order = { orderNumber: 'SNR01001', status: 'pending', payment: {method:'cod',status:'pending'} };
  const flow = await checkoutFixture(async () => ({data:{success:true, order}}));
  await flow.submit('cod');
  assert.deepEqual(flow.navigations, []);
  assert.deepEqual(flow.actions, []);
  order.status = 'confirmed';
  await flow.submit('cod');
  checkSuccess(flow);
});

test('checkout accepts Indian phone and postal autofill, focuses invalid input and preserves typed shipping when switching methods',async()=>{
  const flow=await checkoutFixture(async()=>({data:{}}));
  const form=flow.view.container.querySelector('form');
  const field=name=>form.elements.namedItem(name);
  const change=(name,value)=>fireEvent.change(field(name),{target:{value}});
  assert.equal(field('phone').getAttribute('autocomplete'),'tel');
  assert.equal(field('pincode').getAttribute('autocomplete'),'shipping postal-code');
  change('phone','+44 98765 43210');
  await flow.submit('cod');
  assert.equal(flow.calls.length,0);
  assert.equal(document.activeElement,field('phone'));
  assert.equal(field('phone').getAttribute('aria-invalid'),'true');
  change('phone','+91 98765-43210');
  change('pincode','452 001');
  fireEvent.click(form.querySelector('input[value="whatsapp"]'));
  assert.equal(field('line1'),null);
  assert.equal(field('pincode'),null);
  await act(async()=>{fireEvent.click(flow.view.getByLabelText('Checkout email reminder'));});
  assert.equal(field('email').required,false);
  await flow.submit('cod');
  assert.equal(field('email').required,true);
  assert.equal(field('line1').value,mockFields.line1);
  assert.equal(flow.calls.length,1);
  assert.equal(flow.calls[0].body.customer.phone,mockFields.phone);
  assert.equal(flow.calls[0].body.address.pincode,mockFields.pincode);
});

test('already-paid response blocks another submission and offers tracking without claiming new success or clearing the bag',async()=>{
  let opened=0;
  window.Razorpay=class { on(){} open(){opened++;} };
  const order={_id:'abc',orderNumber:'SNR01001',status:'pending',payment:{method:'razorpay',status:'pending'}};
  const flow=await checkoutFixture(async url=>{
    if(url==='/orders')return {data:{success:true,order}};
    throw {response:{status:409,data:{code:'PAYMENT_ALREADY_PAID'}}};
  });
  await flow.submit('razorpay');
  assert.match(flow.view.getByRole('alert').textContent,/already recorded.+SNR01001.+Do not pay again/);
  assert.equal(flow.view.getByText('Check order status').getAttribute('to'),'/track-order?order=SNR01001');
  assert.equal(flow.view.queryByText('Recheck payment'),null);
  await flow.submit('razorpay');
  assert.equal(opened,0);
  assert.deepEqual(flow.calls.map(c=>c.url),['/orders','/orders/payment/create']);
  assert.deepEqual(flow.navigations,[]);
  assert.deepEqual(flow.actions,[]);
});

test('tracking separates online payment from shipment status and offers no new payment action',async()=>{
  const data={orderNumber:'SNR01001',status:'confirmed',customer:{name:'Test'},items:[],createdAt:'2026-01-01'};
  const Track=component('pages/TrackOrderPage.jsx',{
    '../utils/whatsapp': component('utils/whatsapp.js'),
    'react-router-dom': {Link:'a',useSearchParams:()=>[new URLSearchParams('order=SNR01001')]},
    '../components/SEOHead':()=>null,
    '../utils/api': {__esModule:true,default:{post:async(url,body)=>{
      assert.equal(url,'/orders/track');
      assert.deepEqual(body,{orderNumber:'SNR01001',contact:mockFields.email});
      return {data};
    }}},
  }).default;
  const view=render(h(Track));
  fireEvent.change(view.getByPlaceholderText('Email or phone used at checkout'),{target:{value:mockFields.email}});
  for(const [status,message] of [['pending',/confirmation pending.+do not pay again/],['paid',/Payment received/],
    ['refunded',/Refund recorded/],['failed',/unsuccessful.+do not pay again/],[undefined,null]]){
    data.onlinePaymentStatus=status;
    await act(async()=>{fireEvent.submit(view.container.querySelector('form'));});
    if(message) assert.match(view.getByRole('status').textContent,message);
    else assert.equal(view.queryByText('Online payment'),null);
    assert.equal(view.queryByRole('button',{name:/pay/i}),null);
    const help=view.queryByText('Ask about this payment on WhatsApp');
    assert.equal(Boolean(help),['pending','failed'].includes(status));
    if(help) assert.ok(!help.href.includes(encodeURIComponent(mockFields.email)));
  }
});

test('Razorpay success requires a paid verification response for the same order', async () => {
  let sdk;
  window.Razorpay = class {
    constructor(options) { sdk = options; }
    on() {}
    open() {}
  };
  const order = { _id:'abc', orderNumber:'SNR01001', status:'pending', payment:{method:'razorpay',status:'pending'} };
  let verified;
  const flow = await checkoutFixture(async url => {
    if (url === '/orders') return {data:{success:true, order}};
    if (url === '/orders/payment/create') return {data:{id:'rzp-order', amount:100000, currency:'INR'}};
    return {data:{success:true, order:verified}};
  });
  await flow.submit('razorpay');
  const paid = {...order, status:'confirmed', payment:{method:'razorpay',status:'paid'}};
  for (verified of [undefined, order, {...paid, orderNumber:'SNR01002'}]) {
    await act(async () => { await sdk.handler({}); });
    assert.deepEqual(flow.navigations, []);
    assert.deepEqual(flow.actions, []);
  }
  verified = paid;
  await act(async () => { await sdk.handler({}); });
  checkSuccess(flow);
});

test('WhatsApp enquiry keeps the bag, sends no order or address and handles a blocked popup', async t => {
  const sent = [];
  const flow = await checkoutFixture(async () => { throw Error('Unexpected API call'); });
  t.mock.method(window, 'open', url => { flow.links.push(url); return null; });
  t.mock.method(global, 'fetch', async (url, options) => {
    sent.push({url, options});
    return {ok:true, json:async () => ({ok:true})};
  });
  await flow.submit('whatsapp');
  fireEvent.click(flow.view.getByText('Cancel'));
  assert.equal(sent.length, 0);
  await flow.submit('whatsapp');
  await act(async () => { fireEvent.click(flow.view.getByText(/Open WhatsApp/)); });
  assert.deepEqual(flow.actions, []);
  assert.deepEqual(flow.calls, []);
  assert.deepEqual(flow.navigations, []);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://api.example.invalid/api/enquiries');
  assert.equal(sent[0].options.keepalive, true);
  const fields = Object.fromEntries(sent[0].options.body);
  assert.equal(fields.phone, mockFields.phone);
  assert.equal(fields.page, '/checkout');
  assert.equal(fields.email, mockFields.email);
  assert.equal(fields.checkoutReminder, 'true');
  assert.deepEqual(JSON.parse(fields.cartItems), [{productId:item.id, qty:2}]);
  assert.equal(fields.interest, 'WhatsApp cart enquiry');
  assert.equal(fields.payment, undefined);
  assert.equal(fields.address, undefined);
  assert.equal(flow.links.length, 1);
  const text = new URL(flow.links[0]).searchParams.get('text');
  assert.match(text, /Test × 2/);
  for (const value of [mockFields.phone, mockFields.email, mockFields.line1, mockFields.pincode, 'Order Ref']) {
    assert.equal(text.includes(value), false);
  }
  assert.ok(flow.view.getByText(/no order was placed/));
  assert.deepEqual(flow.events, ['whatsapp','enquiry']);
});

test('a failed enquiry never falls through to payment and needs no delivery address', async t => {
  const flow = await checkoutFixture(async () => {}, {fill:false});
  t.mock.method(window, 'open', url => { flow.links.push(url); return null; });
  t.mock.method(global, 'fetch', async () => { throw Error('offline'); });
  await flow.submit('whatsapp');
  assert.equal(flow.view.queryByText(/Open WhatsApp/), null);
  for (const name of ['name','phone','email']) fireEvent.change(flow.view.container.querySelector('#'+name),{target:{value:mockFields[name]}});
  await flow.submit('whatsapp');
  await act(async () => { fireEvent.click(flow.view.getByText(/Open WhatsApp/)); });
  assert.ok(flow.view.getByText(/couldn’t verify the website copy/));
  assert.equal(flow.links.length, 1);
  assert.deepEqual(flow.actions, []);
  assert.deepEqual(flow.calls, []);
  assert.deepEqual(flow.navigations, []);
  assert.deepEqual(flow.events, ['whatsapp','enquiry_failed']);
});

test('WhatsApp enquiry with reminder disabled does not start payment, create an order or clear the bag', async t => {
  const flow = await checkoutFixture(async () => {});
  t.mock.method(window, 'open', url => { flow.links.push(url); return null; });
  const sent = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    sent.push({url, options});
    return {ok:true, json:async () => ({ok:true})};
  });
  fireEvent.click(flow.view.getByLabelText('Checkout email reminder'));
  await flow.submit('whatsapp');
  await act(async () => { fireEvent.click(flow.view.getByText(/Open WhatsApp/)); });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://api.example.invalid/api/enquiries');
  assert.equal(sent[0].options.body.get('checkoutReminder'), 'false');
  assert.equal(sent[0].options.body.has('cartItems'), false);
  assert.equal(flow.links.length, 1);
  assert.deepEqual(flow.actions, []);
  assert.deepEqual(flow.calls, []);
  assert.deepEqual(flow.navigations, []);
  assert.deepEqual(flow.events, ['whatsapp','enquiry']);
});

test('the standard Hanuman Chalisa keychain can be ordered as pictured without a WhatsApp promise', () => {
  const { CustomisationRow } = component('pages/CheckoutPage.jsx', {
    'react-router-dom': { useNavigate: () => () => {}, Link: 'a' },
    '../utils/api': { __esModule: true, default: {}, fmt: String },
    '../utils/growth': growth,
    '../utils/whatsapp': {},
    '../utils/enquiry': enquiry,
    '../utils/checkoutActivity': {},
    '../utils/giftItems': {},
    '../context/CartContext': {},
    '../components/ApprovedCatalogue': {},
    '../components/SEOHead': () => null,
  });
  const standard = {...item, id: '6b0fc9cdebf4a4c2e1d5d1a1', category: 'Gifts', customisationLater: true};
  const calls = [];
  const onChange = (...args) => calls.push(args);
  const view = render(h(CustomisationRow, {item:standard, onChange}));
  const choice = view.getByRole('button', {name: 'Order as shown — no customisation'});
  assert.equal(choice.type, 'button');
  fireEvent.click(choice);
  assert.deepEqual(calls, [[standard.key, 'Order as shown — no customisation.', false]]);
  view.rerender(h(CustomisationRow, {item: {...standard, customisation: calls[0][1], customisationLater:false}, onChange}));
  assert.equal(view.getByRole('button', {name: 'Order as shown — no customisation'}).getAttribute('aria-pressed'), 'true');
  view.rerender(h(CustomisationRow, {item: {...standard, id: 'other-personalised-gift'}, onChange}));
  assert.equal(view.queryByRole('button', {name: 'Order as shown — no customisation'}), null);
});
