import React, { StrictMode } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import API from './api';
import { cancelCheckoutReminder, clearCheckoutActivity, rememberCheckoutActivity, useCheckoutActivity } from './checkoutActivity';

jest.mock('./api', () => ({ __esModule: true, default: { post: jest.fn() } }));

const first = '01abcdef'.repeat(8);
const second = 'b'.repeat(64);
const day = 24 * 60 * 60 * 1000;
const advance = ms => act(async () => { jest.advanceTimersByTime(ms); });
const submitted = () => API.post.mock.calls.map(([, body]) => body);
function Checkout() {
  useCheckoutActivity();
  return <input aria-label="Name"/>;
}

beforeEach(() => {
  jest.useFakeTimers();
  sessionStorage.clear();
  API.post.mockReset().mockResolvedValue({ status: 204 });
});
afterEach(() => {
  jest.restoreAllMocks();
  clearCheckoutActivity();
  jest.useRealTimers();
});

test('no pings before a valid token, on issuing one, or while idle', async () => {
  render(<Checkout/>);
  for (const token of [null, '', first.toUpperCase(), first.slice(1), first + 'a', { token: first }]) {
    rememberCheckoutActivity(token);
    fireEvent.pointerDown(document);
  }
  expect(sessionStorage.length).toBe(0);
  rememberCheckoutActivity(first);
  await advance(60 * 60 * 1000);
  expect(API.post).not.toHaveBeenCalled();
});

test('posts only the opaque token and coalesces a burst including its trailing input', async () => {
  const view = render(<Checkout/>);
  rememberCheckoutActivity(first);
  const input = view.getByRole('textbox');
  fireEvent.pointerDown(input);
  for (let i = 0; i < 20; i++) fireEvent.keyDown(input, { key: 'c' });
  await advance(14000);
  fireEvent.input(input, { target: { value: 'Private text' } });
  expect(submitted()).toEqual([{ token: first }]);
  await advance(1000);
  expect(submitted()).toEqual([{ token: first }, { token: first }]);
  expect(API.post.mock.calls[0][0]).toBe('/orders/checkout-activity');
  expect(sessionStorage.getItem(sessionStorage.key(0))).not.toContain('Private text');
  await advance(day / 2);
  expect(API.post).toHaveBeenCalledTimes(2);
});

test('clear cancels pending work and a stale response cannot remove a replacement token', async () => {
  let reject;
  API.post.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  render(<Checkout/>);
  rememberCheckoutActivity(first);
  fireEvent.pointerDown(document);
  fireEvent.keyDown(document);
  rememberCheckoutActivity(second);
  expect(API.post.mock.calls[0][2].signal.aborted).toBe(true);
  await act(async () => { reject({ response: { status: 410 } }); });
  await advance(15000);
  fireEvent.keyDown(document);
  fireEvent.input(document);
  clearCheckoutActivity();
  await advance(30000);
  fireEvent.pointerDown(document);
  expect(submitted()).toEqual([{ token: first }, { token: second }]);
  expect(sessionStorage.length).toBe(0);
});

test('reopening and returning to a visible checkout count once, and unmount detaches listeners', async () => {
  rememberCheckoutActivity(first);
  const view = render(<StrictMode><Checkout/></StrictMode>);
  await advance(0);
  expect(API.post).toHaveBeenCalledTimes(1);
  await advance(30000);
  const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  fireEvent.keyDown(document);
  expect(API.post).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event('visibilitychange'));
  fireEvent(window, new Event('pageshow'));
  await advance(30000);
  expect(API.post).toHaveBeenCalledTimes(2);
  view.unmount();
  fireEvent.input(document);
  await advance(30000);
  expect(API.post).toHaveBeenCalledTimes(2);
  render(<Checkout/>);
  await advance(0);
  expect(API.post).toHaveBeenCalledTimes(3);
});

test('24 hours is absolute even after repeated activity and re-saving the same token', async () => {
  render(<Checkout/>);
  rememberCheckoutActivity(first);
  await advance(day - 1000);
  rememberCheckoutActivity(first);
  fireEvent.keyDown(document);
  fireEvent.input(document);
  await advance(16000);
  expect(sessionStorage.length).toBe(0);
  fireEvent.pointerDown(document);
  expect(API.post).toHaveBeenCalledTimes(1);
});

test('retry only on later activity and clear if the server reports expiry', async () => {
  render(<Checkout/>);
  rememberCheckoutActivity(first);
  API.post.mockRejectedValueOnce({ response: { status: 503 } })
    .mockResolvedValueOnce({ data: { expired: true } });
  fireEvent.pointerDown(document);
  await advance(30000);
  expect(API.post).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(document);
  await advance(0);
  expect(sessionStorage.length).toBe(0);
  fireEvent.pointerDown(document);
  expect(API.post).toHaveBeenCalledTimes(2);
});

test('disabled storage and malformed or expired data cannot break checkout', async () => {
  rememberCheckoutActivity(first);
  await advance(day);
  render(<Checkout/>);
  expect(sessionStorage.length).toBe(0);
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('Unavailable'); });
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('Unavailable'); });
  jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw Error('Unavailable'); });
  rememberCheckoutActivity(second);
  clearCheckoutActivity();
  fireEvent.pointerDown(document);
  await advance(30000);
  expect(API.post).not.toHaveBeenCalled();
});

test('switching off stops the pending follow-up and clears the session token', async () => {
  rememberCheckoutActivity(first);
  render(<Checkout/>);
  await advance(500);
  await act(async () => { await cancelCheckoutReminder(); });
  expect(submitted().at(-1)).toEqual({token:first,stop:true});
  expect(sessionStorage.length).toBe(0);
  const requests = submitted().length;
  fireEvent.pointerDown(document);
  await advance(30000);
  expect(submitted()).toHaveLength(requests);
});
