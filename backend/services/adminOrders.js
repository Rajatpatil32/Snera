'use strict';

// Read the existing ledgers in one query. Never copy kit credentials, create
// fulfilment records or infer a successful payment from a download click.
module.exports = function adminOrders(filter, fields, page, limit) {
  const projection = Object.fromEntries(fields.split(/\s+/).map(key => [key, 1]));
  function digital(coll, kit) {
    const state = kit ? '$status' : '$paymentStatus';
    const ref = kit ? '$reference' : { $concat: ['INV-', { $toString: '$_id' }] };
    const website = { $eq: ['$kind', 'website'] };
    const product = kit ? { $cond:[{ $eq:['$kit','gravity-v2'] }, 'Gravity Phone Holder V2 STL & 3MF', 'Hanuman Chalisa Mini Book STL & 3MF'] } :
      { $concat: [{ $cond: [website, 'Wedding website', 'Video invitation'] }, ' · ', { $ifNull: ['$templateName', 'Custom'] }] };
    return { $unionWith: { coll, pipeline: [
      ...(kit ? [] : [{ $match: { paymentStatus: { $nin: ['draft', 'requested', 'quoted'] } } }]),
      { $replaceRoot: { newRoot: {
        _id: ref, orderNumber: ref, createdAt: '$createdAt', paidAt: '$paidAt',
        kind: kit ? 'stl' : { $cond: [website, 'website', 'invitation'] },
        digitalState: state,
        total: { $divide: ['$amount', 100] },
        refundAmount: { $divide: [{ $ifNull: ['$refunded', 0] }, 100] },
        items: [{ name: product, qty: 1, size: kit ? '$licence' : 'Digital' }],
        status: { $switch: { branches: [
          { case: { $in: [state, ['paid', 'partial_refund', 'included']] }, then: 'confirmed' },
          { case: { $in: [state, ['refunded', 'failed']] }, then: 'cancelled' }
        ], default: 'pending' } },
        payment: {
          method: { $cond: [{ $eq: [state, 'included'] }, 'subscription', 'razorpay'] },
          razorpayOrderId: kit ? '$orderId' : '$gatewayOrderId',
          razorpayPaymentId: kit ? '$paymentId' : '$gatewayPaymentId',
          status: { $switch: { branches: [
            { case: { $eq: [state, 'partial_refund'] }, then: 'refunded' },
            { case: { $in: [state, ['paid', 'refunded', 'failed', 'included']] }, then: state }
          ], default: 'pending' } }
        }
      } } },
      { $match: filter }
    ] } };
  }
  return [
    { $match: filter }, { $project: projection },
    digital('stlorders', true), digital('invitation_orders', false),
    { $facet: {
      orders: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
      counts: [{ $count: 'total' }]
    } }
  ];
};
