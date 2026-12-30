export const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const money = value => inr.format(value).replace(/\.00$/, '');

// Only a verified provider capture can establish payment. These labels
// describe browser reports, not money movement or proof of abandonment.
export function pendingPaymentHint(order) {
  const payment = order?.payment;
  if (payment?.method !== 'razorpay' || !['pending','failed'].includes(payment.status)) return '';
  if (!payment.razorpayOrderId) return 'Gateway reference not created';
  const stages = [
    ['reviewAt','Awaiting confirmation (browser report)'],
    ['failedAt','Payment attempt failed (browser report)'],
    ['closedAt','Window closed (browser report)'],
    ['openedAt','Payment window opened (browser report)'],
  ];
  const latest = stages.filter(([key])=>order.paymentDiagnostics?.[key])
    .sort(([a],[b])=>Date.parse(order.paymentDiagnostics[b])-Date.parse(order.paymentDiagnostics[a]))[0];
  return latest ? latest[1] : 'Gateway reference exists · check provider';
}
