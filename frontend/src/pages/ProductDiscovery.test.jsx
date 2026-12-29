import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import API from '../utils/api';
import ProductDetailPage from './ProductDetailPage';

const mockDispatch = jest.fn();
jest.mock('../utils/api', () => ({
  __esModule: true, default: { get: jest.fn() }, getImageUrl: value => value, fmt: n => '₹' + n,
}));
jest.mock('../context/CartContext', () => ({
  UnitOffer: () => null,
  useCart: () => ({ dispatch: mockDispatch, toast: () => {} }),
}));

const product = {
  _id: '1', name: 'Indigo tee', slug: 'indigo', price: 499, category: 'T-Shirts',
  sizes: ['M', 'XL'], sizePricing: [{ size: 'XL', extraPrice: 100 }],
  colorGroups: [
    { name: 'Blue', images: ['blue.webp'], soldSizes: ['XL'] },
    { name: 'White', images: ['white.webp'], isDefault: true },
  ],
  seoMeta: {
    title: 'Indigo tee in India | SNERA', description: 'Cotton tee.', h1: 'Indigo tee',
    indexable: true, inStock: true, canonical: 'https://snera.in/product/indigo',
    longDescription: 'Soft cotton. ━━━━━━ Ribbed neck.',
    facts: [{ label: 'Fabric', value: 'Cotton' }],
    images: [{ url: 'blue.webp', alt: 'Indigo tee in blue' }],
    breadcrumbs: [{ name: 'Home', url: '/' }, { name: 'T-Shirts', url: '/collection/tees' },
      { name: 'Indigo tee', url: '/product/indigo' }],
    faq: [{ q: 'How should I wash it?', a: 'Cold wash.' }],
    jsonLd: { product: { '@context': 'https://schema.org', '@type': 'ProductGroup', name: 'Indigo tee' } },
  },
  relatedProducts: [{ slug: 'sunset', name: 'Sunset tee', price: 399, images: ['sunset.webp'] }],
};

function display(query, overrides = {}) {
  API.get.mockImplementation(url => Promise.resolve({data:
    url.endsWith('?related=false') ? { ...product, ...overrides } :
    url.endsWith('/related') ? {relatedProducts: overrides.relatedProducts || product.relatedProducts} : []}));
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/product/indigo' + query]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes><Route path="/product/:slug" element={<ProductDetailPage/>}/><Route path="/checkout" element={<h1>Review your order</h1>}/></Routes>
      </MemoryRouter>
    </HelmetProvider>
  );
}

test('a deep-linked sold-out offer keeps its price and image until another variant is chosen', async () => {
  display('?colour=0&size=XL');
  const add = await screen.findByRole('button', { name: 'Add to Cart' });
  expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', product.seoMeta.canonical);
  expect(document.querySelector('meta[property="product:price:amount"]')).toHaveAttribute('content','599');
  expect(document.querySelector('meta[property="product:availability"]')).toHaveAttribute('content','out of stock');
  expect(add).toBeDisabled();
  expect(screen.getByText('XL is out of stock')).toBeInTheDocument();
  expect(screen.getByText('₹599')).toBeInTheDocument();
  expect(screen.getByAltText('Indigo tee in blue')).toHaveAttribute('src', 'blue.webp');
  fireEvent.click(add);
  expect(mockDispatch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'White' }));
  expect(document.querySelector('meta[property="product:availability"]')).toHaveAttribute('content','in stock');
  expect(add).toBeEnabled();
  fireEvent.click(add);
  expect(mockDispatch.mock.calls[0][0].payload).toMatchObject({ size: 'XL', colour: { name: 'White' }, price: 599 });
  expect(API.get.mock.calls.filter(([url]) => url.endsWith('?related=false'))).toHaveLength(1);
});

test('the canonical page shows a purchasable variant when the default colour is sold out', async () => {
  display('', { colorGroups: [product.colorGroups[0], { ...product.colorGroups[1], soldSizes: ['M', 'XL'] }] });
  const add = await screen.findByRole('button', { name: 'Add to Cart' });
  expect(add).toBeEnabled();
  fireEvent.click(add);
  expect(mockDispatch.mock.calls[0][0].payload).toMatchObject({ size: 'M', colour: { name: 'Blue' }, price: 499 });
});

test('product facts, FAQs and relevant links remain visible after client rendering', async () => {
  display('?colour=0&size=M');
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Indigo tee');
  expect(screen.getByRole('link', { name: 'T-Shirts' })).toHaveAttribute('href', '/collection/tees');
  expect(screen.getByRole('link', { name: /Sunset tee/i })).toHaveAttribute('href', '/product/sunset');
  expect(screen.getByText('₹399')).toBeInTheDocument();
  expect(screen.getByText('Soft cotton.')).toBeVisible();
  expect(screen.getByText('Ribbed neck.')).toBeVisible();
  expect(screen.getByText('Cotton')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Refund policy' })).toHaveAttribute('href', '/refund-policy');
  expect(screen.getByText('Cold wash.')).toBeInTheDocument();
  fireEvent.click(screen.getByText('How should I wash it?'));
  expect(screen.getByText('Cold wash.')).toBeVisible();
  await waitFor(() => expect(document.head.querySelector('link[rel="canonical"]'))
    .toHaveAttribute('href', product.seoMeta.canonical));
  const schemas = Array.from(document.head.querySelectorAll('script[type="application/ld+json"]'),
    element => JSON.parse(element.textContent));
  expect(schemas.filter(schema => ['Product', 'ProductGroup'].includes(schema['@type'])))
    .toEqual([product.seoMeta.jsonLd.product]);
  expect(API.get.mock.calls.filter(([url]) => url.endsWith('?related=false'))).toHaveLength(1);
});

test('a single-colour phone case uses the decoded model link and handles a long option list', async () => {
  const sizes = Array.from({ length: 20 }, (_, i) => 'Model ' + i);
  display('?size=Model%2018', {
    category: 'Phone Cases & Accessories', sizes, colorGroups: [], soldSizes: ['Model 18'],
    seoMeta: undefined, relatedProducts: [],
  });
  const picker = await screen.findByRole('combobox', { name: 'Choose option' });
  expect(picker).toHaveValue('Model 18');
  const add = screen.getByRole('button', { name: 'Add to Cart' });
  expect(add).toBeDisabled();
  expect(screen.queryByText('Size guide')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'More from SNERA' })).toBeNull();
  fireEvent.change(picker, { target: { value: 'Model 12' } });
  fireEvent.click(add);
  expect(mockDispatch.mock.calls[0][0].payload.size).toBe('Model 12');
});

test('the invitation product opens the interactive catalogue and links to canonical public guides', async () => {
  display('', { slug: 'personalized-video-invitation', productType: 'digital-invitation', seoMeta: undefined });
  const action = await screen.findByRole('link', { name: 'Choose a design and preview free' });
  expect(action.getAttribute('href')).toBe('/invitations/invitation-templates.html');
  expect(screen.getByRole('link', { name: 'Invitation messages' }).getAttribute('href'))
    .toBe('/invitations/whatsapp-invitation-message.html');
  expect(screen.getByRole('link', { name: /Explore the online invitation/ }).getAttribute('href'))
    .toBe('/invitations/index.html');
});

test('search does not switch the option until chosen and checkout carries the exact price and quantity', async () => {
  const sizes = Array.from({length:15}, (_,i)=>'Model ' + i);
  sizes.push('Pro Max / Blue & Gold');
  display('?size=Model%202', {sizes, colorGroups:[], soldSizes:['Model 14'],
    sizePricing:[{size:sizes[15],extraPrice:80}]});
  const select = await screen.findByRole('combobox');
  fireEvent.click(screen.getByText('Search 16 options'));
  const input = screen.getByRole('searchbox', {name:/Find a model/});
  fireEvent.change(input,{target:{value:'model 14'}});
  expect(screen.getByRole('button',{name:/Model 14/})).toBeDisabled();
  fireEvent.change(input,{target:{value:'blue promax'}});
  expect(select).toHaveValue('Model 2');
  fireEvent.click(screen.getByRole('button',{name:/Pro Max/}));
  expect(select).toHaveValue(sizes[15]);
  fireEvent.click(screen.getByLabelText('Increase quantity'));
  fireEvent.click(screen.getByRole('button',{name:'Add & check out'}));
  expect(screen.getByText('Review your order')).toBeInTheDocument();
  expect(mockDispatch.mock.calls.map(([a])=>a.type)).toEqual(['ADD','CLOSE']);
  expect(mockDispatch.mock.calls[0][0].payload).toMatchObject({size:sizes[15],price:579,qty:2});
});

test('share the chosen colour and size only, including when the clipboard is blocked', async () => {
  display('?colour=0&size=XL&utm_source=private#secret');
  const copy = await screen.findByRole('button',{name:'Copy link to this option'});
  expect(screen.queryByText('Add & check out')).toBeNull();
  fireEvent.click(copy);
  expect(await screen.findByLabelText('Select and copy this link')).toHaveValue('https://snera.in/product/indigo?colour=0&size=XL');
  fireEvent.click(screen.getByRole('button',{name:'White'}));
  expect(screen.queryByLabelText('Select and copy this link')).toBeNull();
  const link = screen.getByRole('link',{name:/Ask about this product on WhatsApp/});
  expect(new URL(link.href).searchParams.get('text')).toContain('https://snera.in/product/indigo?colour=1&size=XL');
});
