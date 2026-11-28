// WhatsApp helper — used by the site-wide "Tell us what you need" chat.
export const WA_NUMBER = '919826992021';

/** wa.me link with the visitor's message pre-filled. `page` (e.g. "/product/x") tells the team where it came from. */
export function buildWhatsAppUrl(message = '', page = '', number = WA_NUMBER) {
  const text = String(message).trim().slice(0, 1000);
  const lines = ['Hi SNERA!'];
  if (text) lines.push(text);
  lines.push(`(Sent from snera.in${page && page !== '/' ? page : ''})`);
  return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
}