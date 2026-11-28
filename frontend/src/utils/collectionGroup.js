// Which homepage tab / chat option a collection belongs to: "gifts" or "apparel".
// A collection's `group` set in Admin wins; otherwise it is detected from the name.
// KEEP IN SYNC with GIFT_RE in backend/services/seo.js (used for the pre-rendered homepage).
export const GIFT_RE = /mug|keychain|key chain|case|bag|gift|bottle|cushion|pillow|frame|\bcups?\b|mouse ?pad|notebook|diary|calendar|lamp/i;

export const groupOf = (c) =>
  (c.group === 'gifts' || c.group === 'apparel') ? c.group : (GIFT_RE.test(c.name || '') ? 'gifts' : 'apparel');