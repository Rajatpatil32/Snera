import React, { StrictMode } from 'react';
import { BrowserRouter, Link } from 'react-router-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CartProvider, useCart } from '../context/CartContext';
import PrivacyPolicyPage from '../pages/PrivacyPolicyPage';
import API from './api';
import GrowthConsent from './growthConsent';
import { shopEvent } from './shopAnalytics';
import { landingSource, growthOrderFields, setGrowthChoice, trackGrowth, useGrowthExposure } from './growth';

jest.mock('./api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), getUri: ({url}) => url } }));
jest.mock('./shopAnalytics', () => ({ shopEvent: jest.fn(), stopAnalytics: jest.fn() }));
jest.mock('../components/SEOHead', () => () => null);
const originalFlag = process.env.REACT_APP_GROWTH_ENABLED;
const product = { _id: '3'.repeat(24), name: 'Test', price: 120 };
const events = () => API.post.mock.calls.map(([, data]) => data);

beforeEach(() => {
  delete process.env.REACT_APP_GROWTH_ENABLED;
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/product/test?utm_source=ig&utm_campaign=gift-reel&q=private');
  if (!window.crypto?.getRandomValues) {
    let id = 1;
    Object.defineProperty(window, 'crypto', { configurable: true, value: { getRandomValues: arr => arr.fill(id++) } });
  }
  API.post.mockResolvedValue({});
  API.get.mockResolvedValue({ data: { growthTracking: true } });
});
afterEach(() => {
  if (originalFlag === undefined) delete process.env.REACT_APP_GROWTH_ENABLED;
  else process.env.REACT_APP_GROWTH_ENABLED = originalFlag;
  jest.restoreAllMocks();
  delete navigator.globalPrivacyControl;
});

function Cart() {
  const { dispatch } = useCart();
  useGrowthExposure('product', product._id, product._id);
  return <button onClick={() => dispatch({ type: 'ADD', payload: { product } })}>Add to cart</button>;
}
function shop() {
  return render(<StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <GrowthConsent/>
      <CartProvider><Cart/></CartProvider>
      <Link to="/privacy-policy?utm_source=whatsapp">Settings</Link>
    </BrowserRouter>
  </StrictMode>);
}

test('opt-in starts measurement once and enables cart handoff without shopper details', async () => {
  shop();
  const allow = await screen.findByText('SNERA only');
  expect(API.get).toHaveBeenCalledTimes(1);
  expect(API.post).not.toHaveBeenCalled();
  expect(sessionStorage.length).toBe(0);
  expect(localStorage.getItem('snera_measurement_v1')).toBeNull();
  expect(growthOrderFields()).toEqual({});
  fireEvent.click(allow);
  fireEvent.click(screen.getByText('Add to cart'));
  expect(events().map(row => row.kind)).toEqual(['visit', 'product', 'cart']);
  expect(events()[2].productId).toBe(product._id);
  expect(events()[0].session).toMatch(/^[a-f0-9]{32}$/);
  expect(new Set(events().map(row => row.eventId)).size).toBe(3);
  expect(growthOrderFields()).toEqual({ growthConsent: true, growthSession: events()[0].session });
  fireEvent.click(screen.getByText('Settings'));
  expect(events()[3]).toMatchObject({ kind: 'visit', channel: 'instagram', campaign: 'gift-reel', path: '/privacy-policy' });
  expect(JSON.stringify(events())).not.toMatch(/private|utm_|\?q=|Test|\/test/);
  fireEvent.click(screen.getByText('Turn off analytics'));
  expect(growthOrderFields()).toEqual({});
  expect(sessionStorage.length).toBe(0);
  fireEvent.click(screen.getByText('Add to cart'));
  expect(API.post).toHaveBeenCalledTimes(4);
});

test('decline, browser opt-out, disabled feature and admin pages never track', async () => {
  shop();
  fireEvent.click(await screen.findByText('Decline'));
  fireEvent.click(screen.getByText('Add to cart'));
  expect(API.post).not.toHaveBeenCalled();
  expect(sessionStorage.length).toBe(0);
  Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: true });
  expect(setGrowthChoice('allow')).toBe(false);
  delete navigator.globalPrivacyControl;
  process.env.REACT_APP_GROWTH_ENABLED = 'false';
  expect(setGrowthChoice('allow')).toBe(false);
  process.env.REACT_APP_GROWTH_ENABLED = 'true';
  window.history.replaceState(null, '', '/admin/orders');
  expect(setGrowthChoice('allow')).toBe(false);
  trackGrowth('cart', product._id);
  expect(API.post).not.toHaveBeenCalled();
});

test('after 30 minutes of inactivity a new session is issued, failed reporting never blocks shopping', async () => {
  shop();
  const allow = await screen.findByText('SNERA only');
  jest.spyOn(Date, 'now').mockReturnValue(1000);
  fireEvent.click(allow);
  Date.now.mockReturnValue(1801000);
  expect(growthOrderFields()).toEqual({});
  API.post.mockRejectedValue(new Error('offline'));
  trackGrowth('checkout');
  expect(events().map(row => row.kind)).toEqual(['visit', 'product', 'visit', 'checkout']);
  expect(events()[3].session).not.toBe(events()[0].session);
  expect(events()[3].session).toBe(events()[2].session);
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('storage disabled'); });
  expect(growthOrderFields()).toEqual({});
  expect(() => trackGrowth('payment_attempt')).not.toThrow();
  expect(events()).toHaveLength(4);
});

test('a slow config response records an already loaded product once with prior consent', async () => {
  localStorage.setItem('snera_measurement_v1', 'allow');
  let resolve;
  API.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  shop();
  expect(API.get).toHaveBeenCalledWith('/config', expect.any(Object));
  expect(API.post).not.toHaveBeenCalled();
  expect(screen.queryByText('SNERA only')).toBeNull();
  await act(async () => { resolve({ data: { growthTracking: true } }); });
  expect(events().map(row => row.kind)).toEqual(['visit', 'product']);
  expect(events()[1]).toMatchObject({ channel: 'instagram', productId: product._id });
});

test('server rejection, missing config and an offline API keep measurement off even on opted-in browsers', async () => {
  localStorage.setItem('snera_measurement_v1', 'allow');
  process.env.REACT_APP_GROWTH_ENABLED = 'true';
  for (const config of [{ growthTracking: false }, {}, { growthTracking: 'true' }, null]) {
    if (config) API.get.mockResolvedValueOnce({ data: config });
    else API.get.mockRejectedValueOnce(new Error('offline'));
    const view = shop();
    await act(async () => {});
    expect(screen.queryByText('SNERA only')).toBeNull();
    fireEvent.click(screen.getByText('Add to cart'));
    expect(growthOrderFields()).toEqual({});
    view.unmount();
  }
  expect(API.post).not.toHaveBeenCalled();
});

test('no growth config read on admin routes or if the build switch is off', () => {
  process.env.REACT_APP_GROWTH_ENABLED = 'false';
  shop().unmount();
  delete process.env.REACT_APP_GROWTH_ENABLED;
  window.history.replaceState(null, '', '/admin');
  shop();
  expect(API.get).not.toHaveBeenCalled();
});

test('privacy page exposes the current choice and explains order attribution retention', async () => {
  window.history.replaceState(null, '', '/privacy-policy');
  render(<BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <GrowthConsent/><PrivacyPolicyPage/>
  </BrowserRouter>);
  expect(await screen.findByText(/analytics are off/)).toBeVisible();
  expect(screen.getByText(/tab ID with an order for 90 days/)).toBeVisible();
  fireEvent.click(screen.getByText('SNERA only'));
  expect(screen.getByText(/analytics are on/)).toBeVisible();
  fireEvent.click(screen.getByText('Turn off analytics'));
  expect(screen.getByText(/analytics are off/)).toBeVisible();
});

test('Google opt-in changes independently of the existing SNERA session and responds to withdrawal in another tab', async () => {
  shop();
  fireEvent.click(await screen.findByText('SNERA only'));
  fireEvent.click(screen.getByText('Settings'));
  const existing = growthOrderFields();
  const views = events().filter(row => row.kind === 'visit').length;
  expect(existing.growthConsent).toBe(true);
  expect(shopEvent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Include Google'));
  expect(screen.getByText(/Optional shop analytics · SNERA and Google/)).toBeVisible();
  expect(growthOrderFields()).toEqual(existing);
  fireEvent.click(screen.getByText('Switch to SNERA only'));
  expect(screen.getByText(/Optional shop analytics · SNERA only/)).toBeVisible();
  expect(growthOrderFields()).toEqual(existing);
  fireEvent.click(screen.getByText('Include Google'));
  const key = 'snera_measurement_v1_google';
  localStorage.removeItem(key);
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key })); });
  expect(screen.getByText('Include Google')).toBeVisible();
  expect(events().filter(row => row.kind === 'visit')).toHaveLength(views);
  expect(growthOrderFields()).toEqual(existing);
  fireEvent.click(screen.getByText('Turn off analytics'));
  expect(growthOrderFields()).toEqual({});
  expect(sessionStorage.getItem('snera_measurement_tab_v1')).toBeNull();
});

test('traffic-only consent sends a single visit, product, cart and WhatsApp event without order attribution', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok:true});
  try {
    API.get.mockResolvedValue({data:{storeTraffic:true,growthTracking:false}});
    shop();
    const allow = await screen.findByText('Include Google');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(shopEvent).not.toHaveBeenCalled();
    fireEvent.click(allow);
    fireEvent.click(screen.getByText('Add to cart'));
    trackGrowth('whatsapp');
    const rows = global.fetch.mock.calls.map(([url,opts]) => {
      expect(url).toBe('/store-traffic/events');
      expect(opts).toMatchObject({credentials:'omit',referrerPolicy:'no-referrer'});
      return JSON.parse(opts.body);
    });
    const kinds = ['visit','product','cart','whatsapp'];
    expect(rows.map(row => row.kind)).toEqual(kinds);
    expect(shopEvent.mock.calls.map(([kind]) => kind)).toEqual(kinds);
    expect(new Set(rows.map(row => row.session)).size).toBe(1);
    expect(JSON.stringify(rows)).not.toMatch(/private|utm_|gift-reel/);
    expect(API.post).not.toHaveBeenCalled();
    expect(growthOrderFields()).toEqual({});
    act(() => { setGrowthChoice('decline'); });
    trackGrowth('whatsapp');
    expect(global.fetch).toHaveBeenCalledTimes(4);
    expect(shopEvent).toHaveBeenCalledTimes(4);
  } finally {
    if (originalFetch === undefined) delete global.fetch;
    else global.fetch = originalFetch;
  }
});

test('source classification discards raw URLs, ad IDs, search terms, phone numbers and email addresses', () => {
  expect(landingSource('', 'https://www.google.co.in/search?q=private').channel).toBe('organic_search');
  expect(landingSource('?gclid=paid', 'https://www.google.com')).toEqual({ channel: 'paid_search', campaign: '' });
  expect(landingSource('?utm_medium=paid_social&utm_source=ig', '').channel).toBe('paid_social');
  expect(landingSource('?utm_source=whatsapp&utm_campaign=call9988776655', '')).toEqual({ channel: 'whatsapp', campaign: '' });
  expect(landingSource('?utm_campaign=contact%40example.org', 'https://snera.in/')).toEqual({ channel: 'direct', campaign: '' });
  expect(landingSource('', 'https://www.google.com.example.org/').channel).toBe('referral');
});

test('home offers three equal in-flow choices before shoppers reach the catalogue', async () => {
  window.history.replaceState(null, '', '/');
  render(
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <header>Shop navigation</header>
      <GrowthConsent/>
      <main><div id="home-analytics-choice"/></main>
    </BrowserRouter>
  );
  const panel = await screen.findByRole('complementary', { name: 'Optional analytics' });
  expect(panel.previousElementSibling).toBe(screen.getByRole('banner'));
  expect(panel.nextElementSibling).toBe(screen.getByRole('main'));
  const actions = screen.getAllByRole('button');
  expect(actions.map(button => button.textContent)).toEqual(['SNERA only','Include Google','Decline']);
  expect(new Set(actions.map(button => button.style.cssText)).size).toBe(1);
  expect(events()).toHaveLength(0);
  expect(shopEvent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Decline'));
  expect(events()).toHaveLength(0);
  expect(shopEvent).not.toHaveBeenCalled();
});

test('Google tag status contains no session or path and never creates a page view', async () => {
  const prior = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok:true});
  try {
    API.get.mockResolvedValue({data:{storeTraffic:true,growthTracking:false}});
    shop();
    fireEvent.click(await screen.findByText('Include Google'));
    const report = shopEvent.mock.calls[0][6];
    const events = global.fetch.mock.calls.length;
    report('not-allowed');
    expect(global.fetch).toHaveBeenCalledTimes(events);
    report('loaded');
    expect(global.fetch).toHaveBeenCalledTimes(events+1);
    expect(global.fetch.mock.calls[events]).toEqual(['/store-traffic/tag-status',
      expect.objectContaining({method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        body:JSON.stringify({consent:true,status:'loaded'})})]);
    act(() => {setGrowthChoice('allow',false);});
    report('failed');
    expect(global.fetch).toHaveBeenCalledTimes(events+1);
  } finally {
    if (prior === undefined) delete global.fetch;
    else global.fetch=prior;
  }
});
