import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import API from '../utils/api';
import CheckoutPage from './CheckoutPage';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'), useNavigate: () => mockNavigate,
}));
jest.mock('../utils/api', () => ({
  __esModule: true, default: { post: jest.fn() }, fmt: value => '₹' + value, getImageUrl: value => value,
}));
jest.mock('../components/SEOHead', () => () => null);
jest.mock('../components/ApprovedCatalogue', () => ({ useCollections: () => [] }));
jest.mock('../utils/giftItems', () => ({ isGiftItem: () => false }));
jest.mock('../utils/checkoutActivity', () => ({
  rememberCheckoutActivity() {}, clearCheckoutActivity() {}, cancelCheckoutReminder() {},
}));
jest.mock('../utils/growth', () => ({
  useGrowthExposure() {}, growthOrderFields: () => ({}), trackGrowth() {},
  storefrontConfig: async () => ({ data: { codEnabled: false } }),
}));
jest.mock('../context/CartContext', () => ({
  useCart: () => ({ items: [{ id: '1234567890abcdef01234567', key: 'sample', name: 'Sample frame',
    category: '3D Car Frames', qty: 1, price: 1999 }], total: 1999, discount: 0,
    dispatch() {}, toast() {} }),
  CouponPanel: () => null,
}));

beforeEach(() => { API.post.mockReset(); mockNavigate.mockReset(); });
afterEach(() => { delete window.Razorpay; });

test('payment help survives dismissal and gives way to signed-payment recheck without starting another payment', async () => {
  const callbacks = []; const options = [];
  let verifyPaid = false;
  window.Razorpay = class {
    constructor(value) { options.push(value); this.handlers = {}; callbacks.push(this.handlers); }
    on(name, fn) { this.handlers[name] = fn; }
    open() {}
  };
  API.post.mockImplementation(async url => {
    if (url === '/orders') return { data: { success: true, order: { _id: 'fixture-order',
      orderNumber: 'SNR-FIXTURE', total: 1999, payment: { method: 'razorpay', status: 'pending' } } } };
    if (url === '/orders/payment/create') return { data: { id: 'order_fixture', key: 'rzp_test_fixture', amount: 199900, currency: 'INR' } };
    if (url === '/orders/payment/verify') return { data: { success: verifyPaid, order: {
      orderNumber: 'SNR-FIXTURE', status: verifyPaid ? 'confirmed' : 'pending',
      payment: { method: 'razorpay', status: verifyPaid ? 'paid' : 'pending' },
    } } };
    throw new Error('Unexpected request');
  });
  const view = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CheckoutPage/></MemoryRouter>);
  const cod = new URL(screen.getByText('Ask about partial COD on WhatsApp').href);
  expect(cod.pathname).toBe('/919407104122');
  expect(cod.searchParams.get('text')).toContain('Sample frame');
  expect(cod.searchParams.get('text')).toContain('₹50');
  expect(API.post).not.toHaveBeenCalled();
  const form = view.container.querySelector('form');
  for (const [key,value] of Object.entries({ name:'Fixture',email:'fixture@example.invalid',phone:'9876543210',
    line1:'Sample address',city:'Indore',state:'MP',pincode:'452001' })) {
    fireEvent.change(form.elements[key], { target: { value } });
  }
  await act(async () => { fireEvent.submit(form); });
  expect(options).toHaveLength(1);
  await act(async () => { callbacks[0]['payment.failed']({ error: { reason:'bank_account_invalid', description:'private provider detail' } }); });
  await act(async () => { options[0].modal.ondismiss(); });
  expect(screen.queryByText('Ask about partial COD on WhatsApp')).toBeNull();
  const help = screen.getByRole('alert');
  expect(help).toHaveTextContent('SNR-FIXTURE');
  expect(help).toHaveTextContent('another linked bank account or another available payment method');
  expect(help).toHaveTextContent('If money was debited, do not pay again');
  expect(help).not.toHaveTextContent('private provider detail');
  const draft = new URL(screen.getByRole('link',{name:'Get payment help on WhatsApp'}).href);
  expect(draft.pathname).toBe('/919407104122');
  expect(draft.searchParams.get('text')).toContain('SNR-FIXTURE');
  expect(draft.href).not.toMatch(/9876543210|fixture%40|address|private/i);
  expect(screen.getByRole('button',{name:/Try again · Pay/})).toBeEnabled();
  expect(screen.getByRole('link', { name: 'contact SNERA' })).toHaveAttribute('href', '/contact');
  expect(screen.getByRole('button', { name: /Pay ₹1999/ })).not.toBeDisabled();
  await act(async () => { fireEvent.submit(form); });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(options).toHaveLength(2);
  expect(options[1].order_id).toBe(options[0].order_id);
  expect(API.post.mock.calls.filter(([url]) => url === '/orders')).toHaveLength(1);
  expect(mockNavigate).not.toHaveBeenCalled();
  await act(async () => { callbacks[1]['payment.failed']({ error: { reason:'payment_timed_out' } }); });
  expect(screen.getByRole('alert')).toHaveTextContent('complete the approval promptly');
  const proof = { razorpay_order_id: 'order_fixture', razorpay_payment_id:'pay_fixture', razorpay_signature:'fixture' };
  await act(async () => { await options[1].handler(proof); });
  expect(screen.queryByText(/Payment help · Order/)).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('We could not confirm payment');
  expect(screen.getByRole('button', { name: /Pay ₹1999/ })).toBeDisabled();
  await act(async () => { options[1].modal.ondismiss(); callbacks[1]['payment.failed']({ error: { reason:'bank_account_invalid' } }); fireEvent.submit(form); });
  expect(options).toHaveLength(2);
  expect(screen.getByRole('alert')).toHaveTextContent('We could not confirm payment');
  verifyPaid = true;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Recheck payment' })); });
  expect(mockNavigate).toHaveBeenCalledWith('/order-success?order=SNR-FIXTURE', { state: { confirmedOrder:'SNR-FIXTURE' } });
  expect(API.post.mock.calls.filter(([url]) => url === '/orders')).toHaveLength(1);
  expect(options).toHaveLength(2);
});
