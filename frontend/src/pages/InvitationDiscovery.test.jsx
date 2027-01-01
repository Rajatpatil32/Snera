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

const video = { slug:'personalized-video-invitation', name:'Video invitation', price:100,
  seoMeta:{ studioAnswers:[{q:'Can I preview without signing in?',a:'Yes. Sign in to save your design.'}] } };
const collection = { slug:'digital-video-invitations', name:'Digital Video Invitations', products:[video],
  seoMeta:{ studioAnswers:[{q:'हिंदी में नाम कैसे लिखूँ?',a:'हिंदी चुनें।',lang:'hi',path:'/invitations/create-hindi-royal.html',label:'शुभ विवाह'}] } };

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
    if (path.startsWith('/collection/')) {
      const example = screen.getByRole('link',{name:'शुभ विवाह'});
      expect(example).toHaveAttribute('href','/invitations/create-hindi-royal.html');
      expect(example.closest('section')).toHaveAttribute('lang','hi');
    } else {
      expect(screen.getByRole('heading',{name:'Can I preview without signing in?'})).toBeInTheDocument();
      expect(screen.getByText('Yes. Sign in to save your design.')).toBeInTheDocument();
    }
    const ideas = screen.getByRole('navigation', {name:'More invitation ideas'});
    const slugs = ['save-the-date','engagement-invitations','haldi-mehndi-invitations',
      'baby-shower-invitations','create-announcement','create-chhathi','create-naming','create-dhund',
      'wedding-invitation-wording','birthday-invitation-wording','hindi-invitation-maker'];
    expect(within(ideas).getAllByRole('link').map(a => a.getAttribute('href')))
      .toEqual(slugs.map(slug => '/invitations/' + slug + '.html'));
  });

test('homepage leads with editable invitations and keeps quote films and NFC distinct', async () => {
  visit('/');
  const studio = screen.getByRole('region', {name:'Personalised video invitations'});
  expect(within(studio).getByRole('link',{name:/Choose a design/})).toHaveAttribute('href','/collection/digital-video-invitations');
  expect(studio).toHaveTextContent(/Preview for free/);
  expect(studio).toHaveTextContent(/HD MP4 from ₹249/);
  const nav = within(studio).getByRole('navigation');
  expect(within(nav).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual([
    '/invitations/wedding-invitations.html', '/invitations/birthday-invitations.html', '/invitations/baby-shower-invitations.html',
  ]);
  expect(screen.getByRole('link', {name:/NFC/})).toHaveAttribute('href', '/personalised-nfc');
  const films = screen.getByRole('region', {name:'Personalised video greetings'});
  expect(studio.compareDocumentPosition(films) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(films).getByRole('link',{name:/Get a free quote/})).toHaveAttribute('href',expect.stringMatching(/^\/contact\?greeting=film-/));
  expect(await screen.findByRole('link', {name:'Preview free · Video invitation'})).toBeInTheDocument();
});

test.each([
  ['digital invitations', 2],
  ['digital wedding invitation', 1],
  ['personalized e-invite for marriage', 1],
  ['digital wedding card', 1],
  ['Hindi e-card under ₹200', 1],
  ['हिंदी में शादी का डिजिटल निमंत्रण २०० रुपये से कम', 1],
])('shop includes the gallery and matching designs for %s even if no physical results', async (term,count) => {
  const previous = global.fetch;
  const templates = [
    {id:'hindi-royal',name:'Shubh Vivah',category:'Wedding',language:'Hindi'},
    {id:'birthday-dream',name:'Birthday Dream',category:'Birthday',language:'English'},
    {id:'retired',name:'Retired',category:'Wedding',language:'Hindi',active:false},
  ];
  global.fetch = jest.fn(async url => ({ ok:true, json:async () => url.endsWith('/templates')
    ? {templates} : {checkoutEnabled:true,singlePricePaise:19900} }));
  try {
    visit('/shop?q='+encodeURIComponent(term));
    const designs = within(await screen.findByRole('region',{name:'Video designs'}));
    expect(await designs.findByText(count+' available')).toBeInTheDocument();
    expect(designs.getByRole('link',{name:/Shubh Vivah.*Preview free/})).toHaveAttribute('href','/invitations/create-hindi-royal.html');
    expect(designs.getAllByRole('link',{name:/Preview free/})).toHaveLength(count);
    expect(designs.getAllByRole('link',{name:/Ask on WhatsApp/})).toHaveLength(count);
    expect(document.querySelector('a[href="/collection/digital-video-invitations"]')).toBeInTheDocument();
    expect(screen.queryByText('0 products')).toBeNull();
  } finally {
    if (previous) global.fetch = previous;
    else delete global.fetch;
  }
});
