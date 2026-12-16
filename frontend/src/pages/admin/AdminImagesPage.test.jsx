import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import AdminImagesPage from './AdminImagesPage';
import API from '../../utils/api';

jest.mock('../../utils/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), put: jest.fn() },
  getImageUrl: url => url,
}));

const baseUrl = 'https://cdn.snera.in/images';
const shared = baseUrl + '/front%20view.webp';
const products = [
  { _id: 'a', name: 'First', isActive: true, images: [shared] },
  { _id: 'b', name: 'Second', isActive: true, images: ['/uploads/front view.webp', baseUrl + '/back.webp'] },
  { _id: 'c', name: 'Shirt', isActive: true, images: [shared], colorGroups: [
    { name: 'Red', images: [shared] }, { name: 'Green', images: [baseUrl + '/green.webp'] },
  ] },
  { _id: 'd', name: 'Hoodie', isActive: true, designMode: true,
    designColors: [{ name: 'Blue', image: shared }], designUrl: baseUrl + '/artwork.png' },
];

function library(...names) {
  const images = names.map(filename => ({ filename }));
  API.get.mockImplementation(async url => ({ data: url === '/upload/list' ? { images, baseUrl } : { products } }));
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminImagesPage /></MemoryRouter>);
}

test('shows every owner once and removes only the chosen product’s gallery reference', async () => {
  API.put.mockResolvedValue({});
  library('front view.webp');
  expect(await screen.findByText('Assigned (1)')).toBeInTheDocument();
  expect(screen.getAllByRole('link')).toHaveLength(4);
  expect(screen.getByRole('link', { name: 'Shirt' })).toHaveAttribute('href', '/admin/products/c/edit');
  expect(screen.getByText(/Design · Blue/)).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Unassign from/ })).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Unassign from Second' }));
  expect(await screen.findByText(/Image unassigned from "Second"/)).toBeInTheDocument();
  expect(API.put).toHaveBeenCalledTimes(1);
  expect(API.put).toHaveBeenCalledWith('/products/b', { images: [baseUrl + '/back.webp'] });
});

test('variant-only images count as assigned and edits lead to the product editor', async () => {
  library('green.webp', 'artwork.png', 'unused.webp');
  fireEvent.click(await screen.findByText('Assigned (2)'));
  expect(screen.getByText(/Green/)).toBeInTheDocument();
  expect(screen.getByText(/Artwork/)).toBeInTheDocument();
  expect(screen.queryByText('Unassign')).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: /filename/ }), { target: { value: 'hoodie' } });
  expect(screen.getAllByRole('img')).toHaveLength(1);
  fireEvent.click(screen.getByAltText('artwork.png'));
  expect(screen.getAllByRole('link', { name: 'Hoodie' })).toHaveLength(2);
  fireEvent.click(screen.getByText('×'));
  fireEvent.change(screen.getByRole('textbox', { name: /filename/ }), { target: { value: '' } });
  fireEvent.click(screen.getByText('Unassigned (1)'));
  fireEvent.click(screen.getByText('Assign'));
  expect(screen.queryByRole('option', { name: 'Hoodie' })).toBeNull();
  expect(screen.queryByRole('option', { name: 'Shirt' })).toBeNull();
  expect(screen.getByRole('option', { name: 'First' })).toBeInTheDocument();
});
