import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import API from '../utils/api';
import HomePage from './HomePage';
import Navbar from '../components/Navbar';
import EnquiryChat from '../components/EnquiryChat';
import { CartProvider } from '../context/CartContext';

jest.mock('../utils/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  fmt: value => '₹' + value,
  getImageUrl: path => path,
}));

const product = { name: 'Sample frame', slug: 'sample-frame', price: 499, images: ['/frame.webp'] };
const frames = { c: { name: 'Frames', slug: 'frames' }, products: [product] };

function show(props = {}) {
  const script = document.createElement('script');
  script.type = 'application/json';
  script.id = 'snera-home';
  script.textContent = JSON.stringify({ shelves: [frames], ...props });
  document.head.appendChild(script);
  API.get.mockImplementation(() => new Promise(() => {}));
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HelmetProvider><CartProvider><HomePage/></CartProvider></HelmetProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  document.getElementById('snera-home')?.remove();
  jest.clearAllMocks();
});

test('shows the published catalogue, NFC and one invitation shortcut during refresh', () => {
  const archived = { c: { name: 'Phone cases', slug: 'phone-cases', isActive: false }, products: [product] };
  show({ shelves: [frames, archived] });
  const picks = screen.getByRole('navigation', { name: 'Personalised products' });
  const links = within(picks).getAllByRole('link');
  expect(links.map(a => a.getAttribute('href'))).toEqual(['/personalised-nfc', '/invitations/index.html']);
  expect(links[1].textContent).toMatch(/Video invites & wedding websites/);
  expect(screen.getByRole('link', { name: 'View & order · Sample frame' }).getAttribute('href')).toBe('/product/sample-frame');
  expect(screen.queryByText('Phone cases')).toBeNull();
  expect(within(screen.getByRole('heading', { level: 1 })).getAllByRole('img')).toHaveLength(1);
});

test('respects a custom banner and keeps a product orderable after an image error', async () => {
  show({ banner: '/campaign.webp', bannerAlt: 'Seasonal collection' });
  expect(screen.getByAltText('Seasonal collection').getAttribute('src')).toBe('/campaign.webp');
  fireEvent.error(screen.getByAltText('Sample frame'));
  expect(screen.getByText('Loading image…').closest('a')).toHaveAttribute('href', '/product/sample-frame');
  fireEvent.error(await screen.findByAltText('Sample frame', {}, {timeout: 3200}));
  expect(screen.getByText('Image unavailable').closest('a').getAttribute('href')).toBe('/product/sample-frame');
});

test('gift shortcuts reach the existing sections and store routes', () => {
  show({ shelves: [{ ...frames, c: { name: 'Gifts', slug: 'gifts' } }] });
  const links = within(screen.getByRole('navigation', { name: 'Gift shortcuts' })).getAllByRole('link');
  expect(links.map(a => a.getAttribute('href'))).toEqual([
    '/collection/gifts?section=keychains', '/personalised-nfc', '/collection/gifts?section=nfc',
    '/build-your-bag-charm-pack', '/stl-files',
  ]);
});

test('carousel enables only directions that have more products', () => {
  show();
  const track = screen.getByRole('group', { name: 'Frames products' });
  Object.defineProperties(track, { clientWidth: { value: 400 }, scrollWidth: { value: 800 } });
  track.scrollBy = jest.fn();
  fireEvent.scroll(track);
  const prev = screen.getByRole('button', { name: 'Previous products' });
  const next = screen.getByRole('button', { name: 'Next products' });
  expect(prev.disabled).toBe(true);
  fireEvent.click(next);
  expect(track.scrollBy).toHaveBeenCalledWith({ left: 400 });
  track.scrollLeft = 400;
  fireEvent.scroll(track);
  expect(prev.disabled).toBe(false);
  expect(next.disabled).toBe(true);
});

test('chat opens from the header on home and remains available on store pages', () => {
  API.get.mockImplementation(() => new Promise(() => {}));
  const { container } = render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <CartProvider><Navbar/><EnquiryChat/></CartProvider>
    </MemoryRouter>
  );
  const chat = within(container.querySelector('header')).getByRole('button', { name: /open chat/i });
  expect(chat.closest('header')).toBeTruthy();
  const launcher = container.querySelector('.snera-chat-launcher');
  fireEvent.click(launcher);
  expect(screen.getByRole('dialog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close chat' }));
  expect(container.querySelector('.snera-chat-launcher')).toBeTruthy();
  chat.focus();
  fireEvent.click(chat);
  expect(screen.getByRole('textbox', { name: 'Your message' })).toBe(document.activeElement);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(chat);
  fireEvent.click(screen.getByRole('link', { name: 'Contact' }));
  expect(screen.getByRole('button', { name: /open chat/i })).toBe(container.querySelector('.snera-chat-launcher'));
});
