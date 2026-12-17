import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import API from '../../utils/api';
import DeviceTools from './DeviceTools';

jest.mock('../../utils/api', () => ({
  __esModule: true, ADMIN_TOKEN_KEY: 'token', default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

const sub = { toJSON: () => ({ endpoint: 'test' }), unsubscribe: jest.fn(async () => true) };
const reg = { pushManager: { subscribe: jest.fn(async () => sub), getSubscription: jest.fn(async () => sub) } };
beforeEach(() => {
  localStorage.setItem('token', 'mock');
  reg.pushManager.subscribe.mockResolvedValue(sub);
  reg.pushManager.getSubscription.mockResolvedValue(sub);
  sub.unsubscribe.mockResolvedValue(true);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
    register: jest.fn(async () => reg), ready: Promise.resolve(reg), getRegistration: jest.fn(async () => reg),
  } });
  window.PushManager = class {};
  window.Notification = { permission: 'default', requestPermission: jest.fn(async () => 'granted') };
  API.get.mockResolvedValue({ data: { publicKey: 'key' } });
  API.post.mockResolvedValue({ data: { id: 'device' } });
  API.delete.mockResolvedValue({});
});
afterEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  delete navigator.serviceWorker;
  delete window.Notification;
  delete window.PushManager;
});

test('only requests permission after a tap, tests only the selected device and can unsubscribe', async () => {
  render(<DeviceTools/>);
  expect(window.Notification.requestPermission).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Enable alerts'));
  fireEvent.click(await screen.findByText('Test alert'));
  await screen.findByText(/Test sent/);
  expect(API.post).toHaveBeenCalledWith('/admin/alerts/device/device/test');
  expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: 'key' });
  fireEvent.click(screen.getByText('Turn off alerts'));
  await waitFor(() => expect(sub.unsubscribe).toHaveBeenCalled());
  expect(API.delete).toHaveBeenCalledWith('/admin/alerts/device/device', expect.anything());
  expect(API.post).toHaveBeenCalledWith('/admin/alerts/device', expect.objectContaining({ persistent: true }));
  expect(localStorage.getItem('snera_background_alert_device')).toBeNull();
});

test('denying notifications does not register a device', async () => {
  window.Notification.requestPermission.mockResolvedValue('denied');
  render(<DeviceTools/>);
  fireEvent.click(screen.getByText('Enable alerts'));
  await screen.findByText(/Allow notifications/);
  expect(API.post).not.toHaveBeenCalled();
  expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
});
