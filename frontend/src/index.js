import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './mobile.css';
import App from './App';
import { takeProductPreview } from './components/ProductPreview';

const container = document.getElementById('root');
const preview = takeProductPreview(container, window.location.pathname);
// Product pages hand their tags to Helmet. Other routes keep the usual fresh start.
if (!preview) document.head
  .querySelectorAll(
    '[data-prerender], link[rel="canonical"], link[rel="alternate"][hreflang], meta[name="description"], ' +
    'meta[name="keywords"], meta[name="robots"], meta[name="googlebot"], meta[property^="og:"], meta[name^="twitter:"]'
  )
  .forEach((n) => n.remove());

const root = ReactDOM.createRoot(container);
root.render(
  <React.StrictMode>
    <App productPreview={preview}/>
  </React.StrictMode>
);
