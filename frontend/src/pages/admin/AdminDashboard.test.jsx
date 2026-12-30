import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import API from '../../utils/api';
import AdminDashboard from './AdminDashboard';

jest.mock('../../utils/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  fmt: value => '₹' + value,
}));

const counts = { total: 15, active: 12, featured: 2 };
const order = {
  _id: 'abc', orderNumber: 'SNR01005', createdAt: '2026-05-13T20:03:00Z',
  items: [{ name: 'Sunset tee', qty: 3, image: 'https://cdn.snera.in/images/tee.webp' }],
  customer: { name: 'Customer', email: 'buyer@example.com' },
  status: 'processing', total: 450, payment: { status: 'paid', method: 'razorpay' },
};
const stats = {
  totalOrders: 10, pendingOrders: 2, confirmedOrders: 1, processingOrders: 1,
  shippedOrders: 1, deliveredOrders: 4, cancelledOrders: 1, totalRevenue: 1250,
  todayOrders: 1, recentOrders: [order],
};

function visit() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AdminDashboard/>
    </MemoryRouter>
  );
}

beforeEach(() => {
  API.get.mockReset().mockImplementation(async path => {
    if (path === '/orders/stats/summary') return { data: stats };
    if (path === '/products/admin/counts') return { data: counts };
    throw new Error('Unexpected request');
  });
});
afterEach(() => jest.restoreAllMocks());

test('shows the India date, order photos and links to each fulfilment queue with just two requests', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(order.createdAt));
  visit();
  const recent = within(await screen.findByRole('region', { name: 'Recent orders' }));
  expect(screen.getByText(/14 May 2026 · IST/)).toBeInTheDocument();
  expect(recent.getByRole('img')).toHaveAttribute('src', order.items[0].image);
  expect(recent.getByText('Qty 3')).toBeVisible();
  expect(recent.getByText(order.customer.email)).toBeVisible();
  expect(recent.getByRole('link', { name: order.orderNumber })).toHaveAttribute('href', '/admin/orders/abc');
  expect(screen.getByText('40%')).toBeVisible();
  expect(screen.getByRole('link', { name: /Orders today/ })).toHaveAttribute('href', '/admin/orders?today=1');
  expect(screen.getByText('₹1,250')).toBeVisible();
  const queues = within(screen.getByRole('navigation', { name: 'Orders by status' }));
  for (const label of ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled']) {
    const status = label.toLowerCase();
    const link = queues.getByRole('link', { name: label + ' ' + stats[status + 'Orders'] });
    expect(link).toHaveAttribute('href', '/admin/orders?status=' + status);
  }
  expect(API.get).toHaveBeenCalledTimes(2);
});

test('an unavailable catalogue can retry without replacing loaded orders', async () => {
  API.get.mockResolvedValueOnce({ data: stats }).mockRejectedValueOnce(new Error('offline'));
  visit();
  const photo = await screen.findByRole('img');
  fireEvent.click(await screen.findByRole('button', { name: 'Retry product counts' }));
  expect(await screen.findByText('Hidden')).toBeVisible();
  expect(within(screen.getByRole('region', { name: 'Catalogue' })).getByText('3')).toBeVisible();
  expect(screen.getByRole('img')).toBe(photo);
  expect(API.get.mock.calls.map(([path]) => path)).toEqual([
    '/orders/stats/summary', '/products/admin/counts', '/products/admin/counts',
  ]);
});

test('order failures keep product counts and shortcuts available, and retry can resolve to no orders', async () => {
  API.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: counts })
    .mockResolvedValueOnce({ data: { ...stats, totalOrders: 0, deliveredOrders: 0, recentOrders: [] } });
  visit();
  expect(await screen.findByText('Total products')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Image library' })).toHaveAttribute('href', '/admin/images');
  expect(screen.queryByText('No orders yet.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry orders' }));
  expect(await screen.findByText('No orders yet.')).toBeVisible();
  expect(screen.queryByText('NaN%')).toBeNull();
  expect(API.get.mock.calls[2][0]).toBe('/orders/stats/summary');
});

test('leaving the dashboard cancels both requests', () => {
  API.get.mockImplementation(() => new Promise(() => {}));
  const { unmount } = visit();
  expect(API.get.mock.calls).toHaveLength(2);
  unmount();
  for (const [, config] of API.get.mock.calls) expect(config.signal.aborted).toBe(true);
});

test('inbox fetches on demand and discards private replies on close', async () => {
  visit();
  await screen.findByText('Total products');
  expect(API.get).toHaveBeenCalledTimes(2);
  const sample = {_id:'1',source:'contact',createdAt:order.createdAt,interest:'STL request',page:'/stl-files',
    message:'Could I get a 50 mm design?',email:'private@example.invalid',notified:false};
  API.get.mockResolvedValueOnce({data:{items:[sample],next:'a'.repeat(24)}});
  fireEvent.click(screen.getByRole('button',{name:'View enquiries'}));
  expect(await screen.findByText(sample.email)).toBeVisible();
  expect(screen.getByText(sample.message)).toBeVisible();
  expect(screen.getByText(/Email copy failed/)).toBeVisible();
  expect(API.get.mock.calls[2][0]).toBe('/enquiries/admin');
  API.get.mockResolvedValueOnce({data:{items:[],next:null}});
  fireEvent.click(screen.getByRole('button',{name:'Older enquiries'}));
  expect(await screen.findByText('No older website enquiries recorded.')).toBeVisible();
  expect(API.get.mock.calls[3][1].params).toEqual({before:'a'.repeat(24)});
  API.get.mockResolvedValueOnce({data:{items:[sample],next:null}});
  fireEvent.click(screen.getByRole('button',{name:'Newest enquiries'}));
  expect(await screen.findByText(sample.email)).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Hide enquiries'}));
  expect(screen.queryByText(sample.email)).toBeNull();
  expect(API.get.mock.calls[4][1].signal.aborted).toBe(true);
});
