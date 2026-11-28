import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

// The static host serves pre-rendered HTML whose <head> already carries each page's SEO tags
// (for crawlers that don't run JS). Once the app boots, react-helmet-async re-creates the correct
// tags for the current route — remove the build-time copies so the live DOM never holds two
// canonicals / two sets of Open Graph tags / duplicate JSON-LD.
document.head
  .querySelectorAll(
    '[data-prerender], link[rel="canonical"], link[rel="alternate"][hreflang], meta[name="description"], ' +
    'meta[name="keywords"], meta[name="robots"], meta[name="googlebot"], meta[property^="og:"], meta[name^="twitter:"]'
  )
  .forEach((n) => n.remove());

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);