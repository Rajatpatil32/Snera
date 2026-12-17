'use strict';

// Keep former import keys available for redirects only. Reject pasted URLs
// before slugify removes the punctuation that identifies them as URLs.
function isStoreSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(slug) &&
    !/^(?:case[-_]?safe(?:in|com)?|wheels?[-_]?on[-_]?frames?|carframe)(?:[-_]|$)|^(?:https?|www)/i.test(slug);
}

function validateProductUrl(raw, slug) {
  if (!isStoreSlug(slug) || typeof raw !== 'string' || /:\/\/|^\/\/|[\w-]+\.[a-z]{2,}(?:\b|$)/i.test(raw.trim())) {
    throw Error('Use a short product slug without a domain, URL or supplier prefix.');
  }
}

function storeCanonical(value) {
  const match = typeof value === 'string' && /^https:\/\/snera\.in\/product\/([\w-]+)\/?$/.exec(value);
  return Boolean(match && isStoreSlug(match[1]));
}

function storeImage(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string' || /[\s\\<>]/.test(value)) return false;
  return /^\/(?!\/)/.test(value) || /^https:\/\/(?:(?:cdn|api|www)\.)?snera\.in\//i.test(value);
}

function validateProductFields(input) {
  // This endpoint accepts form fields, never MongoDB update operators.
  if (Object.keys(input).some(k => k.includes('.') || k.startsWith('$'))) throw Error('Invalid product fields.');
  const canonical = input.seo?.canonicalUrl;
  // Some existing records have a bare historic slug. Keep it for the
  // editor. resolveCanonical already ignores these in favour of self.
  if (canonical && !storeCanonical(canonical) && !isStoreSlug(canonical)) {
    throw Error('Use a SNERA product URL for the canonical or leave it empty.');
  }
  if (process.env.NODE_ENV !== 'production') return;
  if (!storeImage(input.designUrl) || !storeImage(input.seo?.ogImage) ||
      !(input.images || []).every(storeImage) ||
      !(input.colorGroups || []).every(group => (group.images || []).every(storeImage)) ||
      !(input.designColors || []).every(color => storeImage(color.image))) {
    throw Error('Upload product images to SNERA before saving.');
  }
}

module.exports = { isStoreSlug, validateProductUrl, validateProductFields, storeCanonical };
