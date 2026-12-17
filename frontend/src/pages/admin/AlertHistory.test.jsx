import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import AlertHistory from './AlertHistory';
import API, { ADMIN_TOKEN_KEY } from '../../utils/api';

jest.mock('../../utils/api', () => ({
  __esModule: true, ADMIN_TOKEN_KEY: 'snera_admin_token', default: { get: jest.fn() },
}));

const deviceKey = 'snera_background_alert_device';
const postMessage = jest.fn();
const registration = { active: { postMessage } };
function event(id, age = 30000, overrides = {}) {
  return {
    id, topic: 'enquiry', status: 'accepted', receipt: 'secret-' + id,
    at: new Date(Date.now() - age).toISOString(), ...overrides,
  };
}
const response = (...events) => ({ data: { events } });
async function tick(ms = 0) {
  await act(async () => { jest.advanceTimersByTime(ms); });
}

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.setItem(ADMIN_TOKEN_KEY, 'session');
  localStorage.setItem(deviceKey, 'my-device');
  window.Notification = { permission: 'granted' };
  navigator.serviceWorker = { ready: Promise.resolve(registration) };
  API.get.mockResolvedValue(response(event('one')));
});
afterEach(() => {
  jest.useRealTimers();
  jest.resetAllMocks();
  jest.restoreAllMocks();
  localStorage.clear();
  delete window.Notification;
  delete navigator.serviceWorker;
});

test('lists recent events without exposing customer data or receipts and distinguishes push acceptance from display', async () => {
  API.get.mockResolvedValue(response(event('one', 30000, { customer: 'private name' }),
    event('two', 60000, { topic: 'paid', status: 'confirmed' }),
    event('three', 90000, { topic: 'order', status: 'fallback' })));
  render(<AlertHistory/>);
  await tick();
  expect(API.get).toHaveBeenCalledWith('/admin/alerts/history', expect.objectContaining({
    headers: { 'X-Snera-Device': 'my-device' },
  }));
  fireEvent.click(screen.getByText('Alerts'));
  const history = within(screen.getByRole('list', { name: 'Recent alerts' }));
  expect(history.getByText('New enquiry')).toBeInTheDocument();
  expect(history.getByText(/awaiting confirmation/)).toBeInTheDocument();
  expect(history.getByText('Payment received')).toBeInTheDocument();
  expect(history.getByText('Push confirmed by browser')).toBeInTheDocument();
  expect(history.getByText('Shown while admin was open')).toBeInTheDocument();
  expect(document.body.innerHTML).not.toMatch(/secret-|private name/);
  expect(postMessage).toHaveBeenCalledTimes(1);
  expect(postMessage).toHaveBeenCalledWith({ type: 'snera-catchup', topic: 'enquiry', receipt: 'secret-one' });
  await tick(20000);
  expect(API.get).toHaveBeenCalledTimes(2);
  expect(postMessage).toHaveBeenCalledTimes(1);
});

test('catches up only recent, unconfirmed real alerts with a receipt, after the initial push grace period', async () => {
  API.get.mockResolvedValue(response(event('young', 14999), event('test', 20000, { topic: 'test' }),
    event('missing', 35000, { receipt: undefined }), event('disabled', 45000, { status: 'inactive' }),
    event('unknown', 60000, { topic: 'private name' }), event('old', 15 * 60000 + 1)));
  render(<AlertHistory/>);
  await tick();
  expect(postMessage).not.toHaveBeenCalled();
  await tick(20000);
  expect(postMessage).toHaveBeenCalledTimes(1);
  expect(postMessage).toHaveBeenCalledWith({ type: 'snera-catchup', topic: 'enquiry', receipt: 'secret-young' });
});

test('history works without a device and never triggers alerts without permission', async () => {
  localStorage.removeItem(deviceKey);
  render(<AlertHistory/>);
  await tick();
  expect(API.get.mock.calls[0][1]).not.toHaveProperty('headers');
  expect(screen.getByText(/New enquiry ·/)).toBeInTheDocument();
  localStorage.setItem(deviceKey, 'my-device');
  window.Notification.permission = 'denied';
  await tick(20000);
  expect(postMessage).not.toHaveBeenCalled();
});

test('refreshes on return and reconnect, pauses when hidden or offline, and stops on unmount', async () => {
  const visibility = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const online = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  const view = render(<AlertHistory/>);
  await tick(20000);
  expect(API.get).not.toHaveBeenCalled();
  visibility.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  await tick();
  expect(API.get).toHaveBeenCalledTimes(1);
  online.mockReturnValue(false);
  await tick(20000);
  expect(API.get).toHaveBeenCalledTimes(1);
  online.mockReturnValue(true);
  fireEvent(window, new Event('online'));
  await tick();
  expect(API.get).toHaveBeenCalledTimes(2);
  view.unmount();
  fireEvent(window, new Event('online'));
  await tick(20000);
  expect(API.get).toHaveBeenCalledTimes(2);
});

test.each([ADMIN_TOKEN_KEY, deviceKey])('rechecks %s when a delayed worker becomes ready', async key => {
  let activate;
  navigator.serviceWorker.ready = new Promise(resolve => { activate = resolve; });
  render(<AlertHistory/>);
  await tick();
  localStorage.removeItem(key);
  await act(async () => activate(registration));
  expect(postMessage).not.toHaveBeenCalled();
});

test('a failed refresh keeps the last known history with a warning and retries automatically', async () => {
  render(<AlertHistory/>);
  await tick();
  API.get.mockRejectedValueOnce(new Error('private error'));
  await tick(20000);
  expect(screen.getByText(/Couldn’t refresh/)).toBeInTheDocument();
  expect(screen.getByText('New enquiry')).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('private error');
  await tick(20000);
  expect(screen.queryByText(/Couldn’t refresh/)).not.toBeInTheDocument();
});
