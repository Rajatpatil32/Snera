const reminders = require('../services/checkoutReminders');
const { notify } = require('../services/adminAlerts');
const router  = require('express').Router();
const Order   = require('../models/Order');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const { priceOrder, MAX_ITEMS } = require('../services/orderPricing');
const { checkoutAttribution } = require('../services/growthTracking');
const auth    = require('../middleware/auth');
const { sendOrderConfirmation, sendShippingNotification } = require('../services/email');
const { createRazorpayOrder, verifyPaymentSignature, capturedPaymentState }     = require('../services/payment');
const { enrichOrderImages } = require('../services/orderImages');
const SUMMARY_FIELDS = [
  'orderNumber customer.name customer.email total payment.status payment.method status createdAt',
  'items.name items.productId items.image items.qty items.size items.colour items.isCustomised items.customisationLater',
].join(' ');

// ─────────────────────────────────────────────────────────────────────────────
// PAYMENT ROUTES  (must be BEFORE /:id to avoid param conflict)
// ─────────────────────────────────────────────────────────────────────────────

// A random per-checkout token can only postpone or cancel a follow-up.
router.post('/checkout-activity', async (req, res) => {
  try {
    const active = await reminders.touch(req.body?.token, req.body?.stop === true);
    res.set('Cache-Control','no-store').json({ expired:!active });
  } catch { res.sendStatus(503); }
});

// POST /api/orders/payment/create
router.post('/payment/create', async (req, res) => {
  try {
    // The amount is NEVER taken from the browser: it is the total stored on the order (which the server
    // priced itself). The order is found by orderId, or by receipt (= order number) for older clients.
    const { orderId, receipt } = req.body;
    let order = null;
    if (orderId && /^[a-f\d]{24}$/i.test(String(orderId))) order = await Order.findById(orderId);
    else if (receipt) order = await Order.findOne({ orderNumber: String(receipt).trim().toUpperCase() });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.payment?.status === 'paid') return res.status(409).json({
      code: 'PAYMENT_ALREADY_PAID', error: 'Payment already recorded. Do not pay again.',
    });
    if (!(order.total > 0)) return res.status(400).json({ error: 'Order total is invalid' });

    if(order.payment?.method !== 'razorpay' || order.status === 'cancelled' || order.payment?.status === 'refunded') return res.status(400).json({error:'Order is not payable'});
    if(order.payment?.razorpayOrderId) return res.json({id:order.payment.razorpayOrderId,amount:Math.round(order.total*100),currency:'INR',key:process.env.RAZORPAY_KEY_ID});
    const rzpOrder = await createRazorpayOrder(Number(order.total), order.orderNumber);
    // Remember which Razorpay order belongs to which SNERA order, so a payment for one order can never
    // be used to mark a different (more expensive) order as paid.
    const saved = await Order.findOneAndUpdate({
      _id: order._id, total: order.total, 'payment.method': 'razorpay',
      'payment.razorpayOrderId': { $in: [null, ''] },
      'payment.status': { $in: ['pending', 'failed'] }, status: { $ne: 'cancelled' },
    }, { $set: { 'payment.razorpayOrderId': rzpOrder.id } }, { new: true });
    if (!saved) {
      const current = await Order.findById(order._id);
      if (current?.payment?.status === 'paid') return res.status(409).json({
        code: 'PAYMENT_ALREADY_PAID', error: 'Payment already recorded. Do not pay again.',
      });
      if (current?.payment?.method === 'razorpay' && current.payment.razorpayOrderId &&
          ['pending','failed'].includes(current.payment.status) && current.status !== 'cancelled' &&
          current.total === order.total) {
        return res.json({ id: current.payment.razorpayOrderId, amount: Math.round(current.total * 100),
          currency: 'INR', key: process.env.RAZORPAY_KEY_ID });
      }
      return res.status(409).json({error:'Order state changed'});
    }
    await reminders.arm(saved).catch(reminders.warn);
    res.json({
      id:       rzpOrder.id,
      amount:   rzpOrder.amount,
      currency: rzpOrder.currency,
      key:      process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error('Razorpay order creation unavailable');
    res.status(503).json({ error: 'Unable to start payment. Please retry the same order.' });
  }
});

// POST /api/orders/payment/verify
router.post('/payment/verify', async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !orderId)
      return res.status(400).json({ error: 'All payment verification fields required' });

    if (!/^[a-f\d]{24}$/i.test(String(orderId))) return res.status(400).json({ error: 'Invalid order' });
    const existing = await Order.findById(orderId);
    if (!existing) return res.status(404).json({ error: 'Order not found' });
    // The Razorpay order being confirmed must be the one created for THIS order.
    if (!existing.payment?.razorpayOrderId || existing.payment.razorpayOrderId !== razorpayOrderId)
      return res.status(400).json({ error: 'Payment does not match this order' });

    const isValid = verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature });

    if (!isValid) {
      return res.status(400).json({ error: 'Payment signature verification failed' });
    }

    if (existing.payment.method !== 'razorpay' || existing.status === 'cancelled' ||
        existing.payment.status === 'refunded' ||
        (existing.payment.razorpayPaymentId && existing.payment.razorpayPaymentId !== razorpayPaymentId)) {
      return res.status(409).json({ error: 'This payment needs review. Do not pay again.' });
    }
    if (existing.payment.status === 'paid') {
      if(existing.payment.razorpayPaymentId !== razorpayPaymentId) return res.status(409).json({error:'Payment mismatch'});
      return res.json({success:true,order:existing});
    }
    let capture;
    try { capture = await capturedPaymentState(existing, razorpayPaymentId); }
    catch { return res.status(503).json({ code:'PAYMENT_CHECK_UNAVAILABLE', error:'Payment verification temporarily unavailable. Do not pay again.' }); }
    if (capture === 'pending') return res.status(409).json({ code:'PAYMENT_CAPTURE_PENDING', error:'Payment capture is pending. Do not pay again.' });
    if (capture !== 'captured') return res.status(400).json({ error:'Unable to confirm this payment. Do not pay again before contacting support.' });
    const order = await Order.findOneAndUpdate(
      // Check the exact state read before the gateway call. A delayed callback
      // must never roll back fulfilment or replace a different payment.
      { _id:orderId, status:existing.status, total:existing.total, 'payment.method':'razorpay',
        'payment.status':{$in:['pending','failed']}, 'payment.razorpayOrderId':razorpayOrderId,
        'payment.razorpayPaymentId':{$in:[null,'',razorpayPaymentId]} },
      {
        ...(existing.status === 'pending' ? {status:'confirmed'} : {}),
        'payment.status':            'paid',
        'payment.razorpayOrderId':   razorpayOrderId,
        'payment.razorpayPaymentId': razorpayPaymentId,
      },
      { new: true }
    );

    if (!order) {
      const current=await Order.findById(orderId);
      if (current?.payment?.method === 'razorpay' && current.status !== 'cancelled' &&
          current.total === existing.total && current.payment.razorpayOrderId === razorpayOrderId &&
          current.payment.status === 'paid' && current.payment.razorpayPaymentId === razorpayPaymentId) {
        return res.json({ success:true, order:current });
      }
      return res.status(409).json({error:'Order state changed'});
    }
    await reminders.cancel(order.customer || {}).catch(reminders.warn);
    notify('paid');
    if (existing.status === 'pending') sendOrderConfirmation(order).catch(console.error);
    res.json({ success: true, order });
  } catch (err) {
    res.status(503).json({ code:'PAYMENT_CHECK_UNAVAILABLE', error:'Could not confirm payment yet. Do not pay again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// STATS  (before /:id)
// ─────────────────────────────────────────────────────────────────────────────

// The shop uses India Standard Time, independent of the VPS time zone.
function indiaMidnight() {
  const offset = 330 * 60000;
  return new Date(Math.floor((Date.now() + offset) / 86400000) * 86400000 - offset);
}

// GET /api/orders/stats/summary  — admin dashboard
router.get('/stats/summary', auth, async (req, res) => {
  try {
    const todayStart = indiaMidnight();

    // Compute every counter in one pass, then fetch only the five latest summaries.
    const countStatus = status => ({ $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] } });
    const [[stats], recentOrders] = await Promise.all([
      Order.aggregate([
        { $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          pendingOrders: countStatus('pending'),
          confirmedOrders: countStatus('confirmed'),
          processingOrders: countStatus('processing'),
          shippedOrders: countStatus('shipped'),
          deliveredOrders: countStatus('delivered'),
          cancelledOrders: countStatus('cancelled'),
          totalRevenue: { $sum: { $cond: [{ $eq: ['$payment.status', 'paid'] }, '$total', 0] } },
          todayOrders: { $sum: { $cond: [{ $gte: ['$createdAt', todayStart] }, 1, 0] } },
        } },
      ]),
      Order.find({}).sort({ createdAt: -1, _id: -1 }).limit(5)
        .select(SUMMARY_FIELDS)
        .lean(),
    ]);

    await enrichOrderImages(recentOrders);
    res.json({
      totalOrders: stats?.totalOrders ?? 0,
      pendingOrders: stats?.pendingOrders ?? 0,
      confirmedOrders: stats?.confirmedOrders ?? 0,
      processingOrders: stats?.processingOrders ?? 0,
      shippedOrders: stats?.shippedOrders ?? 0,
      deliveredOrders: stats?.deliveredOrders ?? 0,
      cancelledOrders: stats?.cancelledOrders ?? 0,
      totalRevenue: stats?.totalRevenue ?? 0,
      todayOrders: stats?.todayOrders ?? 0,
      recentOrders,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/orders  — guest checkout
router.post('/', async (req, res) => {
  try {
    const { customer, address, items, total: clientTotal, payment } = req.body;

    if (!customer?.name || !customer?.email || !customer?.phone)
      return res.status(400).json({ error: 'Customer name, email and phone are required' });
    if (!address?.line1 || !address?.city || !address?.state || !address?.pincode)
      return res.status(400).json({ error: 'Full shipping address is required' });
    if (!Array.isArray(items) || !items.length)
      return res.status(400).json({ error: 'Order must have at least one item' });
    if (items.length > MAX_ITEMS) {
      const error = `An order can have at most ${MAX_ITEMS} different items`;
      return res.status(400).json({ error, errors: [error] });
    }

    const method = payment?.method || 'razorpay';

    // Older checkout tabs used to save an order just to open a WhatsApp draft.
    // Existing WhatsApp orders remain available for manual review.
    if (method === 'whatsapp') {
      return res.status(409).json({ error: 'WhatsApp is for enquiries. Refresh checkout to chat. No order was placed.' });
    }
    if (!['cod', 'razorpay'].includes(method)) {
      return res.status(400).json({ error: 'Invalid payment method.' });
    }

    // COD can be toggled off from backend/.env (COD_ENABLED) without a redeploy —
    // reject here too in case a stale frontend still shows the option.
    if (method === 'cod' && String(process.env.COD_ENABLED).toLowerCase() !== 'true')
      return res.status(400).json({ error: 'Cash on Delivery is currently unavailable. Please choose another payment method.' });

    // Prices, shipping and the total are computed HERE from the database — whatever the browser sent is ignored.
    const ids = [...new Set(items.map(i => String(i?.productId || '')).filter(id => /^[a-f\d]{24}$/i.test(id)))];
    const products = ids.length ? await Product.find({ _id: { $in: ids } })
      .select('name slug slugHistory productType category isActive price sizes sizePricing soldSizes colorGroups designMode designColors images')
      .lean() : [];
    const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
    const collections = categories.length ? await Collection.find({ name: { $in: categories }, isActive: true }).select('name group').lean() : [];
    const priced = priceOrder({ items, products, collections, clientTotal, couponCode: req.body.couponCode });
    if (!priced.ok) return res.status(400).json({ error: priced.errors[0], errors: priced.errors });

    const order  = await Order.createForCheckout({
      ...await checkoutAttribution(req),
      customer, address,
      items:       priced.items,
      subtotal:    priced.subtotal,
      shippingFee: priced.shippingFee,
      total:       priced.total,
      ...(priced.couponCode ? {couponCode: priced.couponCode, discount: priced.discount} : {}),
      payment:     { method, status: 'pending' },
      // cod = confirmed immediately (pay on delivery)
      // razorpay = pending until Razorpay verify callback
      status: method === 'cod' ? 'confirmed' : 'pending',
    });


    const reminderToken = await reminders.schedule({
      kind:method, customer, order, requested:method === 'razorpay' && reminders.requested(req),
    }).catch(reminders.warn);
    notify('order');
    // Only COD gets confirmation email immediately
    // Razorpay → email sent after payment/verify succeeds
    if (method === 'cod') {
      await sendOrderConfirmation(order);
    }

    res.set('Cache-Control', 'no-store').status(201).json({ success: true, order, reminderToken, priceAdjusted: priced.priceAdjusted });
  } catch (err) {
    res.status(400).json({ error: err.message }); 
    
  }
});

// Store consented reviews separately so tracking and order exports never include unpublished text.
const mongoose = require('mongoose');
const reviewSchema = new mongoose.Schema({
  _id:String, product:String, name:String, stars:Number, text:String,
  state:{type:String,enum:['pending','approved','rejected'],default:'pending'},
  consentAt:Date
},{timestamps:true});
reviewSchema.index({product:1,state:1,createdAt:-1});
const Review = mongoose.models.StoreReview || mongoose.model('StoreReview',reviewSchema);

router.post('/reviews', require('../middleware/requestLimit')({limit:12}), async (req,res)=>{
  const {orderNumber,contact,index,stars,text,consent} = req.body || {};
  if (typeof orderNumber !== 'string' || typeof contact !== 'string' || !contact.trim() ||
      !Number.isInteger(index) || index<0 || !Number.isInteger(stars) || stars<1 || stars>5 ||
      consent!==true || typeof text!=='string' || text.trim().length<10 || text.length>600 ||
      /@|https?:|www\.|(?:\d[\s().+-]*){8}/i.test(text))
    return res.status(400).json({error:'Choose a rating and enter 10–600 characters without links or contact details. Confirm permission to publish.'});
  try {
    const order = await Order.findOne({orderNumber:orderNumber.trim().toUpperCase(),status:'delivered','payment.status':'paid'})
      .select('customer.email customer.phone items.name items.productId').lean();
    const item = order?.items[index];
    const input = contact.trim().toLowerCase();
    const digits = input.replace(/\D/g,'');
    const verified = order && (order.customer.email?.trim().toLowerCase()===input ||
      (/^[+()\d -]+$/.test(input) && digits.length>=10 && digits===order.customer.phone?.replace(/\D/g,'')));
    if (!verified || !item?.productId) return res.status(404).json({error:'Check your delivered order details.'});
    await Review.create({_id:String(order._id)+':'+item.productId,product:String(item.productId),
      name:item.name,stars,text:text.trim(),consentAt:new Date()});
    res.status(201).json({submitted:true});
  } catch (err) {
    if (err.code===11000) return res.status(409).json({error:'This purchase already has a review.'});
    res.status(503).json({error:'Review unavailable. Please try later.'});
  }
});
router.get('/reviews/product/:product',async(req,res)=>{
  if(!/^[a-f0-9]{24}$/i.test(req.params.product)) return res.status(400).json([]);
  try {
    const rows=await Review.find({product:req.params.product,state:'approved'})
      .select('text stars -_id').sort({createdAt:-1}).limit(20).lean();
    res.json(rows.map(({text,stars})=>({text,stars})));
  } catch { res.status(503).json([]); }
});
router.get('/reviews/admin',auth,async(req,res)=>{
  try {
    const state = req.query.state==='approved'?'approved':'pending';
    res.set('Cache-Control','no-store').json(await Review.find({state}).select('name stars text')
      .sort({createdAt:state==='approved'?-1:1}).skip(Math.min(100000,Math.max(0,parseInt(req.query.offset,10)||0))).limit(25).lean());
  } catch { res.status(503).json({error:'Could not load reviews.'}); }
});
router.patch('/reviews/admin/:id',auth,async(req,res)=>{
  const state = req.body?.state;
  if(!['approved','rejected'].includes(state)) return res.sendStatus(400);
  try {
    const result=await Review.updateOne({_id:req.params.id,state:state==='approved'?'pending':{$in:['pending','approved']}},{$set:{state}});
    res.sendStatus(result.matchedCount?204:404);
  } catch { res.sendStatus(503); }
});

// POST /api/orders/track  — public tracking (order number + email OR phone must match)
router.post('/track', async (req, res) => {
  try {
    const orderNumber = String(req.body.orderNumber || '').trim().toUpperCase();
    const contact     = String(req.body.contact || '').trim().toLowerCase();
    if (!orderNumber || !contact)
      return res.status(400).json({ error: 'Order number and email or phone are required.' });

    const order = await Order.findOne({ orderNumber })
      .select('orderNumber status payment.method payment.status trackingId courier items.productId items.name items.size items.qty customer.name customer.email customer.phone createdAt updatedAt')
      .lean();
    const digits = contact.replace(/\D/g, '');
    const verified = order && (
      order.customer.email.toLowerCase() === contact ||
      (digits.length >= 10 && order.customer.phone.replace(/\D/g, '').slice(-10) === digits.slice(-10))
    );
    // Same message for "no such order" and "wrong contact" so order numbers can't be probed
    if (!verified) return res.status(404).json({ error: 'No order found with those details. Please check and try again.' });

    const { getCourierTrackingUrl } = require('../services/email');
    const courierTrackingUrl = order.trackingId
      ? getCourierTrackingUrl(order.courier ?? 'Blue Dart', order.trackingId)
      : null;

    res.set('Cache-Control', 'no-store').json({
      orderNumber:       order.orderNumber,
      status:            order.status,
      ...(order.payment?.method === 'razorpay' ? { onlinePaymentStatus: order.payment.status } : {}),
      trackingId:        order.trackingId || null,
      courier:           order.courier    || 'Blue Dart',
      courierTrackingUrl,
      items:             order.items.map(i => ({ name: i.name, size: i.size, qty: i.qty,
        canReview: !!i.productId && order.status==='delivered' && order.payment?.status==='paid' })),
      customer:          { name: order.customer.name },
      createdAt:         order.createdAt,
      updatedAt:         order.updatedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN
// ─────────────────────────────────────────────────────────────────────────────

const validId = value => /^[a-f0-9]{24}$/i.test(value);
const statuses = Order.schema.path('status').enumValues;
const payments = Order.schema.path('payment.status').enumValues;

// Keep customer search terms out of URLs and proxy access logs.
async function listOrders(req, res) {
  const search = req.method === 'POST';
  const { page: rawPage, limit: rawLimit, status, payment, today, q } = (search ? req.body : req.query) || {};
  const page = Math.min(1000000, Math.max(1, parseInt(rawPage, 10) || 1));
  const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 20));
  const filter = {};
  if (today === '1') filter.createdAt = { $gte: indiaMidnight() };
  if (status && status !== 'all') {
    if (!statuses.includes(status)) return res.status(400).json({ error: 'Invalid order status' });
    filter.status = status;
  }
  if (payment && payment !== 'all') {
    if (!payments.includes(payment)) return res.status(400).json({ error: 'Invalid payment status' });
    filter['payment.status'] = payment;
  }
  if (search) {
    if (typeof q !== 'string' || !q.trim() || q.length > 80) {
      return res.status(400).json({ error: 'Enter up to 80 characters to search.' });
    }
    const term = q.trim().replace(/^#(?=SNR\d)/i, '');
    const pattern = new RegExp(term.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = ['orderNumber', 'customer.name', 'customer.phone', 'customer.email',
      'items.name', 'items.colour', 'items.size', 'trackingId'].map(field => ({ [field]: pattern }));
  }
  try {
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)
        .select(SUMMARY_FIELDS + ' customer.phone').maxTimeMS(5000).lean(),
      Order.countDocuments(filter).maxTimeMS(5000),
    ]);
    await enrichOrderImages(orders);
    res.json({ orders, total, page, pages: Math.ceil(total / limit) });
  } catch {
    res.status(500).json({ error: 'Could not load orders.' });
  }
}
router.get('/', auth, listOrders);
router.post('/admin/search', auth, listOrders);

router.get('/:id', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid order ID' });
  try {
    const order = await Order.findById(req.params.id).lean();
    if (!order) return res.status(404).json({ error: 'Order not found' });
    await enrichOrderImages([order], { includeFallbacks: true });
    res.json(order);
  } catch {
    res.status(500).json({ error: 'Could not load this order.' });
  }
});

// Keep fulfilment edits separate from payment confirmation.
router.patch('/:id', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid order ID' });
  const body = req.body || {};
  const { expectedUpdatedAt, status } = body;
  const limits = { status: 32, trackingId: 200, courier: 120, notes: 5000 };
  const update = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'expectedUpdatedAt') continue;
    if (!Object.hasOwn(limits, key) || typeof value !== 'string' || value.length > limits[key]) {
      return res.status(400).json({ error: 'Invalid order update.' });
    }
    update[key] = key === 'notes' ? value : value.trim();
  }
  if (!Object.keys(update).length || (status !== undefined && !statuses.includes(status)) ||
      update.courier === '' || (expectedUpdatedAt !== undefined &&
       (typeof expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(expectedUpdatedAt))))) {
    return res.status(400).json({ error: 'Check the order fields and try again.' });
  }
  try {
    const prev = await Order.findById(req.params.id).select('status payment.method payment.status updatedAt').lean();
    if (!prev) return res.status(404).json({ error: 'Order not found' });
    // Include the version the admin actually saw. Old clients still get a
    // compare-and-set on the read above, including the notification transition.
    const filter = { _id: req.params.id, status: prev.status,
      updatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : (prev.updatedAt ?? null) };
    const order = await Order.findOneAndUpdate(filter, { $set: update }, { returnDocument: 'after', runValidators: true });
    if (!order) return res.status(409).json({ error: 'Order changed. Reload before saving.' });
    if (order.status === 'cancelled' && prev.status !== order.status) notify('cancelled');
    if (order.payment?.status !== prev.payment?.status && ['paid','refunded'].includes(order.payment?.status)) notify(order.payment.status);
    if (status === 'shipped' && prev.status !== 'shipped' && order.trackingId) {
      sendShippingNotification(order).catch(console.error);
    }
    if (status === 'confirmed' && prev.status === 'pending' && prev.payment?.method === 'whatsapp') {
      sendOrderConfirmation(order).catch(console.error);
    }
    const result = order.toObject();
    await enrichOrderImages([result], { includeFallbacks: true });
    res.json(result);
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ error: 'Invalid order details.' });
    res.status(500).json({ error: 'Could not update this order.' });
  }
});

module.exports = router;

