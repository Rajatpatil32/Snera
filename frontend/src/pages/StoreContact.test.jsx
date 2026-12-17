import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { buildWhatsAppUrl, whatsAppLink } from '../utils/whatsapp';
import ContactPage from './ContactPage';

const owner = 'https://wa.me/919009651839';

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
    expect(screen.getByRole('link', { name: '+91 90096 51839' }).href).toBe(owner);
    expect(screen.getByRole('link', { name: 'contact@snera.in' }).href).toBe('mailto:contact@snera.in');
    expect(screen.getByRole('button', { name: 'Open email draft' }).type).toBe('submit');
    expect(screen.queryByText('Message Sent')).toBeNull();
  } finally {
    scroll.mockRestore();
  }
});
