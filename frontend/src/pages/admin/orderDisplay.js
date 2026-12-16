export const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const money = value => inr.format(value).replace(/\.00$/, '');
