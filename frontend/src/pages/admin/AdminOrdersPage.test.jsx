import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import AdminOrdersPage from './AdminOrdersPage';
import API from '../../utils/api';

jest.mock('../../utils/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
const base = 'https://cdn.snera.in/images/';
const items = [
  { name: 'Shirt', size: 'XL', colour: 'Red', qty: 2, image: base + 'red.webp', imageFallback: base + 'back.webp' },
  { name: 'Case', size: 'Samsung', qty: 3, image: base + 'case.webp' },
  { name: 'Gift', qty: 1, image: 'https://external.invalid/file.jpg' },
];
const order = { _id: 'order1', orderNumber: 'SNR01001', total: 1200.5, items, createdAt: '2026-10-20T19:30:00Z' };
const data = { orders: [order], pages: 1, total: 1 };

function Address() {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}

beforeEach(async () => {
  API.get.mockResolvedValue({ data });
  API.post.mockResolvedValue({ data });
  render(<MemoryRouter initialEntries={['/admin/orders']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <AdminOrdersPage/><Address/>
  </MemoryRouter>);
  await screen.findByAltText('Shirt');
});

test('only loads visible lines, counts units and previews a marked backup without external requests', async () => {
  const img = await screen.findByAltText('Shirt');
  expect(img).toHaveAttribute('loading', 'lazy');
  expect(screen.queryByAltText('Case')).toBeNull();
  expect(screen.getByText('₹1,200.50')).toBeVisible();
  expect(screen.getByText('21 Oct 2026')).toBeVisible();
  fireEvent.error(img);
  expect(screen.getByAltText('Shirt')).toHaveAttribute('src', base + 'back.webp');
  fireEvent.click(screen.getByRole('button', { name: /Preview Shirt/ }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Current catalogue photo');
  fireEvent.click(screen.getByRole('button', { name: 'Close photo' }));
  fireEvent.error(screen.getByAltText('Shirt'));
  expect(screen.getByLabelText('No photo for Shirt')).toBeVisible();
  fireEvent.click(screen.getByText('+2 more · 6 units total'));
  expect(screen.getByAltText('Case')).toBeVisible();
  expect(screen.getByLabelText('No photo for Gift')).toBeVisible();
  expect(document.querySelector('img[src*="external"]')).toBeNull();
});

test('the matching product appears first and payment filters retain the private search term', async () => {
  const input = await screen.findByRole('searchbox');
  fireEvent.change(input, { target: { value: 'Cas' } });
  fireEvent.change(input, { target: { value: 'Case' } });
  await waitFor(() => { expect(API.post).toHaveBeenCalledTimes(1); expect(screen.getByAltText('Case')).toBeVisible(); });
  expect(screen.queryByAltText('Shirt')).toBeNull();
  expect(API.post).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Payment status'), { target: { value: 'paid' } });
  await waitFor(() => expect(API.post).toHaveBeenLastCalledWith('/orders/admin/search',
    { page: 1, limit: 15, q: 'Case', payment: 'paid' }, expect.any(Object)));
  expect(screen.getByText('/admin/orders?payment=paid')).toBeVisible();
  fireEvent.click(screen.getByText('Clear filters'));
  expect(await screen.findByAltText('Shirt')).toBeVisible();
  expect(input).toHaveValue('');
});
