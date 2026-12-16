import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminSeoPage from './AdminSeoPage';
import API from '../../utils/api';

jest.mock('../../utils/api', () => ({ __esModule: true, default: { get: jest.fn() } }));

const rows = [
  { name: 'Ocean', slug: 'blue-wave', title: 'Water prints', description: 'Blue case', image: null },
  { name: 'River', slug: 'green-wave', title: 'WATER   PRINTS', description: 'A river' },
  { name: 'Valley', slug: 'valley', title: 'The valley', description: ' A river ', type: 'collection' },
  { name: 'Unfinished', slug: 'draft', title: '', description: '' },
  { name: 'Blank', slug: 'blank', title: '  ', description: ' ' },
].map((row, index) => ({ type: 'product', image: '/photo.jpg', score: 80, issues: [], id: index + 1, ...row }));

function renderAudit() {
  API.get.mockResolvedValue({ data: { rows, total: rows.length, complete: 0, average: 80, excluded: 0 } });
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminSeoPage/></MemoryRouter>);
}

test('matching pages stay together when searching by one product slug', async () => {
  renderAudit();
  fireEvent.click(await screen.findByRole('button', { name: 'Duplicate titles (2)' }));
  fireEvent.change(screen.getByLabelText('Search audit'), { target: { value: 'green-wave' } });
  expect(screen.getByRole('heading', { name: /Shared title .*Water prints/ })).toBeTruthy();
  expect(screen.getByText('/product/blue-wave')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Edit Ocean' }).getAttribute('href')).toBe('/admin/products/1/edit');
  expect(screen.getByRole('link', { name: 'Preview River' }).getAttribute('href')).toBe('/product/green-wave');
  expect(screen.queryByText('Valley')).toBeNull();
  expect(API.get).toHaveBeenCalledWith('/seo/health');
});

test('matches descriptions, excludes blank fields and filters missing photos', async () => {
  renderAudit();
  fireEvent.click(await screen.findByRole('button', { name: 'Duplicate descriptions (2)' }));
  expect(screen.getByRole('link', { name: 'Preview Valley' }).getAttribute('href')).toBe('/collection/valley');
  expect(screen.getByRole('link', { name: 'Edit Valley' }).getAttribute('href')).toBe('/admin/collections/3/edit');
  expect(screen.getByText('River')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Page type'), { target: { value: 'product' } });
  expect(screen.getByText('No matching items.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Missing photos (1)' }));
  expect(screen.getByText('Ocean')).toBeTruthy();
  expect(screen.queryByText('River')).toBeNull();
});
