import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import API from '../utils/api';
import BlogDetailPage from './Blogdetailpage';
import BlogListPage from './Bloglistpage';

jest.mock('../utils/api', () => ({
  __esModule: true, default: { get: jest.fn() }, getImageUrl: value => value,
}));

const article = {
  _id: '1', title: 'Choosing a T-shirt', slug: 'choosing-a-tee', category: 'Fashion Tips',
  featuredImage: '/images/tee.jpg', tags: ['Art & Gifts', 'Art & Gifts', '  ', null],
  publishedAt: '2026-11-03', excerpt: 'A simple guide', readTime: 4,
};

function display(url) {
  API.get.mockImplementation(async path => {
    if (path === '/blog/categories/list') return { data: [{ name: article.category, count: 15 }] };
    if (path === '/blog/slug/choosing-a-tee') return { data: article };
    if (path === '/blog') return { data: { data: [] } };
    const query = new URL(path, 'https://snera.in').searchParams;
    const current = Number(query.get('page'));
    const tag = query.get('tag');
    const matches = tag !== 'unknown';
    return { data: {
      data: matches ? [{ ...article, title: tag ? tag + ' page ' + current : 'Latest post' }] : [],
      pagination: { current, total: matches ? 2 : 0, count: matches ? 10 : 0 },
    } };
  });
  render(<HelmetProvider>
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/blog" element={<BlogListPage/>}/>
        <Route path="/blog/:slug" element={<BlogDetailPage/>}/>
      </Routes>
    </MemoryRouter>
  </HelmetProvider>);
}

const robots = () => document.head.querySelector('meta[name="robots"]')?.content;

test('the article and share panel stack by default without a fixed sidebar overriding small screens', async () => {
  display('/blog/choosing-a-tee');
  const article = await screen.findByRole('article');
  const grid = article.parentElement;
  expect(grid).toContainElement(screen.getByRole('complementary'));
  expect(grid.style.gridTemplateColumns).toBe('');
  expect(getComputedStyle(grid).gridTemplateColumns).toBe('minmax(0,1fr)');
  expect(getComputedStyle(article).overflowWrap).toBe('anywhere');
});

test('article tag buttons preserve punctuation without adding duplicate crawlable URLs', async () => {
  display('/blog/choosing-a-tee');
  const filter = await screen.findByRole('button', { name: 'Filter posts by Art & Gifts' });
  expect(screen.getAllByRole('button', { name: /Filter posts by/ })).toHaveLength(1);
  expect(document.querySelector('a[href*="?tag="]')).toBeNull();
  fireEvent.click(filter);
  expect(await screen.findByRole('heading', { name: 'Art & Gifts page 1' })).toBeVisible();
  await waitFor(() => expect(robots()).toBe('noindex, follow'));
  expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://snera.in/blog');
  expect(screen.getByRole('button', { name: 'All Posts (15)' })).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'View all posts' }));
  expect(await screen.findByRole('heading', { name: 'Latest post' })).toBeVisible();
  await waitFor(() => expect(robots()).toMatch(/^index, follow/));
  expect(document.title).toBe('Fashion, Gifts & Style Blog | SNERA');
});

test.each(['anime fashion', 'otaku fashion', 'Graphic Tee', 'Rakhi'])('legacy %s tag is applied and preserved with category when paging', async tag => {
  display('/blog?tag=' + encodeURIComponent(tag) + '&category=Fashion+Tips');
  expect(await screen.findByRole('heading', { name: tag + ' page 1' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Next/ }));
  expect(await screen.findByRole('heading', { name: tag + ' page 2' })).toBeVisible();
  expect(API.get).toHaveBeenCalledWith('/blog?page=2&limit=9&category=Fashion+Tips&tag=' + tag.replace(' ', '+'), expect.anything());
  await waitFor(() => expect(robots()).toBe('noindex, follow'));
});

test('unknown tags stay out of the index and provide a way back to the journal', async () => {
  display('/blog?tag=unknown');
  expect(await screen.findByText('No posts match this selection.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'View all posts' })).toHaveAttribute('href', '/blog');
  await waitFor(() => expect(robots()).toBe('noindex, follow'));
});
