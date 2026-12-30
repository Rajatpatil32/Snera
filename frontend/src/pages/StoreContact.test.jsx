import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { buildWhatsAppUrl, whatsAppLink } from '../utils/whatsapp';
import API from '../utils/api';
import { trackGrowth } from '../utils/growth';
import ContactPage from './ContactPage';

jest.mock('../utils/api', () => ({ post: jest.fn() }));
jest.mock('../utils/growth', () => ({ trackGrowth: jest.fn() }));

const owner = 'https://wa.me/919407104122';

test('chat and order links use the same Indian number without altering message text', () => {
  expect(whatsAppLink()).toBe(owner);
  const message = 'Order #18 & size XL + name देव\n₹1,299';
  const order = new URL(whatsAppLink(message));
  expect(order.origin + order.pathname).toBe(owner);
  expect(order.searchParams.get('text')).toBe(message);
  const chat = new URL(buildWhatsAppUrl(message, '/custom'));
  expect(chat.origin + chat.pathname).toBe(owner);
  expect(chat.searchParams.get('text')).toContain(message);
  expect(chat.searchParams.get('text')).toContain('snera.in/custom');
});

test('contact page shows actionable WhatsApp and email links and explains the draft', () => {
  const scroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    render(<HelmetProvider><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ContactPage />
    </MemoryRouter></HelmetProvider>);
    expect(screen.getByRole('link', { name: '+91 94071 04122' }).href).toBe(owner);
    expect(screen.getByRole('link', { name: 'contact@snera.in' }).href).toBe('mailto:contact@snera.in');
    expect(screen.getByRole('button', { name: 'Open email draft' }).type).toBe('submit');
    expect(screen.queryByText('Message Sent')).toBeNull();
  } finally {
    scroll.mockRestore();
  }
});

function prepareContact() {
  render(<HelmetProvider><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <ContactPage/>
  </MemoryRouter></HelmetProvider>);
  const fields = { Name: '  Sample Customer ', Email: 'sample@example.test', Subject: 'product', Message: '  Mugs & tees?  ' };
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  return screen.getByRole('button', { name: 'Send to SNERA' });
}

test('direct send posts once with a subject label and waits for acceptance', async () => {
  let finish;
  API.post.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const send = prepareContact();
  expect(API.post).not.toHaveBeenCalled();
  fireEvent.click(send);
  expect(send).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Open email draft' })).toBeDisabled();
  fireEvent.submit(send.form);
  expect(API.post).toHaveBeenCalledTimes(1);
  expect(API.post).toHaveBeenCalledWith('/enquiries', {
    source: 'contact', name: 'Sample Customer', email: 'sample@example.test',
    interest: 'Product Question', message: 'Mugs & tees?', page: '/contact', website: '',
  }, { timeout: 25000 });
  expect(trackGrowth).not.toHaveBeenCalled();
  finish({ data: { ok: true } });
  await screen.findByText(/SNERA received your enquiry/);
  expect(screen.getByLabelText('Message')).toHaveValue('');
  expect(trackGrowth.mock.calls).toEqual([['enquiry', undefined, undefined, undefined]]);
});

test.each(['rejected', 'offline'])('direct send preserves a draft when %s', async reason => {
  if (reason === 'offline') API.post.mockRejectedValueOnce(new Error('timeout'));
  else API.post.mockResolvedValueOnce({ data: { ok: false } });
  fireEvent.click(prepareContact());
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Message')).toHaveValue('  Mugs & tees?  ');
  expect(screen.getByRole('button', { name: 'Open email draft' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Send to SNERA' })).toBeEnabled();
  expect(screen.queryByText(/SNERA received/)).toBeNull();
  expect(trackGrowth).toHaveBeenCalledWith('enquiry_failed');
});

test('opening an email draft leaves the form intact and does not submit to the website', () => {
  prepareContact();
  const location = Object.getOwnPropertyDescriptor(window, 'location');
  try {
    Object.defineProperty(window, 'location', { configurable: true, value: { href: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open email draft' }));
    const draft = new URL(window.location.href);
    expect(draft.protocol).toBe('mailto:');
    expect(draft.pathname).toBe('contact@snera.in');
    expect(draft.searchParams.get('subject')).toBe('Product Question');
    expect(draft.searchParams.get('body')).toBe('Mugs & tees?\r\n\r\nSample Customer\r\nsample@example.test');
  } finally {
    Object.defineProperty(window, 'location', location);
  }
  expect(screen.getByLabelText('Message')).toHaveValue('  Mugs & tees?  ');
  expect(API.post).not.toHaveBeenCalled();
  expect(trackGrowth).not.toHaveBeenCalled();
});

test.each([
  ['Name', ' x '], ['Name', 'a'.repeat(81)], ['Email', 'bad@local'],
  ['Email', 'a'.repeat(250) + '@b.test'], ['Message', ' ? '], ['Message', 'a'.repeat(1001)],
])('validates %s before sending', (label, value) => {
  const send = prepareContact();
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.submit(send.form);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(API.post).not.toHaveBeenCalled();
});
