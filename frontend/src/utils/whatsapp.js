// Shared by chat, custom orders, checkout, contact and footer links.
export const WA_LABEL = '+91 90096 51839';
export const WA_NUMBER = WA_LABEL.replace(/\D/g, '');
export const NFC_TECH_LABEL = '+91 86020 86006';
export const NFC_TECH_NUMBER = '918602086006';
export const isNfcStudioPath = path => /^\/personalised-nfc\/?$/i.test(path || '');
export function nfcWhatsAppLink(text = '') {
  const url = `https://wa.me/${NFC_TECH_NUMBER}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}

export function whatsAppLink(text = '') {
  const url = `https://wa.me/${WA_NUMBER}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}

/** wa.me link with the visitor's message pre-filled. `page` (e.g. "/product/x") tells the team where it came from. */
export function buildWhatsAppUrl(message = '', page = '') {
  const text = String(message).trim().slice(0, 1000);
  const tech = isNfcStudioPath(page);
  const lines = [tech ? 'Hi SNERA Tech Team!' : 'Hi SNERA!'];
  if (text) lines.push(text);
  lines.push(`(Sent from snera.in${page && page !== '/' ? page : ''})`);
  return (tech ? nfcWhatsAppLink : whatsAppLink)(lines.join('\n'));
}

