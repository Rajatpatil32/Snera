// Shared by chat, custom orders, checkout, contact and footer links.
export const WA_LABEL = '+91 90096 51839';
export const WA_NUMBER = WA_LABEL.replace(/\D/g, '');
export const NFC_TECH_LABEL = '+91 86020 86006';
export const NFC_TECH_NUMBER = '918602086006';

export const isNfcStudioPath = path => /^\/personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?\/?$/i.test(path || '');
const nfcSlug = slug => /(?:^|[-_])nfc(?:[-_]|$)/i.test(slug || '');
export function isNfcProduct(product) {
  return !!product && (nfcSlug(product.slug) || /\bnfc\b/i.test(product.name || '') ||
    (Array.isArray(product.tags) && product.tags.some(tag => /^nfc$/i.test(String(tag).trim()))));
}
// Cart lines from earlier sessions have a product name but no routing flag.
export function isNfcCart(items) {
  return Array.isArray(items) && items.some(item => item?.nfc === true || isNfcProduct(item));
}
export function isNfcEnquiryPage(path = '', search = '') {
  const route = String(path).replace(/\/$/, '');
  if (isNfcStudioPath(route) || /^\/build-your-nfc-pack$/i.test(route)) return true;
  if (route.toLowerCase() === '/collection/gifts' && new URLSearchParams(search).get('section') === 'nfc') return true;
  const item = route.match(/^\/(?:product|collection)\/([a-z0-9_-]+)$/i);
  return !!item && nfcSlug(item[1]);
}
export function nfcWhatsAppLink(text = '') {
  const url = `https://wa.me/${NFC_TECH_NUMBER}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}
export function whatsAppLink(text = '') {
  const url = `https://wa.me/${WA_NUMBER}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}

/** Do not copy arbitrary query values into a WhatsApp draft. Include only the public NFC collection filter. */
export function buildWhatsAppUrl(message = '', page = '', { search = '', tech = false } = {}) {
  const text = String(message).trim().slice(0, 1000);
  const useTech = tech || isNfcEnquiryPage(page, search);
  const lines = [useTech ? 'Hi SNERA Tech Team!' : 'Hi SNERA!'];
  if (text) lines.push(text);
  const section = /^\/collection\/gifts\/?$/i.test(page) && new URLSearchParams(search).get('section') === 'nfc' ? '?section=nfc' : '';
  lines.push(`(Sent from snera.in${page && page !== '/' ? page : ''}${section})`);
  return (useTech ? nfcWhatsAppLink : whatsAppLink)(lines.join('\n'));
}
