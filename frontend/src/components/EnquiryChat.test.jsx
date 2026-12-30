import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { trackGrowth } from '../utils/growth';
import EnquiryChat from './EnquiryChat';

jest.mock('../utils/growth', () => ({ trackGrowth: jest.fn() }));
jest.mock('../utils/api', () => ({ getUri: ({ url }) => 'https://api.example.test/api' + url }));

const previousFetch = global.fetch;
const accepted = { ok: true, json: async () => ({ ok: true }) };

beforeEach(() => {
  global.fetch = jest.fn();
  jest.spyOn(window, 'open').mockReturnValue(null);
  render(<MemoryRouter initialEntries={['/product/mug?private=123#extra']}
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <EnquiryChat/>
  </MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /open chat/i }));
});

afterEach(() => {
  global.fetch = previousFetch;
  jest.restoreAllMocks();
});

function type(value) {
  const box = screen.getByLabelText('Your message');
  fireEvent.change(box, { target: { value } });
  return box;
}

test('starts the anonymous website request before the WhatsApp handoff and waits for acceptance', async () => {
  let finish;
  global.fetch.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const box = type('  Need 2 mugs & a tee  ');
  const send = screen.getByRole('button', { name: /Connect on WhatsApp/ });
  fireEvent.click(send);
  expect(global.fetch.mock.invocationCallOrder[0]).toBeLessThan(window.open.mock.invocationCallOrder[0]);
  const [url, options] = global.fetch.mock.calls[0];
  expect(url).toBe('https://api.example.test/api/enquiries');
  expect(options).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
  expect(Object.fromEntries(options.body)).toEqual({ message: 'Need 2 mugs & a tee', page: '/product/mug', website: '' });
  expect(window.open.mock.calls[0][0]).not.toMatch(/private|extra/);
  expect(send).toBeDisabled();
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(window.open).toHaveBeenCalledTimes(1);
  expect(trackGrowth.mock.calls).toEqual([['whatsapp']]);
  finish(accepted);
  await screen.findByText(/received your enquiry/);
  expect(box).toHaveValue('');
  expect(trackGrowth.mock.calls).toEqual([['whatsapp'], ['enquiry']]);
});

test.each(['network', 'http', 'rejected'])('preserves a draft after %s failure and retries only the website copy', async failure => {
  if (failure === 'network') global.fetch.mockRejectedValueOnce(new Error('offline'));
  else global.fetch.mockResolvedValueOnce({ ok: failure !== 'http', json: async () => ({ ok: failure === 'http' }) });
  const box = type('Hi');
  fireEvent.keyDown(box, { key: 'Enter' });
  await screen.findByText(/couldn’t confirm/);
  expect(box).toHaveValue('Hi');
  expect(trackGrowth).not.toHaveBeenCalledWith('enquiry');
  global.fetch.mockResolvedValueOnce(accepted);
  fireEvent.click(screen.getByRole('button', { name: /Retry website copy/ }));
  await screen.findByText(/received your enquiry/);
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(window.open).toHaveBeenCalledTimes(1);
  expect(trackGrowth.mock.calls).toEqual([['whatsapp'], ['enquiry_failed'], ['enquiry']]);
});

test('a single non-space character cannot submit by button or Enter', () => {
  const box = type(' x ');
  expect(screen.getByRole('button', { name: /Connect on WhatsApp/ })).toBeDisabled();
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(global.fetch).not.toHaveBeenCalled();
  expect(window.open).not.toHaveBeenCalled();
});
