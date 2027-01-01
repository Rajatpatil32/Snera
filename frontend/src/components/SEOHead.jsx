import React from 'react';
import { Helmet } from 'react-helmet-async';
import digitalRegions from '../data/digitalRegions.json';

const regionalPages = new Set(Object.values(digitalRegions).map(route => 'https://snera.in'+route));

export default function SEOHead({
  title = 'SNERA',
  description = 'Shop phone cases, 3D car frames, T-shirts and personalised gifts from SNERA in India.',
  image = 'https://snera.in/images/og-share.webp',
  imageAlt = '',
  url = 'https://snera.in',
  noindex = false,                       // used by Checkout / Order success / Track order
  canonical: canonicalOverride = null,
  product = null,    // kept for og:type + product price meta only (NOT for schema generation)
  schemas = [],
}) {
  const fullTitle = title.includes('SNERA') ? title : `${title} — SNERA`;

  // ── Use product.seo overrides when present ────────────────────────────────
  const metaTitle       = product?.seo?.metaTitle       || fullTitle;
  const metaDescription = product?.seo?.metaDescription || description;
  const metaKeywords    = product?.seo?.keywords?.length
    ? product.seo.keywords.join(', ')
    : null;
  const ogTitle         = product?.seo?.ogTitle         || metaTitle;
  const ogDescription   = product?.seo?.ogDescription   || metaDescription;
  const canonical       = canonicalOverride || url;
  const noIndex         = product?.seo?.noIndex         || noindex;

  return (
    // Commit the canonical and option metadata alongside the product controls.
    <Helmet defer={!product}>
      <title>{metaTitle}</title>
      <meta name="description" content={metaDescription} />
      <link rel="canonical" href={canonical} />

      {/* Robots */}
      <meta
        name="robots"
        content={noIndex
          ? 'noindex, nofollow'
          : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
        }
      />

      {/* Keywords — only rendered when set in admin */}
      {metaKeywords && <meta name="keywords" content={metaKeywords} />}

      {/* Open Graph */}
      <meta property="og:type"         content={product ? 'product' : 'website'} />
      <meta property="og:title"        content={ogTitle} />
      <meta property="og:description"  content={ogDescription} />
      <meta property="og:image"        content={image} />

      <meta property="og:image:alt"    content={imageAlt || ogTitle} />
      <meta property="og:url"          content={canonical} />
      <meta property="og:site_name"    content="SNERA" />
      <meta property="og:locale"       content="en_IN" />

      {/* Product pricing for Facebook/Meta shopping */}
      {product && <meta property="product:price:amount"   content={product.price} />}
      {product && <meta property="product:brand" content="SNERA" />}
      {typeof product?.inStock === 'boolean' && <meta property="product:availability" content={!product.inStock ? 'out of stock' : product.preOrder ? 'preorder' : 'in stock'} />}
      {product && <meta property="product:price:currency" content="INR" />}

      {/* Twitter Card */}
      <meta name="twitter:card"        content="summary_large_image" />
      <meta name="twitter:title"       content={ogTitle} />
      <meta name="twitter:description" content={ogDescription} />
      <meta name="twitter:image"       content={image} />
      <meta name="twitter:image:alt"   content={imageAlt || ogTitle} />

      {/* Regional pairs use the same XML sitemap across the Store and Studio. */}
      {!regionalPages.has(canonical) && <link rel="alternate" hreflang="en-IN" href={canonical} />}
      {!regionalPages.has(canonical) && <link rel="alternate" hreflang="x-default" href={canonical} />}

      {/* All structured data comes from the useSEO hook via the schemas prop */}
      {schemas.map((s, i) => (
        <script key={i} type="application/ld+json">{JSON.stringify(s).replace(/</g, '\\u003c')}</script>
      ))}
    </Helmet>
  );
}
