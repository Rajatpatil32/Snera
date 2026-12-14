const router  = require('express').Router();
const Order   = require('../models/Order');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const { priceOrder } = require('../services/orderPricing');
const auth    = require('../middleware/auth');
const { sendOrderConfirmation, sendShippingNotification } = require('../services/email');
const { createRazorpayOrder, verifyPaymentSignature }     = require('../services/payment');

// ─────────────────────────────────────────────────────────────────────────────
// PAYMENT ROUTES  (must be BEFORE /:id to avoid param conflict)
// ─────────────────────────────────────────────────────────────────────────────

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
    if (order.payment?.status === 'paid') return res.status(400).json({ error: 'This order is already paid' });
    if (!(order.total > 0)) return res.status(400).json({ error: 'Order total is invalid' });

    if(order.payment?.method !== 'razorpay' || order.status === 'cancelled' || order.payment?.status === 'refunded') return res.status(400).json({error:'Order is not payable'});
    if(order.payment?.razorpayOrderId) return res.json({id:order.payment.razorpayOrderId,amount:Math.round(order.total*100),currency:'INR',key:process.env.RAZORPAY_KEY_ID});
    const rzpOrder = await createRazorpayOrder(Number(order.total), order.orderNumber);
    // Remember which Razorpay order belongs to which SNERA order, so a payment for one order can never
    // be used to mark a different (more expensive) order as paid.
    const saved=await Order.findOneAndUpdate({_id:order._id,'payment.razorpayOrderId':{$in:[null,'']},'payment.status':{$in:['pending','failed']},status:{$ne:'cancelled'}},{$set:{'payment.razorpayOrderId':rzpOrder.id}},{new:true});
    if(!saved){const current=await Order.findById(order._id);if(current?.payment?.razorpayOrderId && ['pending','failed'].includes(current.payment.status) && current.status!=='cancelled')return res.json({id:current.payment.razorpayOrderId,amount:Math.round(current.total*100),currency:'INR',key:process.env.RAZORPAY_KEY_ID});return res.status(409).json({error:'Order state changed'});}
    res.json({
      id:       rzpOrder.id,
      amount:   rzpOrder.amount,
      currency: rzpOrder.currency,
      key:      process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error('Razorpay create error:', err.message);
    res.status(500).json({ error: err.message });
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

    if (existing.payment?.status === 'paid') {
      if(existing.payment.razorpayPaymentId !== razorpayPaymentId) return res.status(409).json({error:'Payment mismatch'});
      return res.json({success:true,order:existing});
    }
    const order = await Order.findOneAndUpdate(
      {_id:orderId,'payment.status':{$in:['pending','failed']},'payment.razorpayOrderId':razorpayOrderId,status:{$ne:'cancelled'}},
      {
        status:                      'confirmed',
        'payment.status':            'paid',
        'payment.razorpayOrderId':   razorpayOrderId,
        'payment.razorpayPaymentId': razorpayPaymentId,
      },
      { new: true }
    );

    if (!order) {
      const current=await Order.findById(orderId);
      if(current?.payment?.status==='paid' && current.payment.razorpayPaymentId===razorpayPaymentId) return res.json({success:true,order:current});
      return res.status(409).json({error:'Order state changed'});
    }
    sendOrderConfirmation(order).catch(console.error);
    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// STATS  (before /:id)
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/orders/stats/summary  — admin dashboard
router.get('/stats/summary', auth, async (req, res) => {
  try {
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);

    const [
      totalOrders, pendingOrders, shippedOrders,
      deliveredOrders, cancelledOrders,
      revenueAgg, todayOrders, recentOrders,
    ] = await Promise.all([
      Order.countDocuments({}),
      Order.countDocuments({ status: 'pending' }),
      Order.countDocuments({ status: 'shipped' }),
      Order.countDocuments({ status: 'delivered' }),
      Order.countDocuments({ status: 'cancelled' }),
      Order.aggregate([
        { $match: { 'payment.status': 'paid' } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      Order.countDocuments({ createdAt: { $gte: todayStart } }),
      Order.find({}).sort({ createdAt: -1 }).limit(5),
    ]);

    res.json({
      totalOrders, pendingOrders, shippedOrders,
      deliveredOrders, cancelledOrders,
      totalRevenue: revenueAgg[0]?.total || 0,
      todayOrders,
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
    if (!items?.length)
      return res.status(400).json({ error: 'Order must have at least one item' });

    // Prices, shipping and the total are computed HERE from the database — whatever the browser sent is ignored.
    const rawItems = Array.isArray(items) ? items.slice(0, 100) : [];
    const ids = [...new Set(rawItems.map(i => String(i?.productId || '')).filter(id => /^[a-f\d]{24}$/i.test(id)))];
    const products = ids.length ? await Product.find({ _id: { $in: ids } }).lean() : [];
    const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
    const collections = categories.length ? await Collection.find({ name: { $in: categories }, isActive: true }).select('name group').lean() : [];
    const priced = priceOrder({ items: rawItems, products, collections, clientTotal });
    if (!priced.ok) return res.status(400).json({ error: priced.errors[0], errors: priced.errors });

    const method = payment?.method || 'razorpay';

    // COD can be toggled off from backend/.env (COD_ENABLED) without a redeploy —
    // reject here too in case a stale frontend still shows the option.
    if (method === 'cod' && String(process.env.COD_ENABLED).toLowerCase() !== 'true')
      return res.status(400).json({ error: 'Cash on Delivery is currently unavailable. Please choose another payment method.' });

    const order  = await Order.create({
      customer, address,
      items:       priced.items,
      subtotal:    priced.subtotal,
      shippingFee: priced.shippingFee,
      total:       priced.total,
      payment:     { method, status: 'pending' },
      // cod = confirmed immediately (pay on delivery)
      // whatsapp = pending until admin confirms payment received on WhatsApp
      // razorpay = pending until Razorpay verify callback
      status: method === 'cod' ? 'confirmed' : 'pending',
    });


    // Only COD gets confirmation email immediately
    // WhatsApp → admin manually confirms → email sent from admin panel
    // Razorpay → email sent after payment/verify succeeds
    if (method === 'cod') {
      await sendOrderConfirmation(order);
    }

    res.status(201).json({ success: true, order, priceAdjusted: priced.priceAdjusted });
  } catch (err) {
    res.status(400).json({ error: err.message }); 
    
  }
});

// POST /api/orders/track  — public tracking (order number + email OR phone must match)
router.post('/track', async (req, res) => {
  try {
    const orderNumber = String(req.body.orderNumber || '').trim().toUpperCase();
    const contact     = String(req.body.contact || '').trim().toLowerCase();
    if (!orderNumber || !contact)
      return res.status(400).json({ error: 'Order number and email or phone are required.' });

    const order  = await Order.findOne({ orderNumber });
    const digits = contact.replace(/\D/g, '');
    const verified = order && (
      order.customer.email.toLowerCase() === contact ||
      (digits.length >= 10 && order.customer.phone.replace(/\D/g, '').slice(-10) === digits.slice(-10))
    );
    // Same message for "no such order" and "wrong contact" so order numbers can't be probed
    if (!verified) return res.status(404).json({ error: 'No order found with those details. Please check and try again.' });

    const { getCourierTrackingUrl } = require('../services/email');
    const courierTrackingUrl = order.trackingId
      ? getCourierTrackingUrl(order.courier, order.trackingId)
      : null;

    res.json({
      orderNumber:       order.orderNumber,
      status:            order.status,
      trackingId:        order.trackingId || null,
      courier:           order.courier    || 'Blue Dart',
      courierTrackingUrl,
      items:             order.items.map(i => ({ name: i.name, size: i.size, qty: i.qty })),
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

// GET /api/orders  — admin list
router.get('/', auth, async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      Order.countDocuments(filter),
    ]);
    res.json({ orders, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders/:id  — admin single
router.get('/:id', auth, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/orders/:id  — admin update (status, tracking, courier)
router.patch('/:id', auth, async (req, res) => {
  try {
    const { status, trackingId, courier, notes, payment } = req.body;
    const update = {};
    if (status)     update.status     = status;
    if (trackingId) update.trackingId = trackingId;
    if (courier)    update.courier    = courier;
    if (notes !== undefined) update.notes = notes;
    if (payment)    update.payment    = payment;

    
    const prevOrder = await Order.findById(req.params.id);
    if (!prevOrder) return res.status(404).json({ error: 'Order not found' });

    const order = await Order.findByIdAndUpdate(req.params.id, update, { new: true });

    // Fire shipping email when status → 'shipped' for the first time with an AWB
    const becomesShipped  = status === 'shipped'   && prevOrder.status !== 'shipped';
    // Send confirmation email when admin confirms a WhatsApp order (payment received)
    const becomesConfirmed = status === 'confirmed' && prevOrder.status === 'pending'
                             && prevOrder.payment?.method === 'whatsapp';

    const awb = update.trackingId || order.trackingId;
    if (becomesShipped && awb)   sendShippingNotification(order).catch(console.error);
    if (becomesConfirmed)        sendOrderConfirmation(order).catch(console.error);

    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;