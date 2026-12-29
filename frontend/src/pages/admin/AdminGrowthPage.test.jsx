import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import API from '../../utils/api';
import AdminGrowthPage from './AdminGrowthPage';

jest.mock('../../utils/api', () => ({
  __esModule: true, default: { get: jest.fn(), post: jest.fn() },
}));

const time = '2025-08-10T20:00:00Z';
const task = {
  kind: 'social', mode: 'instagram', _id: 't1', status: 'pending', agent: 'content', title: 'Desk accessories',
  priority: 4, reason: 'AI draft.', scheduledFor: time, updatedAt: time, target: 'id-12',
  payload: { imageUrl: 'https://cdn.snera.in/images/test.webp', caption: 'For your desk', script: 'Showcase the design.' },
};
const metrics = {
  paidOrders: 3, payingCustomers: 2, revenuePaise: 39950, repeatCustomers: 1, unverifiedOrders: 2,
  visitors: null, cacPaise: null, conversionRate: null, channels: [], products: [],
};
const report = { generatedAt: time, strategy: 'Test the checkout flow', lifetime: metrics, week: metrics,
  month: { ...metrics, paidOrders: 2, conversionRate: 6.25 },
  ai: 'off', agents: [{ id: 'content', name: 'Content', summary: 'Post planned.' }] };
const data = {
  enabled: true, canApprove: true, canRun: true, report, tasks: [task], readiness: { instagram: true, reconciliation: true },
};

const growthRequest = jest.fn();
function visit(options = {}, tagLoads) {
  growthRequest.mockResolvedValue({ data: { ...data, ...options } });
  API.get.mockImplementation((url, config) => {
    if (url === '/admin/store-traffic') return Promise.resolve({data: {enabled:true, store:[], stl:[], tagLoads}});
    if (url === '/admin/growth') return growthRequest(config);
    throw Error('Unexpected report URL ' + url);
  });
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminGrowthPage/></MemoryRouter>);
}
const click = name => fireEvent.click(screen.getByRole('button', { name }));
async function open() {
  fireEvent.click(await screen.findByRole('button', { name: 'Calendar' }));
  click('Open Desk accessories');
  return screen.getByRole('dialog');
}

beforeEach(() => {
  API.get.mockReset();
  growthRequest.mockReset();
  API.post.mockReset().mockResolvedValue({ data: {} });
});

test('verified sales stay separate from customer counts and missing metrics', async () => {
  visit();
  const goal = await screen.findByRole('region', { name: 'First 50 paid orders' });
  expect(within(goal).getByRole('progressbar')).toHaveAttribute('value', '3');
  expect(within(goal).getByText('Paying customers').nextSibling).toHaveTextContent('2');
  expect(within(goal).getByText('₹399.50')).toBeVisible();
  expect(screen.getByText('Acquisition cost').nextSibling).toHaveTextContent('—');
  expect(screen.getByText('Paid conversion').nextSibling).toHaveTextContent('—');
  click('Last 30 days');
  expect(screen.getByText('Paid conversion').nextSibling).toHaveTextContent('6.25%');
  expect(within(goal).getByRole('progressbar')).toHaveAttribute('value', '3');
  expect(API.post).not.toHaveBeenCalled();
});

test('calendar shows exact proposed account, photo, caption and timing before a versioned approval', async () => {
  visit();
  const dialog = within(await open());
  expect(dialog.getByText(/11 Aug 2025/)).toBeVisible();
  expect(dialog.getByText(/id-12/)).toBeVisible();
  expect(dialog.getByText(task.payload.caption)).toBeVisible();
  expect(dialog.getByRole('img')).toHaveAttribute('src', task.payload.imageUrl);
  const approve = dialog.getByRole('button', { name: 'Approve Instagram publishing' });
  expect(approve).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox'));
  expect(API.post).not.toHaveBeenCalled();
  fireEvent.click(approve);
  expect(await screen.findByText(/Approval recorded/)).toBeVisible();
  expect(API.post).toHaveBeenCalledTimes(1);
  expect(API.post).toHaveBeenCalledWith('/admin/growth/tasks/t1/approve', { version: time }, expect.any(Object));
});

test('no automatic publish when disabled, view-only mode hides decisions', async () => {
  visit({ readiness: {}, canApprove: false, canRun: false });
  const dialog = within(await open());
  expect(dialog.queryByRole('checkbox')).toBeNull();
  expect(dialog.queryByText('Reject')).toBeNull();
  expect(screen.queryByText('Run audit')).toBeNull();
  click('Close');
  click('Agents');
  expect(screen.getByText(/AI generation is off/)).toBeVisible();
  expect(API.post).not.toHaveBeenCalled();
});

test('an unavailable destination blocks approval and stale reviews must be reopened', async () => {
  API.post.mockRejectedValueOnce({ response: { status: 409 } });
  visit({ readiness: {} });
  const dialog = within(await open());
  expect(dialog.getByRole('button', { name: 'Approve Instagram publishing' })).toBeDisabled();
  click('Reject');
  expect(await screen.findByText(/This item changed/)).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(API.post).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(growthRequest).toHaveBeenCalledTimes(2));
  expect(API.get.mock.calls.filter(([url]) => url === '/admin/store-traffic')).toHaveLength(1);
});

test('failed setup and first audit never show invented KPI numbers', async () => {
  growthRequest.mockRejectedValueOnce({ response: { status: 503 } });
  visit({ report: null, tasks: [] });
  expect(await screen.findByRole('alert')).toHaveTextContent('Growth is unavailable');
  expect(screen.getByText('Store visits & WhatsApp clicks')).toBeVisible();
  expect(screen.queryByText(/Traffic report unavailable/)).toBeNull();
  click('Retry');
  expect(await screen.findByText('Waiting for the first report')).toBeVisible();
  expect(screen.queryByRole('progressbar')).toBeNull();
  click('Run audit');
  expect(await screen.findByText(/Audit requested/)).toBeVisible();
  expect(API.post).toHaveBeenCalledWith('/admin/growth/run', {}, expect.any(Object));
});

test('receipt proposal uses IST and integer paise and cannot approve itself', async () => {
  visit();
  fireEvent.click(await screen.findByRole('button', { name: /Review pending/ }));
  click('Add offline receipt');
  const orderId = 'abcdef0123456789abcdef01';
  for (const [field, value] of [
    [/Admin order link/, 'https://snera.in/admin/orders/' + orderId],
    [/Receipt reference/, 'example-11'], [/Received amount/, '450.50'], [/Payment time/, '2025-07-21T02:30'],
  ]) fireEvent.change(screen.getByLabelText(field), { target: { value } });
  click('Submit for review');
  expect(await screen.findByText(/Receipt submitted/)).toBeVisible();
  expect(API.post).toHaveBeenCalledTimes(1);
  expect(API.post).toHaveBeenCalledWith('/admin/growth/receipts', {
    orderId, amountPaise: 45050, reference: 'example-11', paidAt: '2025-07-20T21:00:00.000Z',
  }, expect.any(Object));
});

test('source panels show dates and exact observations, refusing non-web links', async () => {
  visit({ report: { ...report, sources: {
    gsc: { status: 'ok', rows: [{ query: 'custom case', ctr: .021, page: 'https://snera.in/product/case' }] },
    competitors: { status: 'partial', rows: [{ url: 'file:///demo', price: 900, currency: 'INR', observedAt: time }] },
  } } });
  fireEvent.click(await screen.findByText('Search & market'));
  expect(screen.getByText('2.1%')).toBeVisible();
  expect(screen.getByText('INR 900')).toBeVisible();
  expect(screen.getByText(/Some sources/)).toBeVisible();
  expect(document.querySelector('a[href^="file"]')).toBeNull();
});

test('scheduled actions can be withdrawn while still approved, without accidentally publishing', async () => {
  visit({ tasks: [{ ...task, status: 'approved', scheduledFor: '2050-02-02T12:00:00Z' }] });
  const dialog = within(await open());
  expect(dialog.getByText(/1080 × 1080/)).toBeVisible();
  fireEvent.click(dialog.getByRole('button', { name: 'Withdraw approval' }));
  expect(await screen.findByText('Task rejected.')).toBeVisible();
  expect(API.post).toHaveBeenCalledWith('/admin/growth/tasks/t1/reject', { version: time }, expect.any(Object));
});

test('manual completion records the confirmed action separately from its approval', async () => {
  visit({ tasks: [{ ...task, mode: 'manual', status: 'approved', outcome: null }] });
  const dialog = within(await open());
  const complete = dialog.getByRole('button', { name: 'Mark complete' });
  expect(complete).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox'));
  fireEvent.click(complete);
  expect(await screen.findByText('Completion recorded.')).toBeVisible();
  expect(API.post).toHaveBeenCalledWith('/admin/growth/tasks/t1/complete', { version: time }, expect.any(Object));
});

test('tag results distinguish missing diagnostics, absence of recorded opt-ins and recorded loads', async () => {
  visit({},[{day:'2026-12-29',loaded:12,failed:3}]);
  const d = await screen.findByText('2026-12-29');
  const row = within(d.closest('tr'));
  expect(row.getByText('12')).toBeVisible();
  expect(row.getByText('3')).toBeVisible();
  expect(screen.getByText(/Only GA4 reports can confirm/)).toBeVisible();
});
test('an empty diagnostics result does not imply Google received no data', async () => {
  visit({},[]);
  expect(await screen.findByText(/No Google tag results reported/)).toBeVisible();
});
test('an old API response shows unavailable and preserves the traffic tables', async () => {
  visit();
  expect(await screen.findByText('Google tag diagnostics unavailable.')).toBeVisible();
  expect(screen.getByText('Store including STL')).toBeVisible();
});
