import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import HomePage from './HomePage';
import ShopPage from './ShopPage';
import CollectionDetailPage from './Collectiondetailpage';
import ProductDetailPage from './ProductDetailPage';
import API from '../utils/api';
import designs from '../data/weddingSites.json';

jest.mock('../context/CartContext', () => ({ SaleBanner: () => null, useCart: () => ({saleActive:false,items:[]}) }));
jest.mock('../utils/api', () => ({
  __esModule: true, default: { get: jest.fn() }, getImageUrl: src => src, fmt: String,
}));
jest.mock('../utils/growth', () => ({ useGrowthExposure: () => {} }));
jest.mock('../hooks/useReveal', () => ({ useReveal: () => {} }));

const video = { slug:'personalized-video-invitation', name:'Video invitation', price:100 };
const collection = { slug:'digital-video-invitations', name:'Digital Video Invitations', products:[video] };

function visit(path) {
  API.get.mockImplementation(async url => {
    if (url === '/homepage') return {data:{shelves:[{c:collection, products:[video]}]}};
    if (url === '/collections') return {data:{collections:[collection]}};
    if (url === '/collections/slug/' + collection.slug) return {data:collection};
    if (url === '/products/' + video.slug + '?related=false') return {data:video};
    return {data:{products:[], total:0, pages:1}};
  });
  render(<HelmetProvider>
    <MemoryRouter initialEntries={[path]} future={{v7_startTransition:true, v7_relativeSplatPath:true}}>
      <Routes>
        <Route path="/" element={<HomePage/>}/>
        <Route path="/shop" element={<ShopPage/>}/>
        <Route path="/product/:slug" element={<ProductDetailPage/>}/>
        <Route path="/collection/:slug" element={<CollectionDetailPage/>}/>
      </Routes>
    </MemoryRouter>
  </HelmetProvider>);
}

function checkLinks(scope) {
  const links = within(scope).getAllByRole('link').map(a => a.getAttribute('href'));
  expect(links).toEqual(expect.arrayContaining([
    '/invitations/weddings.html', '/invitations/wedding-invitations.html', '/wedding-invitation-message',
    '/invitations/index.html', '/invitations/birthday-invitations.html',
    '/invitations/invitation-templates.html', '/invitations/whatsapp-invitation-message.html',
  ]));
}

test('home keeps the catalogue, studio and five designs alongside the two wedding formats', async () => {
  visit('/');
  expect(await screen.findByRole('link', {name:'Preview free · Video invitation'})).toBeInTheDocument();
  const feature = screen.getByRole('region', {name:'SNERA Invitations'});
  checkLinks(feature);
  expect(within(feature).getByRole('link', {name:/all occasions/i})).toHaveAttribute('href','/invitations/index.html');
  const choices = within(feature).getByRole('navigation', {name:'Wedding website templates'});
  expect(within(choices).getAllByRole('link').map(a => a.getAttribute('href')))
    .toEqual(designs.map(d => '/wedding-websites/' + d.slug));
});

test.each(['/shop', '/shop?q=Wedding+Website', '/shop?q=लग्न', '/shop?category=Digital+Video+Invitations'])(
  'shop offers invitation tools even with no matches at %s', async path => {
    visit(path);
    if (path.includes('Wedding') || path.includes('लग्न')) {
      await screen.findByText('Explore the digital options above.');
    } else {
      await screen.findByText('No products match your filters.');
    }
    if (path.includes('लग्न')) {
      expect(screen.getByRole('region', {name:'Video designs'})).toBeInTheDocument();
      expect(screen.getByRole('link',{name:/Open the full template library/})).toHaveAttribute('href','/invitations/invitation-templates.html');
    } else {
      checkLinks(screen.getByRole('navigation', {name:'Wedding invitations'}));
    }
  });

test.each(['/shop?q=phone', '/shop?page=2', '/shop?gender=Women'])(
  'unrelated filters and later pages stay focused at %s', async path => {
    visit(path);
    await screen.findByText(/No products match|no longer available/);
    expect(screen.queryByRole('navigation', {name:'Wedding invitations'})).toBeNull();
  });

test.each(['/collection/' + collection.slug, '/product/' + video.slug])(
  'digital pages retain the video templates and offer websites and a message maker at %s', async path => {
    visit(path);
    await screen.findByRole('link', {name:/video templates|choose a design and preview free/i});
    checkLinks(document.body);
    const ideas = screen.getByRole('navigation', {name:'More invitation ideas'});
    const slugs = ['save-the-date','engagement-invitations','haldi-mehndi-invitations',
      'baby-shower-invitations','create-announcement','create-chhathi','create-naming','create-dhund',
      'wedding-invitation-wording','birthday-invitation-wording','hindi-invitation-maker'];
    expect(within(ideas).getAllByRole('link').map(a => a.getAttribute('href')))
      .toEqual(slugs.map(slug => '/invitations/' + slug + '.html'));
  });
