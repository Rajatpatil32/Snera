import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useCollections } from '../components/ApprovedCatalogue';
import HomePage from './HomePage';
import ShopPage from './ShopPage';
import CollectionDetailPage from './Collectiondetailpage';
import ProductDetailPage from './ProductDetailPage';
import API from '../utils/api';

const mockDispatch = jest.fn();
jest.mock('../utils/api', () => ({
  __esModule: true, default: { get: jest.fn() }, getImageUrl: value => value, fmt: n => String(n),
}));
jest.mock('../context/CartContext', () => ({
  SaleBanner: () => null,
  UnitOffer: () => null,
  useCart: () => ({ count: 0, dispatch: mockDispatch, toast: () => {} }),
}));
jest.mock('../hooks/useReveal', () => ({ useReveal: () => {} }));
jest.mock('../components/SEOHead', () => () => null);
jest.mock('../components/SneraLoader', () => () => null);

const future = { v7_startTransition: true, v7_relativeSplatPath: true };
const collection = { name: 'Cases', slug: 'cases' };
const product = { _id: '1', name: 'Phone cover', slug: 'cover', price: 300, images: ['/case.webp'], category: 'Cases' };

function pending() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function List() {
  const rows = useCollections();
  return <span>{rows[0]?.name}</span>;
}

test('shares pending collection requests until the last subscriber leaves', async () => {
  API.get.mockReturnValue(new Promise(() => {}));
  const tree = n => <React.StrictMode>{Array.from({ length: n }, (_, i) => <List key={i}/>)}</React.StrictMode>;
  const ui = render(tree(3));
  expect(API.get).toHaveBeenCalledTimes(1);
  const { signal } = API.get.mock.calls[0][1];
  ui.rerender(tree(1));
  await act(async () => {});
  expect(signal.aborted).toBe(false);
  ui.unmount();
  await act(async () => {});
  expect(signal.aborted).toBe(true);
});

test('landing page requests four public resources, displays curated images and tolerates a failed row', async () => {
  const trending = pending();
  API.get.mockImplementation((url, { params }) => {
    if (url === '/collections') return Promise.resolve({ data: { collections: [collection] } });
    if (url === '/homepage') return Promise.resolve({ data: {
      shelves: [{ c: collection, products: [{ ...product, homepageImage: '/pick.webp' }] }],
    } });
    if (params.featured) return trending.promise;
    return Promise.resolve({ data: { products: [product] } });
  });
  render(<MemoryRouter future={future}><Navbar/><HomePage/><Footer/></MemoryRouter>);
  expect(await screen.findByText('New Arrivals')).toBeInTheDocument();
  expect(screen.getAllByAltText('Phone cover')[0]).toHaveAttribute('src', '/pick.webp');
  expect(screen.getAllByRole('link', { name: 'Cases' })).toHaveLength(3);
  expect(API.get.mock.calls.map(([url]) => url)).toEqual(['/collections', '/homepage', '/products', '/products']);
  expect(API.get.mock.calls.slice(1).every(([, config]) => config.params.view === 'card')).toBe(true);
  await act(async () => trending.resolve(Promise.reject(new Error('offline'))));
  expect(screen.queryByText('Trending Now')).toBeNull();
  expect(screen.getByText('New Arrivals')).toBeInTheDocument();
});

test('shop reuses the loaded list, cancels stale searches and retries the requested page', async () => {
  const obsolete = pending();
  API.get.mockImplementation((url, { params }) => {
    if (url === '/collections') return Promise.resolve({ data: { collections: [collection] } });
    if (!params.category) return obsolete.promise;
    return Promise.resolve({ data: { products: [product], total: 30, pages: 2 } });
  });
  render(<MemoryRouter future={future}>
    <Navbar/><Footer/><Link to="/shop">Go shopping</Link>
    <Routes><Route path="/" element={null}/><Route path="/shop" element={<ShopPage/>}/></Routes>
  </MemoryRouter>);
  await screen.findAllByText('Cases');
  fireEvent.click(screen.getByText('Go shopping'));
  const [, previous] = API.get.mock.calls[1];
  fireEvent.click(screen.getByRole('button', { name: 'Cases' }));
  expect(previous.signal.aborted).toBe(true);
  expect(await screen.findByAltText('Phone cover')).toBeInTheDocument();
  await act(async () => obsolete.resolve({ data: { products: [] } }));
  expect(screen.getByAltText('Phone cover')).toBeInTheDocument();
  expect(API.get.mock.calls.filter(([url]) => url === '/collections')).toHaveLength(1);
  API.get.mockRejectedValueOnce(new Error('offline'));
  fireEvent.click(screen.getByText('2'));
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByAltText('Phone cover')).toBeInTheDocument();
  expect(API.get.mock.calls.at(-1)[1].params).toMatchObject({ category: 'Cases', page: 2, view: 'card' });
});

test('collection phone, colour and text filters work locally using card data', async () => {
  API.get.mockResolvedValue({ data: { ...collection, products: [
    { ...product, sizes: ['iPhone 14'], colorGroups: [{ name: 'Blue' }] },
    { ...product, _id: '2', name: 'Other', sizes: ['iPhone 14 Pro'], colorGroups: [{ name: 'Pink' }] },
  ] } });
  render(<MemoryRouter initialEntries={['/collection/cases?model=iPhone+14']} future={future}>
    <Routes><Route path="/collection/:slug" element={<CollectionDetailPage/>}/></Routes>
  </MemoryRouter>);
  expect(await screen.findByAltText('Phone cover')).toBeInTheDocument();
  expect(screen.queryByText('Other')).toBeNull();
  fireEvent.change(screen.getByLabelText(/Colour/), { target: { value: 'Pink' } });
  expect(screen.getByText('No matching products.')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Clear filters'));
  fireEvent.change(screen.getByLabelText('Search / model'), { target: { value: 'PRO' } });
  expect(screen.getByText('Other')).toBeInTheDocument();
  expect(screen.queryByAltText('Phone cover')).toBeNull();
  expect(API.get).toHaveBeenCalledTimes(1);
  expect(API.get.mock.calls[0][1].params.view).toBe('card');
});

test('product variant links reuse full details and never preselect sold-out sizes', async () => {
  API.get.mockResolvedValue({ data: { ...product, soldSizes: ['M'], sizes: ['M', 'L'], colorGroups: [
    { name: 'Blue', soldSizes: ['L'] }, { name: 'Pink', isDefault: true, soldSizes: [] },
  ] } });
  render(<MemoryRouter initialEntries={['/product/cover?colour=-1&size=M']} future={future}>
    <Link to="/product/cover?colour=0&size=M">Open blue variant</Link>
    <Routes><Route path="/product/:slug" element={<ProductDetailPage/>}/></Routes>
  </MemoryRouter>);
  fireEvent.click(await screen.findByText('Add to Cart'));
  expect(mockDispatch.mock.calls[0][0].payload).toMatchObject({ colour: { name: 'Pink' }, size: 'L' });
  fireEvent.click(screen.getByText('Open blue variant'));
  fireEvent.click(await screen.findByText('Add to Cart'));
  expect(mockDispatch.mock.calls[2][0].payload).toMatchObject({ colour: { name: 'Blue' }, size: 'M' });
  // The reviews panel remounts independently when the selected variant changes.
  expect(API.get.mock.calls.map(([url]) => url).filter(url => url.startsWith('/products/'))).toEqual([
    '/products/cover?related=false', '/products/cover/related',
  ]);
});
