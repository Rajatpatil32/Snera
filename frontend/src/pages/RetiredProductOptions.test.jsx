import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import API from '../utils/api';
import ProductDetailPage from './ProductDetailPage';

jest.mock('../utils/api', () => ({ __esModule: true, default: { get: jest.fn() } }));

const xmart = 'casesafe-xmart-8k-borderless-tempered-glass-iphone-13-17-9217180074122';
function display(slug, status) {
  API.get.mockRejectedValueOnce({ response: { status } });
  render(<HelmetProvider>
    <MemoryRouter initialEntries={['/product/' + slug + '?size=iPhone+17']} future={{ v7_startTransition:true, v7_relativeSplatPath:true }}>
      <Routes><Route path="/product/:slug" element={<ProductDetailPage/>}/></Routes>
    </MemoryRouter>
  </HelmetProvider>);
}

test('retired glass preserves noindex, labels a different protector and drops the old size', async () => {
  display(xmart, 404);
  expect(await screen.findByRole('heading', {name:'Product not found'})).toBeVisible();
  expect(screen.getByRole('link', {name:/Privacy tempered glass for iPhone 13–15/})).toHaveAttribute('href','/product/privacy-tempered-glass-screen-protector-for-iphone');
  expect(screen.getByRole('link', {name:'Browse all screen protectors'})).toHaveAttribute('href','/collection/phone-cases-accessories?model=Screen+Protector&kind=accessory');
  expect(screen.getByRole('link', {name:'Back to Shop'})).toHaveAttribute('href','/shop');
  await waitFor(() => expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content','noindex, nofollow'));
});

test.each([
  ['personalized-couple-phone-case-with-names-eyes-on-you-illustrated-design', 'Browse personalised phone cases'],
  ['personalized-couple-phone-case-with-names-together-forever-illustrated-design', 'Browse personalised phone cases'],
  ['alpin-loop-for-apple-watch-rugged-stylish-band-for-adventurers', 'Browse watch straps'],
  ['personalized-name-pink-girl-floral-phone-case', 'See a different pink floral name case'],
  ['personalized-pink-bow-girl-phone-case-with-name-floral-aesthetic-cover', 'See a different pink floral name case'],
  ['personalized-doctor-name-phone-case-custom-medical-cover', 'Browse personalised phone cases'],
])('retired %s offers only relevant alternatives', async (slug, label) => {
  display(slug, 410);
  expect(await screen.findByRole('link', {name:label})).toBeVisible();
  expect(screen.queryByText(/Privacy tempered glass/)).toBeNull();
  if (slug.includes('doctor')) expect(screen.queryByText(/pink floral/)).toBeNull();
});

test('unknown slugs and temporary failures never show alternatives', async () => {
  display(xmart + '-another', 404);
  expect(await screen.findByText('Product not found')).toBeVisible();
  expect(screen.queryByRole('navigation', {name:'Product alternatives'})).toBeNull();
});

test('service failures keep the retry action even on a retired path', async () => {
  API.get.mockRejectedValueOnce({response:{status:503}});
  display(xmart, 503);
  expect(await screen.findByRole('button', {name:'Try again'})).toBeVisible();
  expect(screen.queryByRole('navigation', {name:'Product alternatives'})).toBeNull();
});
