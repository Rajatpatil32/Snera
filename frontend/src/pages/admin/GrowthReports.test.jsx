import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import API from '../../utils/api';
import { PaymentDiagnostic } from './GrowthReports';

jest.mock('../../utils/api', () => ({
  __esModule: true, default: { get: jest.fn(), post: jest.fn() },
}));

beforeEach(() => { API.get.mockReset(); API.post.mockReset(); });

test('payment diagnostic shows safe failure and reference evidence without changing an order', async () => {
  API.get.mockResolvedValue({ data: {
    checked: 3, checkedAt: '2026-12-28T14:30:00Z', reconciliation: true, webhook: true,
    outcomes: { failed_attempts_only: 1, provider_reference_rejected: 1, matched_capture_order_paid: 1 },
    failedAttempts: [{ orderNumber: 'SNR01053', method: 'upi', reason: 'payment_timed_out',
      code: 'BAD_REQUEST_ERROR', source: 'customer', step: 'payment_authentication',
      createdAt: '2026-12-28T14:00:00Z', description: 'private provider text', email: 'private@example.invalid' }],
    referenceErrors: [{ orderNumber: 'SNR01004', outcome: 'provider_reference_rejected',
      code: 'BAD_REQUEST_ERROR', reason: 'other', source: 'unknown', step: 'unknown',
      orderCreatedAt: '2026-12-16T04:00:00Z' }],
  } });
  render(<PaymentDiagnostic/>);
  expect(API.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Check Razorpay references' }));
  expect(await screen.findByText('Failed payment attempts')).toBeVisible();
  expect(screen.getByText('SNR01053')).toBeVisible();
  expect(screen.getByText('Payment timed out')).toBeVisible();
  expect(screen.getByText('Payment authentication')).toBeVisible();
  expect(screen.getByText('28 Dec 2026, 7:30 pm IST')).toBeVisible();
  const references = screen.getByText('Unresolved order references').nextSibling;
  expect(within(references).getByText('SNR01004')).toBeVisible();
  expect(within(references).getByRole('columnheader', { name: 'Order created' })).toBeVisible();
  expect(screen.queryByText('private provider text')).not.toBeInTheDocument();
  expect(screen.queryByText('private@example.invalid')).not.toBeInTheDocument();
  expect(API.get).toHaveBeenCalledTimes(1);
  expect(API.get).toHaveBeenCalledWith('/admin/growth/payment-diagnostic', { timeout: 30000 });
  expect(API.post).not.toHaveBeenCalled();
});

test('older diagnostic responses and request failures do not imply successful payments', async () => {
  API.get.mockResolvedValueOnce({ data: { checked: 0, outcomes: {}, checkedAt: '2026-12-28T14:30:00Z' } });
  render(<PaymentDiagnostic/>);
  fireEvent.click(screen.getByRole('button', { name: 'Check Razorpay references' }));
  expect(await screen.findByText('No provider references checked.')).toBeVisible();
  expect(screen.queryByText('Failed payment attempts')).not.toBeInTheDocument();
  API.get.mockRejectedValueOnce(new Error('Provider unavailable'));
  fireEvent.click(screen.getByRole('button', { name: 'Check Razorpay references' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Payment diagnostic unavailable');
  expect(screen.queryByText('No provider references checked.')).not.toBeInTheDocument();
  expect(API.post).not.toHaveBeenCalled();
});
