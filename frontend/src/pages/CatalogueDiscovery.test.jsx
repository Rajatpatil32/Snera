import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { matchInvitation } from '../components/InvitationFeature';
import ShopPage from './ShopPage';
import HomePage from './HomePage';
import CollectionDetailPage from './Collectiondetailpage';
import { ShopByInterest } from '../components/ApprovedCatalogue';
import { CartProvider } from '../context/CartContext';
import API from '../utils/api';

jest.mock('../utils/api', () => ({
  __esModule: true, default: { get: jest.fn() }, getImageUrl: value => value, fmt: n => String(n),
}));
jest.mock('../hooks/useReveal', () => ({ useReveal: () => {} }));

// Invitation previews read two public resources independently of the store API.
const previousFetch = global.fetch;
beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false });
});
afterEach(() => { global.fetch = previousFetch; });

const products = Array.from({ length: 25 }, (_, i) => ({
  _id: String(i), slug: `case-${i}`, name: `Case ${i}`, price: 200 + i, images: ['/case.webp'],
}));
const collection = {
  name: 'Cases', slug: 'cases', products,
  seoMeta: {
    indexable: true, canonical: 'https://snera.in/collection/cases',
    jsonLd: { collection: { '@context': 'https://schema.org', '@type': 'CollectionPage' } },
  },
};

function LocationProbe() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="location">{useNavigationType()} {pathname}{search}{hash}</output>;
}

function browse(path) {
  return render(<HelmetProvider>
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <LocationProbe/>
      <Routes>
        <Route path="/" element={<CartProvider><HomePage/></CartProvider>}/>
        <Route path="/shop" element={<ShopPage/>}/>
        <Route path="/collection/:slug" element={<CollectionDetailPage/>}/>
      </Routes>
    </MemoryRouter>
  </HelmetProvider>);
}

const canonical = () => document.head.querySelector('link[rel="canonical"]')?.href;

test('temporary collection failures and missing thumbnails retry once and stop', async () => {
  API.get.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValue({ data: collection });
  browse('/collection/cases');
  const photo = await screen.findByAltText('Case 0', {}, { timeout: 3200 });
  expect(API.get).toHaveBeenCalledTimes(2);
  fireEvent.error(photo);
  expect(screen.getByText('Loading image…')).toBeInTheDocument();
  const next = await screen.findByAltText('Case 0', {}, { timeout: 3200 });
  expect(next).toHaveAttribute('src', '/case.webp');
  fireEvent.error(next);
  expect(screen.getByText('Image unavailable')).toBeInTheDocument();
  expect(screen.queryByText('Loading image…')).toBeNull();
}, 9000);

test.each([404, 429, 503])('respects permanent errors and server retry instructions for %s', async status => {
  API.get.mockRejectedValue({ response: { status, headers: status === 503 ? { 'retry-after': '120' } : {} } });
  browse('/collection/cases');
  expect(await screen.findByText(status === 404 ? /Collection not found/ : /Collection temporarily unavailable/)).toBeInTheDocument();
  expect(API.get).toHaveBeenCalledTimes(1);
});

test('phone product and collection links survive hydration without restoring the archived navigation', async () => {
  const phone = { name: 'Phone Cases & Accessories', slug: 'phone-cases-accessories' };
  const group = { name: 'iPhone Cases', slug: 'browse-iphone-cases' };
  const data = document.createElement('script');
  data.id = 'snera-related';
  data.type = 'application/json';
  data.textContent = JSON.stringify([
    { ...phone, related: [group.slug, '../private'] }, { ...group, related: [phone.slug] },
    { name: 'Invalid', slug: '../private' },
  ]);
  document.head.appendChild(data);
  try {
    const links = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ShopByInterest/><ShopByInterest matches={[phone.slug]}/>
    </MemoryRouter>);
    expect(screen.queryByText('Shop by interest')).toBeNull();
    expect(screen.getByText(phone.name)).toHaveAttribute('href', '/collection/' + phone.slug);
    links.unmount();
    API.get.mockImplementation(async url => ({ data: {
      ...(url.endsWith(phone.slug) ? phone : group), products, seoMeta: { guide: 'Check your model.' },
    } }));
    browse('/collection/' + phone.slug);
    expect(await screen.findByText('Check your model.')).toBeInTheDocument();
    expect(screen.queryByText('Invalid')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: group.name }));
    expect(await screen.findByRole('link', { name: phone.name })).toHaveAttribute('href', '/collection/' + phone.slug);
  } finally {
    data.remove();
  }
});

test('the invitation collection gives guidance, with filters available when needed', async () => {
  API.get.mockResolvedValue({ data: { slug: 'digital-video-invitations', name: 'Video Invitations',
    products: products.slice(0, 1), seoMeta: { guide: 'Check each venue.' } } });
  const view = browse('/collection/digital-video-invitations');
  expect(await screen.findByText('Check each venue.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Maximum price')).toBeNull();
  expect(screen.queryByLabelText('Sort products')).toBeNull();
  view.unmount();
  browse('/collection/digital-video-invitations?q=other');
  fireEvent.click(await screen.findByText('Clear filters'));
  expect(await screen.findByText('Check each venue.')).toBeInTheDocument();
});
const robots = () => document.head.querySelector('meta[name="robots"]')?.content || '';
const schema = type => Array.from(document.head.querySelectorAll('script[type="application/ld+json"]'))
  .map(element => JSON.parse(element.textContent)).find(item => item['@type'] === type);

test.each([
  ['/shop?q=%7Bsearch_term_string%7D', 'REPLACE /shop', { q: '' }, false],
  ['/shop?q=%257Bsearch_term_string%257D&gender=Women&utm_source=shop#results',
    'REPLACE /shop?gender=Women&utm_source=shop#results', { q: '', gender: 'Women' }, true],
  ['/shop?category=Cases&q={search_term_string}&q=blue', 'REPLACE /shop?category=Cases&q=blue',
    { q: 'blue', category: 'Cases' }, true],
  ['/shop?q=case+%7Bsearch_term_string%7D', 'POP /shop?q=case+%7Bsearch_term_string%7D',
    { q: 'case {search_term_string}' }, true],
])('renders the intended shop results without querying a legacy placeholder at %s', async (url, location, query, filtered) => {
  API.get.mockImplementation(async path => path === '/collections'
    ? { data: { collections: [collection] } }
    : { data: { products: products.slice(0, 1), total: 25, pages: 2 } });
  browse(url);
  await screen.findByAltText('Case 0');
  expect(screen.getByTestId('location').textContent).toEqual(location);
  const requests = API.get.mock.calls.filter(([path]) => path === '/products');
  expect(requests).toHaveLength(1);
  expect(requests[0][1].params).toMatchObject(query);
  await waitFor(() => expect(robots()).toMatch(filtered ? /^noindex/ : /^index/));
  expect(canonical()).toBe('https://snera.in/shop');
  if (!filtered) expect(screen.getByRole('link', { name: 'Page 2' })).toHaveAttribute('href', '/shop?page=2');
});

test('shop deep links open the requested page and first-page links omit the page parameter', async () => {
  API.get.mockImplementation((url, { params }) => {
    if (url === '/collections') return Promise.resolve({ data: { collections: [collection] } });
    const rows = params.page === 2 ? products.slice(24) : products.slice(0, 24);
    return Promise.resolve({ data: { products: rows, total: products.length, pages: 2 } });
  });
  browse('/shop?page=2');
  expect(await screen.findByAltText('Case 24')).toBeInTheDocument();
  expect(document.querySelectorAll('a[href="/product/case-24"]')).toHaveLength(1);
  await waitFor(() => expect(canonical()).toBe('https://snera.in/shop?page=2'));
  expect(robots()).toMatch(/^index/);
  expect(screen.queryByText('Shop by interest')).toBeNull();
  await waitFor(() => expect(schema('ItemList')?.itemListElement).toEqual([
    expect.objectContaining({ position: 25, url: 'https://snera.in/product/case-24' }),
  ]));
  const first = screen.getByRole('link', { name: 'Page 1' });
  expect(first).toHaveAttribute('href', '/shop');
  fireEvent.click(first);
  expect(await screen.findByAltText('Case 0')).toBeInTheDocument();
  await waitFor(() => expect(canonical()).toBe('https://snera.in/shop'));
  fireEvent.click(screen.getByRole('button', { name: 'Cases' }));
  expect(await screen.findByRole('link', { name: 'Browse the full Cases collection' })).toHaveAttribute('href', '/collection/cases');
  await waitFor(() => expect(robots()).toMatch(/^noindex/));
  expect(schema('ItemList')).toBeUndefined();
});

test('collection page links reach the last product and filters reset pagination without refetching', async () => {
  API.get.mockResolvedValue({ data: collection });
  browse('/collection/cases');
  const next = await screen.findByRole('link', { name: 'Next' });
  expect(next).toHaveAttribute('href', '/collection/cases?page=2');
  fireEvent.click(next);
  expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/collection/cases');
  await waitFor(() => expect(canonical()).toBe('https://snera.in/collection/cases?page=2'));
  expect(robots()).toMatch(/^index/);
  await waitFor(() => expect(schema('CollectionPage')?.mainEntity.itemListElement).toEqual([
    expect.objectContaining({ position: 25, name: 'Case 24' }),
  ]));
  fireEvent.change(screen.getByLabelText('Maximum price'), { target: { value: '500' } });
  expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/collection/cases?price=500&page=2');
  await waitFor(() => expect(robots()).toMatch(/^noindex/));
  expect(canonical()).toBe(collection.seoMeta.canonical);
  expect(schema('CollectionPage')).toBeUndefined();
  fireEvent.click(screen.getByText('Clear filters'));
  await waitFor(() => expect(robots()).toMatch(/^index/));
  expect(API.get).toHaveBeenCalledTimes(1);
});

test('embedded interests provide direct links on home and shop without duplicate or unsafe destinations', async () => {
  const script = document.createElement('script');
  script.id = 'snera-topics';
  script.type = 'application/json';
  script.textContent = JSON.stringify([
    { name: 'iPhone cases', slug: 'iphone-cases' },
    { name: 'Duplicate', slug: 'iphone-cases' },
    { name: 'BMW 3D Car Frames', slug: 'browse-bmw-car-frames' },
    { name: 'Other BMW link', slug: 'browse-bmw-car-frames' },
    { name: 'Invalid', slug: '../private' }, null, { name: ' ', slug: 'empty' },
  ]);
  document.head.appendChild(script);
  const frames = { name: '3D Car Frames', slug: '3d-car-frames' };
  API.get.mockImplementation(async url => {
    if (url === '/homepage') return { data: { shelves: [{ c: frames, products: products.slice(0, 1) }] } };
    if (url === '/collections/slug/3d-car-frames') return { data: { ...frames, products } };
    if (url === '/collections') return { data: { collections: [] } };
    return { data: { products: [], total: 0, pages: 0 } };
  });
  try {
    const store = browse('/');
    const shortcut = await screen.findByRole('navigation', { name: 'Browse frames' });
    expect(screen.getByText('Devotional frames')).toHaveAttribute('href', '/collection/3d-car-frames?section=devotional');
    expect(shortcut.querySelector('a[href*="browse-bmw"]')).toHaveAttribute('href', '/collection/browse-bmw-car-frames');
    expect(screen.getAllByText('BMW 3D Car Frames')).toHaveLength(1);
    const nav = screen.getByRole('navigation', { name: 'Shop by interest' });
    expect(nav.querySelectorAll('a')).toHaveLength(1);
    expect(screen.getByText('iPhone cases')).toHaveAttribute('href', '/collection/iphone-cases');
    fireEvent.click(screen.getByText('Shop all products'));
    expect(await screen.findByText('All products')).toBeInTheDocument();
    expect(screen.getByText('BMW 3D Car Frames')).toHaveAttribute('href', '/collection/browse-bmw-car-frames');
    expect(screen.getByText('iPhone cases')).toHaveAttribute('href', '/collection/iphone-cases');
    expect(API.get.mock.calls.map(([url]) => url)).toEqual([
      '/homepage', '/products', '/products', '/collections', '/products',
    ]);
    store.unmount();
    browse('/collection/3d-car-frames');
    const guide = await screen.findByRole('navigation', { name: 'Browse car frames' });
    expect(guide.querySelectorAll('a')).toHaveLength(1);
    expect(guide.querySelector('a')).toHaveAttribute('href', '/collection/browse-bmw-car-frames');
    fireEvent.click(screen.getByRole('link', { name: 'Next' }));
    expect(screen.getByRole('navigation', { name: 'Browse car frames' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Previous' }));
    expect(screen.getByRole('navigation', { name: 'Browse car frames' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Maximum price'), { target: { value: '500' } });
    expect(screen.getByRole('navigation', { name: 'Browse car frames' })).toBeInTheDocument();
  } finally {
    script.remove();
  }
});

test('the devotional section filters live frame products and keeps the old collection URL', async () => {
  const frames = {name:'3D Car Frames', slug:'3d-car-frames', products:[
    {...products[0],name:'Hanuman 3D Art Frame',tags:['devotional'],images:['/studio/hanuman-3d-frame-preview.webp']},
    {...products[1],name:'BMW miniature'}
  ]};
  API.get.mockResolvedValue({data:frames});
  browse('/collection/3d-car-frames?section=devotional');
  expect(await screen.findByText('Hanuman 3D Art Frame')).toBeInTheDocument();
  expect(screen.getByText('Design preview · Made to order')).toBeInTheDocument();
  expect(screen.queryByText('BMW miniature')).toBeNull();
  fireEvent.click(screen.getByText('All frames (2)'));
  expect(await screen.findByRole('heading',{level:1,name:'3D Frames'})).toBeInTheDocument();
  expect(screen.getByText('BMW miniature')).toBeInTheDocument();
});

test('frame choices survive budget, sort, empty results and navigation between models', async () => {
  const frames = {name:'3D Car Frames',slug:'3d-car-frames'};
  const bmw = {name:'BMW 3D Car Frames',slug:'browse-bmw-car-frames'};
  const suv = {name:'Fortuner 3D Car Frames',slug:'browse-fortuner-car-frames'};
  const data = document.createElement('script');
  data.id = 'snera-related';
  data.type = 'application/json';
  data.textContent = JSON.stringify([{...frames,related:[bmw.slug,suv.slug]},bmw,suv]);
  document.head.appendChild(data);
  API.get.mockImplementation(async url => ({data:{
    ...[frames,bmw,suv].find(group=>url.endsWith(group.slug)),
    products:[{...products[0], price:1999, tags:['devotional']}]
  }}));
  try {
    browse('/collection/3d-car-frames');
    fireEvent.change(await screen.findByLabelText('Maximum price'),{target:{value:'500'}});
    fireEvent.change(screen.getByLabelText('Sort products'),{target:{value:'az'}});
    expect(screen.getByText('No matching products.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Devotional frames (1)'));
    expect(screen.getByLabelText('Maximum price')).toHaveValue('500');
    fireEvent.click(screen.getByRole('link',{name:bmw.name}));
    expect(await screen.findByRole('link',{name:'All frames'})).toBeInTheDocument();
    expect(screen.getByRole('link',{name:bmw.name})).toHaveAttribute('aria-current','page');
    expect(screen.getByRole('link',{name:suv.name})).toHaveAttribute('href','/collection/'+suv.slug+'?price=500&sort=az');
    fireEvent.click(screen.getByText('Clear filters'));
    expect(screen.getByText('Case 0')).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'Devotional frames'})).toHaveAttribute('href','/collection/3d-car-frames?section=devotional');
  } finally { data.remove(); }
});

test('photo gifts keep their section after price reset and keychains overlap', async () => {
  const tags = [['photo gifts','keychains'],['photo gifts','keychains'],['photo gifts'],['keychains']];
  API.get.mockResolvedValue({data:{name:'Gifts',slug:'gifts',products:tags.map((t,i)=>({...products[i],tags:t,price:[299,399,799,599][i]}))}});
  browse('/collection/gifts?section=photo-gifts');
  expect(await screen.findByRole('heading',{name:'Personalised Photo Gifts'})).toBeInTheDocument();
  expect(screen.getByText('3 products')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Maximum price/),{target:{value:'500'}});
  expect(screen.getByText('2 products')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Clear filters'));
  expect(screen.getByText('3 products')).toBeInTheDocument();
  expect(screen.getByRole('link',{name:/Personalised Photo Gifts/})).toHaveAttribute('aria-current','page');
  fireEvent.click(screen.getByRole("link",{name:/^Keychains /}));
  expect(screen.queryByAltText('Case 2')).not.toBeInTheDocument();
  expect(screen.getByAltText('Case 0')).toBeInTheDocument();
});

test('spoken invitation searches respect language and confirmed price boundaries',()=>{
  const t={name:'Shubh Vivah',category:'Wedding',language:'Hindi',cost:49900};
  expect(matchInvitation('Where can I make a Hindi wedding invitation video under ₹500?')(t)).toBe(true);
  expect(matchInvitation('हिंदी में शादी का वीडियो निमंत्रण 500 रुपये से कम')(t)).toBe(true);
  expect(matchInvitation('shaadi under 499')(t)).toBe(false);
  expect(matchInvitation('Hindi wedding up to ₹499')(t)).toBe(true);
  expect(matchInvitation('wedding under 500')({...t,cost:null})).toBe(false);
  expect(matchInvitation('Tamil wedding')(t)).toBe(false);
});
