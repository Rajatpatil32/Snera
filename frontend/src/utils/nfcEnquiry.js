import { buildWhatsAppUrl } from './whatsapp';

export const nfcFinishes = ['Forest green', 'Warm ivory', 'Black', 'Custom colours'];
export const nfcDestinations = ['Contact profile or website', 'Google review link', 'Social profile or link page', 'Website, playlist or chat', 'Invitation or RSVP link', 'Photo album, video or playlist', 'Multi-link page via NFC and QR', 'Other / need advice'];
export function nfcBrief(product, fields) {
  const clean = (value, limit) => String(value || '').trim().slice(0, limit);
  const quantity = Number(fields.quantity);
  if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 100000) return null;
  return [
    'I would like a quote for a personalised NFC product.',
    'Product: ' + product.name,
    'Quantity: ' + quantity,
    fields.demo && 'Profession or occasion: ' + fields.demo.role,
    fields.demo && 'Demo style: ' + fields.demo.look,
    fields.demo && 'Requested use: ' + fields.demo.goal,
    'Colour preference: ' + clean(fields.finish, 50),
    'Tap destination: ' + clean(fields.destination, 80),
    fields.design.trim() && 'Name / print text: ' + clean(fields.design, 80),
    fields.link.trim() && 'Destination link: ' + clean(fields.link, 240),
    fields.details.trim() && 'Other requirements: ' + clean(fields.details, 240),
    'Please confirm materials, price and turnaround.'
  ].filter(Boolean).join('\n');
}
export function nfcEnquiryUrl(product, fields) {
  const brief = nfcBrief(product, fields);
  return brief ? buildWhatsAppUrl(brief, product.path || '/personalised-nfc') : null;
}
