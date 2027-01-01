const reminders = require('../services/checkoutReminders');
const { notify } = require('../services/adminAlerts');
const router  = require('express').Router();
const Order   = require('../models/Order');
const Receipt = require('../models/GrowthReceipt');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const { priceOrder, MAX_ITEMS } = require('../services/orderPricing');
const { checkoutAttribution } = require('../services/growthTracking');
const auth    = require('../middleware/auth');
const { sendOrderConfirmation, deliverTracking, sendTrackingTest } = require('../services/email');
const { getCourierTrackingUrl, planTracking } = require('../services/courierTracking');
const { randomUUID } = require('node:crypto');
const { createRazorpayOrder, verifyPaymentSignature, capturedPaymentState, paymentRetryState } = require('../services/payment');
const { enrichOrderImages } = require('../services/orderImages');
const paymentActivity = require('../services/paymentActivity');
const SUMMARY_FIELDS = [
  'orderNumber customer.name customer.email total payment.status payment.method payment.razorpayOrderId paymentDiagnostics status createdAt',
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

const RESUME_WINDOW = 7 * 24 * 60 * 60 * 1000;
const paymentLimit = require('../middleware/requestLimit')({limit:24});
function noStore(_req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}

router.post('/payment/activity', noStore, require('../middleware/requestLimit')({limit:120}), async (req,res) => {
  try {
    const accepted = await paymentActivity.record(Order,req.body?.token,req.body?.stage);
    return res.sendStatus(accepted ? 204 : 400);
  } catch { return res.sendStatus(503); }
});

function payable(order) {
  const amount = Math.round(order?.total * 100);
  const age = Date.now() - Number(order?.createdAt);
  return order?.status === 'pending' && order.payment?.method === 'razorpay' &&
    ['pending','failed'].includes(order.payment.status) && !order.payment.razorpayPaymentId &&
    order.orderNumber && Number.isFinite(order.total) && Number.isSafeInteger(amount) && amount > 0 &&
    age >= 0 && age < RESUME_WINDOW;
}

function matchesContact(customer, contact) {
  if (typeof contact !== 'string' || !contact.trim() || contact.length > 254) return false;
  const input = contact.trim().toLowerCase();
  if (customer?.email?.trim().toLowerCase() === input) return true;
  const phone = value => {
    if (typeof value !== 'string' || !/^[+()\d -]+$/.test(value)) return null;
    const match = value.replace(/[() -]/g, '').match(/^(?:\+?91|0)?([6-9]\d{9})$/);
    return match?.[1];
  };
  const number = phone(input);
  return !!number && phone(customer?.phone) === number;
}

const trackingFields = 'orderNumber status total payment.method payment.status payment.razorpayOrderId payment.razorpayPaymentId ' +
  'trackingId trackingUrl courier items.productId items.name items.size items.qty customer.name customer.email customer.phone createdAt updatedAt';
async function matchedOrder(orderNumber, contact) {
  if (typeof orderNumber !== 'string' || !orderNumber.trim() || orderNumber.length > 64 ||
      typeof contact !== 'string' || !contact.trim() || contact.length > 254) return null;
  const order = await Order.findOne({ orderNumber:orderNumber.trim().toUpperCase() }).select(trackingFields).lean();
  return order && matchesContact(order.customer, contact) ? order : null;
}

// Never return a provider order from a stale snapshot, including the losing
// side of a concurrent first checkout. A retry can only reuse the winner.
async function retryState(order) {
  if (order.payment?.status === 'paid') return 'paid';
  if (!payable(order) || !order.payment.razorpayOrderId) return 'review';
  const state = await paymentRetryState(order);
  if (state !== 'unpaid') return state;
  const current = await Order.findById(order._id);
  if (current?.payment?.status === 'paid') return 'paid';
  if (!payable(current) || current.total !== order.total || current.orderNumber !== order.orderNumber ||
      current.payment.razorpayOrderId !== order.payment.razorpayOrderId ||
      Number(current.updatedAt) !== Number(order.updatedAt) ||
      await Receipt.exists({orderId:order._id})) return 'review';
  return 'unpaid';
}

function paymentBlocked(res, state) {
  if (state === 'paid') return res.status(409).json({code:'PAYMENT_ALREADY_PAID',error:'Payment already recorded. Do not pay again.'});
  if (state === 'pending') return res.status(409).json({code:'PAYMENT_CAPTURE_PENDING',error:'Payment is being checked. Do not pay again.'});
  if (state === 'unavailable') return res.status(503).json({code:'PAYMENT_CHECK_UNAVAILABLE',error:'Cannot check payment now. Do not pay again.'});
  return res.status(409).json({code:'PAYMENT_REVIEW_REQUIRED',error:'Check this order with SNERA before paying.'});
}

async function reopen(order, res, resume = false) {
  if (!order) return res.status(404).json({error:'No order found with those details. Please check and try again.'});
  const state = await retryState(order);
  if (state !== 'unpaid') return paymentBlocked(res,state);
  return res.json({id:order.payment.razorpayOrderId, amount:Math.round(order.total * 100), currency:'INR',
    key:process.env.RAZORPAY_KEY_ID, diagnosticToken:paymentActivity.issue(order), ...(resume ? {orderId:String(order._id)} : {})});
}

router.post('/payment/resume', noStore, paymentLimit, async (req, res) => {
  try {
    const {orderNumber,contact} = req.body || {};
    return await reopen(await matchedOrder(orderNumber, contact), res, true);
  } catch { return paymentBlocked(res,'unavailable'); }
});

// POST /api/orders/payment/create
router.post('/payment/create', noStore, paymentLimit, async (req, res) => {
  try {
    const {orderId, receipt, contact} = req.body || {};
    // An order number alone is predictable. Older clients must also verify
    // the buyer and can only reopen an already attached provider order.
    if (orderId === undefined) return await reopen(await matchedOrder(receipt,contact),res);
    if (typeof orderId !== 'string' || !/^[a-f\d]{24}$/i.test(orderId)) return res.status(400).json({error:'Invalid order'});
    const order = await Order.findById(orderId);
    if (!order || (receipt !== undefined && receipt !== order.orderNumber)) return res.status(404).json({error:'Order not found'});
    if (order.payment?.status === 'paid') return paymentBlocked(res,'paid');
    if (!payable(order)) return paymentBlocked(res,'review');
    if (order.payment.razorpayOrderId) return await reopen(order,res);
    if (await Receipt.exists({orderId:order._id})) return paymentBlocked(res,'review');
    let rzpOrder;
    try { rzpOrder = await createRazorpayOrder(order.total, order.orderNumber); }
    catch {
      // No gateway reference has been given to this browser yet. The next
      // click goes through the same local order and checks for a race.
      return res.status(503).json({code:'PAYMENT_START_UNAVAILABLE',error:'Unable to open payment. Retry the same order.'});
    }
    if (typeof rzpOrder?.id !== 'string' || !/^order_[A-Za-z0-9]{1,64}$/.test(rzpOrder.id) ||
        rzpOrder.currency !== 'INR' || rzpOrder.amount !== Math.round(order.total * 100) ||
        (rzpOrder.receipt != null && rzpOrder.receipt !== order.orderNumber)) return paymentBlocked(res,'review');
    const saved = await Order.findOneAndUpdate({
      _id:order._id, total:order.total, status:'pending', orderNumber:order.orderNumber, updatedAt:order.updatedAt,
      'payment.method':'razorpay', 'payment.status':{$in:['pending','failed']},
      'payment.razorpayOrderId':{$in:[null,'']}, 'payment.razorpayPaymentId':{$in:[null,'']},
    }, { $set: { 'payment.razorpayOrderId': rzpOrder.id } }, { new: true });
    if (!saved) {
      const current = await Order.findById(order._id);
      if (!current || current.total !== order.total || current.orderNumber !== order.orderNumber) return paymentBlocked(res,'review');
      return await reopen(current,res);
    }
    await reminders.arm(saved).catch(reminders.warn);
    return res.json({ id:rzpOrder.id, amount:rzpOrder.amount, currency:'INR', key:process.env.RAZORPAY_KEY_ID, diagnosticToken:paymentActivity.issue(saved) });
  } catch { return paymentBlocked(res,'unavailable'); }
});

// A successful payment proof is sufficient to display confirmation. It must
// not expose the buyer, delivery address, item customisations or payment IDs.
function confirmedPayment(res, order) {
  const {orderNumber,status,payment} = order;
  return res.json({success:true,order:{orderNumber,status,payment:{method:payment.method,status:payment.status}}});
}

// POST /api/orders/payment/verify
router.post('/payment/verify', noStore, async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !orderId)
      return res.status(400).json({ error: 'All payment verification fields required' });

    if (typeof orderId !== 'string' || !/^[a-f\d]{24}$/i.test(orderId)) return res.status(400).json({ error: 'Invalid order' });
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
      return confirmedPayment(res,existing);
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
        return confirmedPayment(res,current);
      }
      return res.status(409).json({error:'Order state changed'});
    }
    await reminders.cancel(order.customer || {}).catch(reminders.warn);
    notify('paid');
    if (existing.status === 'pending') sendOrderConfirmation(order).catch(console.error);
    return confirmedPayment(res,order);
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
const Review = require('../models/StoreReview');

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
    const rows=await Review.find({state}).select('name author stars text')
      .sort({createdAt:state==='approved'?-1:1}).skip(Math.min(100000,Math.max(0,parseInt(req.query.offset,10)||0))).limit(25).lean();
    res.set('Cache-Control','no-store').json(rows.map(({author,...row})=>
      author ? {...row,name:row.name+' · '+author} : row));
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
router.post('/track', noStore, paymentLimit, async (req, res) => {
  try {
    const {orderNumber,contact} = req.body || {};
    const order = await matchedOrder(orderNumber, contact);
    if (!order) return res.status(404).json({ error: 'No order found with those details. Please check and try again.' });
    // Tracking remains available even if the provider check is inconclusive.
    const canResume = await retryState(order).catch(() => 'unavailable') === 'unpaid';
    const courierTrackingUrl = getCourierTrackingUrl(order.courier, order.trackingId, order.trackingUrl);

    res.set('Cache-Control', 'no-store').json({
      orderNumber:       order.orderNumber,
      status:            order.status,
      ...(canResume ? {resumeAmount:Math.round(order.total * 100)} : {}),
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
    res.status(503).json({ error:'Order tracking temporarily unavailable.' });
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
      'items.name', 'items.colour', 'items.size', 'trackingId', 'payment.razorpayOrderId', 'payment.razorpayPaymentId'].map(field => ({ [field]: pattern }));
  }
  try {
    const pipeline = require('../services/adminOrders')(filter, SUMMARY_FIELDS + ' customer.phone', page, limit);
    const [{ orders, counts }] = await Order.aggregate(pipeline).option({ maxTimeMS: 5000 });
    const total = counts[0]?.total || 0;
    await enrichOrderImages(orders.filter(order => !order.kind));
    res.set('Cache-Control', 'private, no-store');
    res.json({ orders, total, page, pages: Math.ceil(total / limit) });
  } catch {
    res.status(500).json({ error: 'Could not load orders.' });
  }
}
router.get('/', auth, listOrders);
router.post('/admin/search', auth, listOrders);

router.post('/admin/tracking-email-test', noStore, auth, require('../middleware/requestLimit')({limit:2}), async (req, res) => {
  if (req.body?.sendTest !== true || Object.keys(req.body).length !== 1) {
    return res.status(400).json({ error: 'Only the fixed store test is available.' });
  }
  const receipt = await sendTrackingTest().catch(() => ({ accepted: false, issue: 'unknown' }));
  res.status(receipt.accepted ? 200 : 502).json(receipt);
});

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
  const { expectedUpdatedAt, status, retryTrackingEmail } = body;
  if (retryTrackingEmail !== undefined && (retryTrackingEmail !== true || !expectedUpdatedAt ||
      Object.keys(body).some(k => !['expectedUpdatedAt', 'retryTrackingEmail'].includes(k)))) {
    return res.status(400).json({ error: 'Retry tracking separately from order changes.' });
  }
  const limits = { status: 32, trackingId: 200, trackingUrl: 2048, courier: 120, notes: 5000 };
  const update = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'expectedUpdatedAt' || key === 'retryTrackingEmail') continue;
    if (!Object.hasOwn(limits, key) || typeof value !== 'string' || value.length > limits[key]) {
      return res.status(400).json({ error: 'Invalid order update.' });
    }
    update[key] = key === 'notes' ? value : value.trim();
  }
  if ((!Object.keys(update).length && !retryTrackingEmail) || (status !== undefined && !statuses.includes(status)) ||
      update.courier === '' || /[\r\n]/.test((update.courier || '') + (update.trackingId || '')) || (expectedUpdatedAt !== undefined &&
       (typeof expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(expectedUpdatedAt))))) {
    return res.status(400).json({ error: 'Check the order fields and try again.' });
  }
  try {
    const prev = await Order.findById(req.params.id).select('status payment.method payment.status updatedAt trackingId trackingUrl courier trackingEmailStatus').lean();
    if (!prev) return res.status(404).json({ error: 'Order not found' });
    const plan = planTracking(prev, update, retryTrackingEmail);
    if (plan.error) return res.status(400).json({ error: plan.error });
    // Include the version the admin actually saw. Old clients still get a
    // compare-and-set on the read above, including the notification transition.
    const filter = { _id: req.params.id, status: prev.status,
      updatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : (prev.updatedAt ?? null) };
    const write = { $set: update };
    if (plan.send) {
      // Only the admin write that wins the compare-and-set may submit mail.
      filter.trackingEmailStatus = prev.trackingEmailStatus ?? null;
      update.trackingEmailAttempt = randomUUID();
      update.trackingEmailStatus = 'sending';
      update.trackingEmailAt = new Date();
      write.$unset = { trackingEmailProvider: 1, trackingEmailIssue: 1 };
    } else if (plan.clear) {
      write.$unset = { trackingEmailStatus: 1, trackingEmailAttempt: 1, trackingEmailAt: 1, trackingEmailProvider: 1, trackingEmailIssue: 1 };
    }
    const order = await Order.findOneAndUpdate(filter, write, { returnDocument: 'after', runValidators: true });
    if (!order) return res.status(409).json({ error: 'Order changed. Reload before saving.' });
    if (order.status === 'cancelled' && prev.status !== order.status) notify('cancelled');
    if (order.payment?.status !== prev.payment?.status && ['paid','refunded'].includes(order.payment?.status)) notify(order.payment.status);
    if (status === 'confirmed' && prev.status === 'pending' && prev.payment?.method === 'whatsapp') {
      sendOrderConfirmation(order).catch(console.error);
    }
    const result = order.toObject();
    delete result.trackingEmailAttempt;
    if (plan.send) {
      const receipt = await deliverTracking(order).catch(() => ({ accepted: false, issue: 'unknown' }));
      const outcome = { trackingEmailStatus: receipt.accepted ? 'sent' : 'unconfirmed' };
      if (receipt.provider) outcome.trackingEmailProvider = receipt.provider;
      if (receipt.issue) outcome.trackingEmailIssue = receipt.issue;
      Object.assign(result, outcome);
      // A later tracking correction can finish first. Never overwrite its result.
      await Order.updateOne(
        { _id: order._id, trackingEmailAttempt: update.trackingEmailAttempt },
        { $set: outcome, $unset: { trackingEmailAttempt: 1 } },
        { timestamps: false }
      ).catch(() => console.warn('Tracking email status could not be recorded'));
    }
    await enrichOrderImages([result], { includeFallbacks: true });
    res.json(result);
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ error: 'Invalid order details.' });
    res.status(500).json({ error: 'Could not update this order.' });
  }
});

module.exports = router;
