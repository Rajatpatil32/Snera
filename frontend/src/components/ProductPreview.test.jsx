import React, { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import API from '../utils/api';
import ProductDetailPage from '../pages/ProductDetailPage';
import { takeProductPreview, ProductPreviewProvider, ProductPreview } from './ProductPreview';

jest.mock('../utils/api', () => ({
  __esModule: true, default: { get: jest.fn() }, getImageUrl: src => src, fmt: n => '₹' + n,
}));
jest.mock('../context/CartContext', () => ({
  UnitOffer: () => null,
  useCart: () => ({ dispatch: () => {}, toast: () => {} }),
}));

const path = '/product/blue';
const canonical = 'https://snera.in' + path;
const live = {
  _id: '1', slug: 'blue', name: 'Blue T-shirt', category: 'Shirts', price: 800, sizes: ['S'],
  images: ['blue.webp'], description: 'Printed on cotton',
  seoMeta: { title: 'Blue T-shirt | SNERA', description: 'Printed on cotton', canonical, indexable: true,
    h1: 'Blue T-shirt', jsonLd: { product: { '@type': 'Product', name: 'Blue T-shirt' } } },
};
const head = selector => document.head.querySelector(selector);
function setup() {
  document.head.innerHTML = '<title data-prerender="1">Saved product</title>' +
    '<meta data-prerender="1" name="description" content="Saved description">' +
    '<meta data-prerender="1" name="robots" content="index, follow">' +
    '<link data-prerender="1" rel="canonical" href="' + canonical + '">' +
    '<script data-prerender="1" type="application/ld+json">{"@type":"Product","name":"Saved product"}</script>';
  const root = document.createElement('div');
  root.innerHTML = '<div id="seo-snapshot"><main><article><h1>Saved product</h1>' +
    '<p><strong>₹700</strong></p><img alt="Blue shirt" src="saved.webp"></article></main></div>';
  return root;
}
function show(page = <ProductDetailPage/>, query = '?size=S', root = setup()) {
  const initial = takeProductPreview(root, path);
  return render(<HelmetProvider>
    <MemoryRouter initialEntries={[path + query]} future={{v7_startTransition:false,v7_relativeSplatPath:true}}>
      <ProductPreviewProvider initial={initial}>
        <Link to="/other">Leave</Link><Link to={path}>Return</Link>
        <Routes>
          <Route path="/product/:slug" element={
            <Suspense fallback={<ProductPreview>Spinner</ProductPreview>}>{page}</Suspense>
          }/>
          <Route path="/other" element={<p>Another route</p>}/>
        </Routes>
      </ProductPreviewProvider>
    </MemoryRouter>
  </HelmetProvider>);
}
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  document.head.innerHTML = '';
  API.get.mockReset();
});

test('an unrelated canonical, blog article or empty shell cannot become the preview', () => {
  const root = setup();
  expect(takeProductPreview(root, '/blog/blue')).toBeNull();
  expect(takeProductPreview(root, '/product/red')).toBeNull();
  expect(takeProductPreview(document.createElement('div'), path)).toBeNull();
  expect(head('link[rel="canonical"]')).toHaveAttribute('data-prerender', '1');
});

test('the lazy chunk fallback retains the article and clears it on navigation, even before Helmet mounts', async () => {
  const pending = new Promise(() => {});
  function Lazy() { throw pending; }
  show(<Lazy/>);
  expect(screen.getByRole('heading', {level:1})).toHaveTextContent('Saved product');
  expect(screen.getByAltText('Blue shirt')).toHaveAttribute('src','saved.webp');
  expect(head('link[rel="canonical"]')).toHaveAttribute('href',canonical);
  fireEvent.click(screen.getByText('Leave'));
  expect(await screen.findByText('Another route')).toBeInTheDocument();
  expect(screen.queryByText('Saved product')).toBeNull();
  expect(head('link[rel="canonical"]')).toBeNull();
  expect(head('script[type="application/ld+json"]')).toBeNull();
  expect(document.title).not.toEqual('Saved product');
  fireEvent.click(screen.getByText('Return'));
  expect(await screen.findByText('Spinner')).toBeInTheDocument();
  expect(screen.queryByText('Saved product')).toBeNull();
});

test('slow and failed API retain the read-only product, then retry replaces it and reconciles head tags', async () => {
  let reject;
  API.get.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }))
    .mockResolvedValueOnce({data: live})
    .mockResolvedValue({data: { relatedProducts: [], reviews: [] }});
  show();
  expect(screen.getByText('₹700')).toBeInTheDocument();
  expect(head('link[rel="canonical"]')).toHaveAttribute('href',canonical);
  await act(async () => { reject({response:{status:503, headers:{'retry-after':'60'}}}); });
  expect(screen.getByRole('alert')).toHaveTextContent('saved preview');
  expect(screen.getByText('₹700')).toBeInTheDocument();
  expect(screen.queryByText('Add to Cart')).toBeNull();
  expect(head('meta[name="description"]')).toHaveAttribute('content','Saved description');
  fireEvent.click(screen.getByText('Try again'));
  expect(await screen.findByText('Add to Cart')).toBeEnabled();
  expect(screen.getByRole('heading',{level:1})).toHaveTextContent('Blue T-shirt');
  expect(screen.queryByText('₹700')).toBeNull();
  await waitFor(() => expect(document.title).toEqual('Blue T-shirt | SNERA'));
  expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
  expect(document.head.innerHTML).not.toMatch(/Saved (product|description)/);
});

function variantSnapshot(overrides = {}) {
  const root = setup();
  const group = {
    '@type': 'ProductGroup', '@id': canonical + '#product', name: 'Saved product',
    hasVariant: [{
      name: 'Saved product – Blue – Pro / XL', image: 'https://snera.in/studio/blue.webp',
      offers: { url: canonical + '?colour=0&size=Pro%20%2F%20XL', price: 950, priceCurrency: 'INR',
        availability: 'https://schema.org/OutOfStock', ...overrides },
    }],
  };
  head('script').textContent = JSON.stringify(group);
  return root;
}

const optionQuery = '?utm_source=example&size=Pro+%2F+XL&colour=0&price=5';
test('a linked offer gets its exact saved option, available image, price and stock, even before the page chunk loads', () => {
  function Lazy() { throw new Promise(() => {}); }
  show(<Lazy/>, optionQuery, variantSnapshot());
  expect(screen.getByText('₹950').parentElement).toHaveTextContent('Blue – Pro / XL · ₹950 · Out of stock');
  expect(screen.queryByText('₹700')).toBeNull();
  expect(screen.getByAltText('Saved product – Blue – Pro / XL')).toHaveAttribute('src','https://snera.in/studio/blue.webp');
  expect(screen.queryByText('Add to Cart')).toBeNull();
  expect(head('link[rel="canonical"]')).toHaveAttribute('href', canonical);
  fireEvent.click(screen.getByText('Return'));
  expect(screen.getByText('₹700')).toBeInTheDocument();
  expect(screen.getByAltText('Blue shirt')).toHaveAttribute('src','saved.webp');
});

test.each([
  [optionQuery + '&size=Pro+%2F+XL', {}],
  ['?colour=0&size=%3Cb%3Eforged%3C%2Fb%3E', {}],
  [optionQuery, { url:'https://snera.in/product/red?colour=0&size=Pro%20%2F%20XL' }],
  [optionQuery, { priceCurrency:'USD' }],
  [optionQuery, { price:0 }],
  [optionQuery, { availability:'https://schema.org/PreOrder' }],
])('unknown or ambiguous options keep the saved parent (%s %j)', (query, overrides) => {
  API.get.mockReturnValueOnce(new Promise(() => {}));
  show(<ProductDetailPage/>, query, variantSnapshot(overrides));
  expect(screen.getByText('₹700')).toBeInTheDocument();
  expect(screen.queryByText(/forged|₹950/)).toBeNull();
});

test.each([{code:'ERR_NETWORK'}, {response:{status:502}}, {response:{status:503}}, {response:{status:504}}])(
  'a transient read failure retries once with the exact saved offer visible (%j)', async error => {
    jest.useFakeTimers();
    API.get.mockRejectedValueOnce(error).mockResolvedValueOnce({data:live})
      .mockResolvedValue({data:{relatedProducts:[],reviews:[]}});
    show(<ProductDetailPage/>, optionQuery, variantSnapshot({availability:'https://schema.org/InStock'}));
    await act(async () => {});
    expect(screen.getByText('₹950').parentElement).toHaveTextContent('In stock');
    expect(screen.queryByText('Add to Cart')).toBeNull();
    expect(API.get).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(750); });
    expect(screen.getByText('Add to Cart')).toBeEnabled();
    expect(screen.queryByText('₹950')).toBeNull();
    expect(API.get.mock.calls.filter(([url]) => url.endsWith('?related=false'))).toHaveLength(2);
  }
);

test('repeated errors offer a manual retry and navigation cancels scheduled reads', async () => {
  jest.useFakeTimers();
  API.get.mockRejectedValue({response:{status:503}});
  show();
  await act(async () => {});
  await act(async () => { jest.advanceTimersByTime(750); });
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(API.get).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('alert')).toHaveTextContent('saved preview');
  fireEvent.click(screen.getByText('Try again'));
  await act(async () => {});
  fireEvent.click(screen.getByText('Leave'));
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(API.get).toHaveBeenCalledTimes(3);
  expect(screen.getByText('Another route')).toBeInTheDocument();
});

test.each([{response:{status:429}}, {code:'ECONNABORTED'}])('rate limits and timeouts need an explicit retry (%j)', async error => {
  API.get.mockRejectedValue(error);
  show();
  expect(await screen.findByRole('alert')).toHaveTextContent('saved preview');
  expect(API.get).toHaveBeenCalledTimes(1);
});

test.each([404,410])('confirmed HTTP %i removes the previous content and sets noindex', async status => {
  API.get.mockRejectedValueOnce({response:{status}});
  show();
  expect(await screen.findByText('Product not found')).toBeInTheDocument();
  expect(screen.queryByText('₹700')).toBeNull();
  await waitFor(() => expect(head('meta[name="robots"]')).toHaveAttribute('content','noindex, nofollow'));
  expect(head('script[type="application/ld+json"]')).toBeNull();
});

test.each(['blog','custom','collection'])('keeps matching %s content and canonical while the page loads', kind=>{
  const root=setup();
  const route='/'+kind+'/blue';
  document.head.querySelector('link[rel=canonical]').href='https://snera.in'+route;
  const initial=takeProductPreview(root,route);
  expect(initial.kind).toBe(kind);
  expect(initial.article.querySelector('h1')).toBeTruthy();
  expect(document.head.querySelector('link[rel=canonical]').getAttribute('data-rh')).toBe('true');
});
