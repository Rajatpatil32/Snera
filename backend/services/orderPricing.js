/**
 * orderPricing.js — the SERVER decides what an order costs and what it contains.
 *
 * The browser used to send prices, totals and even the amount charged by Razorpay, so a customer could
 * edit the request and pay ₹1 for anything. Now the browser only says WHICH product (productId), how many,
 * which size/colour and the customisation text; everything monetary is recomputed here from the database.
 *
 * Pure function (no DB access): the route loads the products/collections and passes them in.
 *
 * Customised gifts: items from a "gifts" collection (see seo.collectionGroup — Admin → Collections →
 * Homepage Tab overrides the name-based guess) must come with customisation instructions, or the
 * customer must tick "I'll send it on WhatsApp".
 */
const { POLICY, clean, round2, getColours, collectionGroup, safeSlice } = require('./seo');
const { orderImageFor } = require('./orderImages');

const {packs, packLine} = require('./packPricing');
const NEW_YEAR = {
  code: 'NEWYEAR10', percent: 10,
  start: Date.parse('2026-12-25T00:00:00+05:30'),
  end: Date.parse('2027-01-06T00:00:00+05:30'),
};

// Test each configured unit before multiplying by quantity. Round once in paise.
function percentageSaving(items, offer) {
  const minimum = offer.minimumUnitPrice ?? 1000;
  const eligible = items.reduce((sum, item) => {
    const unit = Math.round(Number(item.price) * 100);
    return unit >= minimum * 100 ? sum + unit * item.qty : sum;
  }, 0);
  return Math.round(eligible * offer.percent / 100) / 100;
}

const MAX_QTY = 50;
const MAX_ITEMS = 50;
const MAX_CUSTOMISATION = 1000;
const MEASUREMENT_KEYS = ['chest', 'waist', 'shoulder', 'height', 'hips', 'inseam'];

/** Customer-typed text: no HTML, no control characters, line breaks kept (max 2 in a row). */
function sanitizeInstructions(value, max = MAX_CUSTOMISATION) {
  const text = String(value == null ? '' : value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return safeSlice(text, max).trim();
}

function sanitizeMeasurements(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const out = {};
  for (const key of MEASUREMENT_KEYS) {
    const n = Number(m[key]);
    if (Number.isFinite(n) && n >= 1 && n <= 300) out[key] = n;
  }
  return Object.keys(out).length ? out : null;
}

const truthy = (v) => v === true || v === 'true' || v === 1 || v === '1';

/** Is this product a customised gift? Uses the collection's group (admin override) or the name rule. */
function isCustomisedGift(product, collectionsByName) {
  const category = clean(product.category);
  if (["Phone Cases & Accessories", "3D Car Frames"].includes(category)) return false;
  const collection = category ? collectionsByName.get(category.toLowerCase()) : null;
  return collectionGroup(collection || { name: category || clean(product.name) }) === 'gifts';
}

/**
 * @param {object}   args
 * @param {object[]} args.items        client cart lines: { productId, size, colour, qty, customisation, customisationLater, measurements, image, price }
 * @param {object[]} args.products     products loaded from the DB for those ids
 * @param {object[]} args.collections  collections whose name matches those products' categories
 * @param {number}   [args.clientTotal] total the browser displayed (only used to tell the customer a price changed)
 * @returns {{ok:boolean, errors:string[], items:object[], subtotal:number, shippingFee:number, total:number, priceAdjusted:boolean}}
 */
function priceOrder({ items, products = [], collections = [], clientTotal, couponCode } = {}) {
  const errors = [];
  const fail = (msg) => { if (!errors.includes(msg)) errors.push(msg); };

  if (!Array.isArray(items) || items.length === 0) return { ok: false, errors: ['Order must have at least one item'], items: [], subtotal: 0, shippingFee: 0, total: 0, priceAdjusted: false };
  if (items.length > MAX_ITEMS) return { ok: false, errors: [`An order can have at most ${MAX_ITEMS} different items`], items: [], subtotal: 0, shippingFee: 0, total: 0, priceAdjusted: false };

  const byId = new Map(products.map((p) => [String(p._id), p]));
  const collectionsByName = new Map(collections.map((c) => [clean(c.name).toLowerCase(), c]));
  const out = [];
  let priceAdjusted = false;

  for (const raw of items) {
    const line = raw && typeof raw === 'object' ? raw : {};
    const pack = packs.find(p => p._id === line.productId);
    if (pack) {
      const qty = Number(line.qty);
      const item = Number.isInteger(qty) && qty >= 1 && qty <= MAX_QTY && packLine(pack, line.pack, qty);
      if (!item) { fail('Please reselect the options for '+pack.name+'.'); continue; }
      if (Number(line.price) !== item.price) priceAdjusted = true;
      out.push(item);
      continue;
    }
    const product = byId.get(String(line.productId));
    if (!product || product.isActive === false) { fail('An item in your cart is no longer available. Please remove it and try again.'); continue; }
    // Digital invitations require a personalized render; never sell via physical cart/shipping.
    if (product.productType === 'digital-invitation' || product.slug === 'personalized-video-invitation') {
      fail('Digital video invitations must be customized in the invitation studio.'); continue;
    }
    const name = clean(product.name);

    const qty = Number(line.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) { fail(`Please choose a quantity between 1 and ${MAX_QTY} for ${name}.`); continue; }

    // size — only products that define sizes have one
    const sizes = Array.from(product.sizes || []).filter(Boolean);
    let size = '';
    if (sizes.length) {
      size = String(line.size == null ? '' : line.size);
      if (!sizes.includes(size)) { fail(`Please choose a valid size for ${name}.`); continue; }
    }

    // colour — a missing colour is accepted (older carts did not record it); a wrong one is not
    const colours = getColours(product);
    let colourObj = null;
    if (colours.length && line.colour) {
      colourObj = colours.find((c) => c.name === String(line.colour));
      if (!colourObj) { fail(`The colour chosen for ${name} is no longer available.`); continue; }
    }

    // stock — the same sold-size rule the product page uses (a colour's own list wins)
    if (size) {
      const sold = colourObj && colourObj.soldSizes.length ? colourObj.soldSizes : Array.from(product.soldSizes || []);
      if (sold.includes(size)) { fail(`${name} (${size}) is sold out.`); continue; }
    }

    // price — always the server's: base price + the size surcharge, exactly as on the product page
    const extraRow = size ? Array.from(product.sizePricing || []).find((sp) => sp.size === size) : null;
    const price = round2(Number(product.price) + ((extraRow && Number(extraRow.extraPrice)) || 0));
    if (!Number.isFinite(price) || price <= 0) { fail(`${name} cannot be ordered right now.`); continue; }
    if (Number(line.price) !== price) priceAdjusted = true;

    // customisation
    const isGift = isCustomisedGift(product, collectionsByName);
    const customisation = sanitizeInstructions(line.customisation);
    const customisationLater = truthy(line.customisationLater);
    if (isGift && customisation.length < 3 && !customisationLater) {
      fail(`Please tell us how you'd like "${name}" customised, or choose to send it on WhatsApp.`);
      continue;
    }

    const image = orderImageFor(product, { size, colour: colourObj?.name }, colours);
    out.push({
      productId: product._id,
      name,
      size,
      colour: colourObj ? colourObj.name : null,
      colourHex: colourObj ? colourObj.hex || null : null,
      price,
      qty,
      image,
      measurements: isGift ? null : sanitizeMeasurements(line.measurements),
      customisation,
      customisationLater,                 // kept even when some text was typed: the customer will also send files
      isCustomised: isGift,
    });
  }

  const subtotal = round2(out.reduce((s, i) => s + i.price * i.qty, 0));
  const shippingFee = subtotal >= POLICY.freeShippingThreshold ? 0 : POLICY.standardShippingFee;
  let discount = 0;
  let applied = '';
  if (couponCode != null && couponCode !== '') {
    const now = Date.now();
    if (typeof couponCode !== 'string' || couponCode.trim().toUpperCase() !== NEW_YEAR.code) {
      fail('Invalid coupon code.');
    } else if (now < NEW_YEAR.start || now >= NEW_YEAR.end) {
      fail('NEWYEAR10 is no longer available. Remove it and review your total.');
    } else {
      discount = percentageSaving(out, NEW_YEAR);
      if (!discount) fail('NEWYEAR10 requires an item priced at ₹1,000 or more.');
      else applied = NEW_YEAR.code;
    }
  }
  const total = round2(subtotal + shippingFee - discount);
  if (applied && (!Number.isFinite(clientTotal) || Math.round(clientTotal * 100) !== Math.round(total * 100))) {
    fail('Your discounted total changed. Please refresh your cart and review the prices.');
  }
  if (clientTotal != null && Math.abs(Number(clientTotal) - total) > 0.001) priceAdjusted = true;

  return { ok: errors.length === 0, errors, items: out, subtotal, shippingFee, total, priceAdjusted, ...(applied ? {couponCode: applied, discount} : {}) };
}

module.exports = { priceOrder, sanitizeInstructions, sanitizeMeasurements, isCustomisedGift, MAX_QTY, MAX_ITEMS, MAX_CUSTOMISATION };

