import React from 'react';
import AdminCollectionsPage from './AdminCollectionsPage';
import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AdminImagesPage from './AdminImagesPage';
import AdminOrdersPage from './AdminOrdersPage';
import API from '../../utils/api';

jest.mock('../../utils/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn(), put: jest.fn() },
  getImageUrl: url => url,
  fmt: n => String(n),
}));

afterEach(() => jest.restoreAllMocks());

const baseUrl = 'https://cdn.example.org/images';
function mockImages(count) {
  const images = Array.from({ length: count }, (_, i) => ({ filename: 'photo ' + i + '.webp', size: 123 }));
  const products = [
    { name: 'Case', _id: 'a', isActive: true, images: [baseUrl + '/photo%200.webp'] },
    { name: 'Archived', _id: 'b', isActive: false, images: [] },
  ];
  API.get.mockImplementation(async path => ({ data: path === '/upload/list' ? { baseUrl, images } : { products } }));
}

test('pages the grid, searches all images and clears selections outside the current page', async () => {
  mockImages(2613);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminImagesPage /></MemoryRouter>);
  expect(await screen.findByAltText('photo 0.webp')).toHaveAttribute('src', baseUrl + '/photo%200.webp');
  expect(screen.getAllByRole('img')).toHaveLength(48);
  fireEvent.click(screen.getByText('Select page (48)'));
  expect(screen.getByText('Delete 48 selected')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Next'));
  expect(screen.getByAltText('photo 48.webp')).toBeInTheDocument();
  expect(screen.queryByText('Delete 48 selected')).toBeNull();
  const search = screen.getByPlaceholderText('Search by filename...');
  fireEvent.change(search, { target: { value: 'PHOTO 2612' } });
  expect(screen.getByAltText('photo 2612.webp')).toBeInTheDocument();
  expect(screen.getAllByRole('img')).toHaveLength(1);
  fireEvent.change(search, { target: { value: '' } });
  fireEvent.click(screen.getByText('Assigned (1)'));
  expect(screen.getByAltText('photo 0.webp')).toBeInTheDocument();
  expect(API.get).toHaveBeenCalledTimes(2);
});

test('assignment preserves other images and offers only active products', async () => {
  mockImages(2);
  API.put.mockResolvedValueOnce({});
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminImagesPage /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Assign'));
  expect(screen.queryByText('Archived')).toBeNull();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'a' } });
  fireEvent.click(screen.getByText('Confirm'));
  expect(await screen.findByText(/Image assigned/)).toBeInTheDocument();
  expect(API.put).toHaveBeenCalledWith('/products/a', { images: [
    baseUrl + '/photo%200.webp', baseUrl + '/photo%201.webp',
  ] });
});

test('bulk deletion limits concurrency, reports failures, and keeps the failed file', async () => {
  mockImages(6);
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  let running = 0;
  let peak = 0;
  API.delete.mockImplementation(async url => {
    running++;
    peak = Math.max(peak, running);
    await Promise.resolve();
    running--;
    if (url.endsWith('2.webp')) throw new Error('In use');
  });
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminImagesPage /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Select page (6)'));
  fireEvent.click(screen.getByText('Delete 6 selected'));
  expect(await screen.findByText(/Deleted 5 of 6/)).toBeInTheDocument();
  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(screen.getByAltText('photo 2.webp')).toBeInTheDocument();
  expect(peak).toBe(2);
  expect(API.delete).toHaveBeenCalledTimes(6);
});

test('image list failures show Retry instead of an empty library', async () => {
  mockImages(1);
  API.get.mockRejectedValueOnce(new Error('offline'));
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminImagesPage /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Retry'));
  expect(await screen.findByAltText('photo 0.webp')).toBeInTheDocument();
});

test('stale orders cannot replace a newer filter and pagination stays bounded', async () => {
  let resolveOld;
  const response = number => ({ data: { total: 1500, pages: 100, orders: [{ _id: number, orderNumber: number }] } });
  API.get.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValueOnce(response('current'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(response('retried'));
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }} initialEntries={["/admin/orders"]}><AdminOrdersPage /></MemoryRouter>);
  fireEvent.click(screen.getByText('pending'));
  expect(API.get.mock.calls[0][1].signal.aborted).toBe(true);
  expect(await screen.findByText('current')).toBeInTheDocument();
  await act(async () => resolveOld(response('stale')));
  expect(screen.queryByText('stale')).toBeNull();
  expect(screen.queryByText('90')).toBeNull();
  fireEvent.click(screen.getByText('100'));
  expect(API.get.mock.calls[2][1].params).toEqual({ status: 'pending', page: 100, limit: 15 });
  fireEvent.click(await screen.findByText('Retry'));
  expect(await screen.findByText('retried')).toBeInTheDocument();
});

test('toggling visibility never sends a slug or the selected products back', async () => {
  const collection = { _id: 'c', name: 'Cases', isActive: true, products: ['a', 'b'] };
  API.get.mockResolvedValueOnce({ data: { collections: [collection] } });
  API.put.mockResolvedValueOnce({ data: { collection: { isActive: false } } });
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminCollectionsPage/></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Active' }));
  expect(await screen.findByRole('button', { name: 'Inactive' })).toBeVisible();
  expect(API.put).toHaveBeenLastCalledWith('/collections/admin/c', { isActive: false });
  expect(screen.getByRole('cell', { name: '2' })).toBeVisible();
});
