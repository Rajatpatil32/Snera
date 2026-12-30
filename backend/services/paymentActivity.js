// A time-limited, order-scoped signature authorizes ONLY diagnostic hints.
const { createHmac, timingSafeEqual } = require('node:crypto');
const STAGES = new Set(['opened','closed','failed','review']);
const TTL = 24 * 60 * 60 * 1000;
const sign = value => {
  const secret = process.env.JWT_SECRET || process.env.RAZORPAY_KEY_SECRET;
  return secret ? createHmac('sha256',secret).update('snera:payment-activity:v1:' + value).digest('hex') : '';
};
function issue(order) {
  const id = String(order?._id || '');
  const provider = order?.payment?.razorpayOrderId;
  if (!/^[a-f\d]{24}$/i.test(id) || !/^order_[A-Za-z0-9]{1,64}$/.test(provider || '')) return undefined;
  const value = [id,provider,Date.now()+TTL].join('.');
  const signature = sign(value);
  return signature ? value + '.' + signature : undefined;
}
function verify(token,stage) {
  if (!STAGES.has(stage) || typeof token !== 'string' || token.length > 200) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [id,provider,expiry,signature] = parts;
  const until = Number(expiry), now = Date.now();
  if (!/^[a-f\d]{24}$/i.test(id) || !/^order_[A-Za-z0-9]{1,64}$/.test(provider) ||
      !/^\d{13}$/.test(expiry) || until <= now || until > now + TTL || !/^[a-f\d]{64}$/.test(signature)) return null;
  const expected = sign(parts.slice(0,3).join('.'));
  if (!expected || !timingSafeEqual(Buffer.from(signature,'hex'), Buffer.from(expected,'hex'))) return null;
  return {id,provider,stage};
}
async function record(Order,token,stage) {
  const match = verify(token,stage);
  if (!match) return false;
  // Do not change updatedAt: payment reconciliation and retry use it for
  // concurrency checks. Browser signals never change monetary/order status.
  await Order.updateOne({_id:match.id,'payment.method':'razorpay', 'payment.razorpayOrderId':match.provider,
    'payment.status':{$in:['pending','failed']}},
    {$max:{['paymentDiagnostics.'+match.stage+'At']:new Date()}},{timestamps:false});
  return true;
}
module.exports = { issue, verify, record };
