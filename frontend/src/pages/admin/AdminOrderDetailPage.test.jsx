import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import API from '../../utils/api';
import AdminOrderDetailPage from './AdminOrderDetailPage';

jest.mock('../../utils/api', () => ({ get: jest.fn(), patch: jest.fn() }));

const order = {
  _id: '123', orderNumber: 'SNR01234', createdAt: '2026-05-13T20:03:00Z', updatedAt: '2026-05-14T20:03:00.000Z',
  status: 'pending', courier: 'DTDC', trackingId: '1234', notes: 'Gift wrap',
  customer: { name: 'Test customer', email: 'buyer@example.com' },
  address: { line1: '1 Main Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
  payment: { status: 'paid', method: 'razorpay', razorpayPaymentId: 'payment_123' },
  items: [
    { name: 'Tee', image: 'https://cdn.snera.in/images/blue.webp', colour: 'Blue', size: 'M', qty: 2, price: 150.25, measurements: { chest: 90 }, customisation: 'Team A' },
    { name: 'Tee', image: 'https://cdn.snera.in/images/red.webp', colour: 'Red', size: 'L', qty: 1, price: 150, customisationLater: true },
  ],
  subtotal: 450.5, shippingFee: 50, total: 500.5,
};

function OrdersList() {
  const { state } = useLocation();
  return <p>{state.ordersQuery}</p>;
}

function openOrder(state = {}) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/admin/orders/123', state }]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/admin/orders/:id" element={<AdminOrderDetailPage/>}/>
        <Route path="/admin/orders" element={<OrdersList/>}/>
      </Routes>
    </MemoryRouter>
  );
}

const saveButton = () => screen.getByRole('button', { name: 'Save changes' });

beforeEach(() => {
  API.get.mockReset().mockResolvedValue({ data: order });
  API.patch.mockReset();
});

test('keeps each photo, variant, quantity, amount and instructions together and restores order filters', async () => {
  openOrder({ ordersSearch: '?status=pending&page=2', ordersQuery: 'customer search' });
  const [blue, red] = await screen.findAllByRole('listitem');
  expect(within(blue).getByRole('img')).toHaveAttribute('src', 'https://cdn.snera.in/images/blue.webp');
  expect(within(blue).getByText('Blue')).toBeVisible();
  expect(within(blue).getByText('M')).toBeVisible();
  expect(blue).toHaveTextContent('Qty 2 ₹150.25 each');
  expect(blue).toHaveTextContent('₹300.50');
  expect(blue).toHaveTextContent('Measurements (cm) chest 90');
  expect(blue).toHaveTextContent('Team A');
  expect(within(red).getByRole('img')).toHaveAttribute('src', 'https://cdn.snera.in/images/red.webp');
  expect(within(red).getByText('Red')).toBeVisible();
  expect(within(red).getByText('L')).toBeVisible();
  expect(red).toHaveTextContent('WhatsApp');
  expect(red).not.toHaveTextContent('Team A');

  fireEvent.click(within(red).getByRole('button'));
  const preview = screen.getByRole('dialog');
  expect(within(preview).getByRole('img')).toHaveAttribute('src', order.items[1].image);
  expect(preview).toHaveTextContent('Red · L · Qty 1');
  fireEvent.click(within(preview).getByRole('button', { name: 'Close photo' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  expect(screen.getByText('3 units')).toBeVisible();
  expect(screen.getByText('₹500.50')).toBeVisible();
  expect(screen.getByText('payment_123')).toBeVisible();
  expect(screen.getByText(/14 May .*1:33.*IST/)).toBeVisible();
  expect(screen.getByLabelText('Order notes')).toHaveValue('Gift wrap');
  expect(saveButton()).toBeDisabled();

  const back = screen.getByRole('link', { name: /Back to orders/ });
  expect(back).toHaveAttribute('href', '/admin/orders?status=pending&page=2');
  fireEvent.click(back);
  expect(await screen.findByText('customer search')).toBeVisible();
});

test('offers retry on load failure and ignores an invalid back path', async () => {
  API.get.mockRejectedValueOnce(new Error('offline'));
  openOrder({ ordersSearch: 'https://example.com' });
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load');
  expect(screen.getByRole('link')).toHaveAttribute('href', '/admin/orders');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(order.orderNumber)).toBeVisible();
  expect(API.get).toHaveBeenCalledTimes(2);
});

test('preserves edits on failure and sends only changed fields plus the order version', async () => {
  API.patch.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { ...order, trackingId: '', notes: 'Keep flat', status: 'processing' } });
  openOrder();
  const notes = await screen.findByLabelText('Order notes');
  fireEvent.change(notes, { target: { value: 'Keep flat' } });
  fireEvent.change(screen.getByLabelText('Tracking ID'), { target: { value: ' ' } });
  fireEvent.click(saveButton());
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
  expect(notes).toHaveValue('Keep flat');
  fireEvent.click(saveButton());
  expect(await screen.findByText('Order updated.')).toBeVisible();
  expect(API.patch).toHaveBeenLastCalledWith('/orders/123', { trackingId: '', notes: 'Keep flat', expectedUpdatedAt: order.updatedAt });
  expect(screen.getByRole('combobox', { name: 'Order status' })).toHaveValue('processing');
  expect(saveButton()).toBeDisabled();
});

test('warns about shipping mail, blocks stale edits and refreshes on explicit request', async () => {
  API.get.mockResolvedValueOnce({ data: order }).mockResolvedValueOnce({ data: { ...order, notes: 'Updated by colleague' } });
  API.patch.mockRejectedValueOnce({ response: { status: 409 } });
  openOrder();
  const status = await screen.findByRole('combobox', { name: 'Order status' });
  fireEvent.change(status, { target: { value: 'shipped' } });
  expect(screen.getByText(/trigger a shipping email/)).toBeVisible();
  fireEvent.click(saveButton());
  expect(await screen.findByRole('alert')).toHaveTextContent('changed while you were editing');
  expect(API.patch).toHaveBeenCalledWith('/orders/123', { status: 'shipped', expectedUpdatedAt: order.updatedAt });
  expect(saveButton()).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Discard edits/ }));
  expect(await screen.findByDisplayValue('Updated by colleague')).toBeVisible();
  expect(screen.getByRole('combobox', { name: 'Order status' })).toHaveValue('pending');
});

test('handles a missing image and signals a WhatsApp confirmation before any update', async () => {
  API.get.mockResolvedValueOnce({ data: {
    ...order, payment: { method: 'whatsapp', status: 'pending' },
    items: [{ ...order.items[0], image: null }],
  } });
  openOrder();
  expect(await screen.findByRole('img', { name: 'No photo for Tee' })).toBeVisible();
  const status = screen.getByRole('combobox', { name: 'Order status' });
  fireEvent.change(status, { target: { value: 'confirmed' } });
  expect(screen.getByText(/order confirmation email/)).toBeVisible();
  expect(API.patch).not.toHaveBeenCalled();
});
