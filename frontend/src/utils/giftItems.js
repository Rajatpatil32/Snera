import { groupOf } from './collectionGroup';

/**
 * Is this cart line a customised gift (so checkout must ask for instructions)?
 * Same rule as the server (backend/services/orderPricing.js): the line's category is matched to a collection
 * (its admin "Homepage Tab" wins); otherwise the category/name is checked with the gift-word rule.
 */
export function isGiftItem(item, collections = []) {
  if (item.pack) return true;
  const category = String(item.category || '').trim();
  if (["Phone Cases & Accessories", "3D Car Frames"].includes(category)) return false;
  const collection = category
    ? collections.find((c) => String(c.name || '').trim().toLowerCase() === category.toLowerCase())
    : null;
  return groupOf(collection || { name: category || item.name }) === 'gifts';
}

/** Customisation text is acceptable when it has at least 3 characters, or the customer chose WhatsApp. */
export function hasInstructions(item) {
  return String(item.customisation || '').trim().length >= 3 || !!item.customisationLater;
}

/** One line of the order summary that includes the customer's instructions (used in WhatsApp messages). */
export function instructionLine(item) {
  const text = String(item.customisation || '').trim();
  if (text) return `   ✏️ Customisation: ${text.replace(/\n+/g, ' / ')}`;
  if (item.customisationLater) return '   ✏️ Customisation: I will send my design / photo here on WhatsApp';
  return '';
}