import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import AdminLayout from './AdminLayout';
import AdminLoginPage from './AdminLoginPage';
import API, { ADMIN_TOKEN_KEY } from '../../utils/api';

jest.mock('../../utils/api', () => ({
  __esModule: true,
  ADMIN_TOKEN_KEY: 'snera_admin_token',
  default: {
    get: jest.fn(), post: jest.fn(),
    interceptors: { response: { use: jest.fn(), eject: jest.fn() } },
  },
}));

function Page() {
  const { pathname, search, hash } = useLocation();
  return <div>{pathname + search + hash}</div>;
}

function visit(entry = '/admin/dashboard') {
  render(
    <MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />}/>
        <Route path="/admin" element={<AdminLayout />}>
          <Route path="*" element={<Page />}/>
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

function enterCredentials() {
  fireEvent.change(screen.getByLabelText('Admin ID'), { target: { value: '  team  ' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: ' test ' } });
  return screen.getByRole('button', { name: 'Sign In' });
}

beforeEach(() => {
  localStorage.clear();
  jest.resetAllMocks();
  API.get.mockResolvedValue({ data: { valid: true } });
  API.post.mockResolvedValue({ data: { token: 'session' } });
});

test('login keeps the requested order, trims only the ID and blocks duplicate submissions', async () => {
  let complete;
  API.post.mockReturnValue(new Promise(resolve => { complete = resolve; }));
  const path = '/admin/orders/123?source=queue#items';
  visit(path);
  await screen.findByLabelText('Admin ID');
  const submit = enterCredentials();
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  fireEvent.click(submit);
  fireEvent.submit(submit.form);
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(submit).toBeDisabled();
  expect(API.post).toHaveBeenCalledTimes(1);
  expect(API.post).toHaveBeenCalledWith('/auth/login', { adminId: 'team', password: ' test ' }, expect.anything());
  await act(async () => complete({ data: { token: 'session' } }));
  expect(await screen.findByText(path)).toBeInTheDocument();
  expect(localStorage.getItem(ADMIN_TOKEN_KEY)).toBe('session');
});

test.each(['//example.org', '/admin/../shop', '/admin/login'])('ignores an invalid login destination %s', async returnTo => {
  visit({ pathname: '/admin/login', state: { returnTo } });
  fireEvent.click(enterCredentials());
  expect(await screen.findByText('/admin/dashboard')).toBeInTheDocument();
});

test('failed login gives actionable feedback and permits another attempt', async () => {
  API.post.mockRejectedValueOnce({ response: { status: 401 } });
  visit('/admin/login');
  const submit = enterCredentials();
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('Check your admin ID and password');
  expect(localStorage.getItem(ADMIN_TOKEN_KEY)).toBeNull();
  fireEvent.click(submit);
  expect(await screen.findByText('/admin/dashboard')).toBeInTheDocument();
});

test('a temporary failure can be retried, navigation reuses verification and logout clears the session', async () => {
  localStorage.setItem(ADMIN_TOKEN_KEY, 'session');
  API.get.mockRejectedValueOnce({ response: { status: 503 } });
  visit();
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(localStorage.getItem(ADMIN_TOKEN_KEY)).toBe('session');
  const menu = await screen.findByRole('button', { name: 'Menu' });
  fireEvent.click(menu);
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(menu, { key: 'Escape' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(menu).toHaveFocus();
  fireEvent.click(menu);
  fireEvent.click(within(screen.getByRole('navigation')).getByText('Orders'));
  expect(await screen.findByText('/admin/orders')).toBeInTheDocument();
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(API.get.mock.calls.filter(([path]) => path === '/auth/verify')).toHaveLength(2);
  fireEvent.click(menu);
  fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
  expect(await screen.findByLabelText('Admin ID')).toBeInTheDocument();
  expect(screen.queryByText(/session expired/i)).toBeNull();
  expect(localStorage.getItem(ADMIN_TOKEN_KEY)).toBeNull();
});

test.each([401, 403])('a rejected verification (HTTP %s) clears the expired session', async status => {
  localStorage.setItem(ADMIN_TOKEN_KEY, 'session');
  API.get.mockRejectedValueOnce({ response: { status } });
  visit();
  expect(await screen.findByText(/session expired/i)).toBeInTheDocument();
  expect(localStorage.getItem(ADMIN_TOKEN_KEY)).toBeNull();
});

test('only a 401 for the active session redirects, not a mailbox permission error or stale request', async () => {
  localStorage.setItem(ADMIN_TOKEN_KEY, 'session');
  visit('/admin/mail');
  await screen.findByText('/admin/mail');
  const reject = API.interceptors.response.use.mock.calls[0][1];
  const fail = (status, token) => act(async () => {
    const error = { response: { status }, config: { headers: { Authorization: 'Bearer ' + token } } };
    await expect(reject(error)).rejects.toBe(error);
  });
  await fail(403, 'session');
  await fail(401, 'previous');
  expect(screen.getByText('/admin/mail')).toBeInTheDocument();
  await fail(401, 'session');
  expect(await screen.findByText(/session expired/i)).toBeInTheDocument();
  expect(localStorage.getItem(ADMIN_TOKEN_KEY)).toBeNull();
  expect(API.interceptors.response.eject).toHaveBeenCalled();
});

test('another tab signing out removes the current view', async () => {
  localStorage.setItem(ADMIN_TOKEN_KEY, 'session');
  visit();
  await screen.findByText('/admin/dashboard');
  localStorage.clear();
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: ADMIN_TOKEN_KEY })));
  expect(await screen.findByLabelText('Admin ID')).toBeInTheDocument();
  expect(screen.queryByText('/admin/dashboard')).toBeNull();
});
