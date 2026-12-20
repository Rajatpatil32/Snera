// Keep these public-policy values in sync with the checkout and backend SEO
// defaults. The regression test compares this rendered schema with the server.
module.exports = function packSchema(pack) {
  const origin = 'https://snera.in';
  const url = origin + pack.path;
  return {
    '@context': 'https://schema.org', '@type': 'Product', name: pack.name,
    description: pack.description, image: pack.images, url,
    brand: { '@type': 'Brand', name: 'SNERA' },
    offers: Object.entries(pack.prices).map(([n, price]) => ({
      '@type': 'Offer', url, priceCurrency: 'INR', price,
      availability: 'https://schema.org/InStock',
      seller: { '@id': origin + '/#organization' },
      itemCondition: 'https://schema.org/NewCondition',
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: price >= 999 ? 0 : 99, currency: 'INR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 5, maxValue: 7, unitCode: 'DAY' },
        },
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy', applicableCountry: 'IN',
        merchantReturnLink: origin + '/refund-policy',
        returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
      },
      name: 'Pack of ' + n,
    })),
  };
};
