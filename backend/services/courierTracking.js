'use strict';

// ─── Courier tracking URL builder ─────────────────────────────────────────────
function automaticLink(courier, awb) {
  if (!awb) return null;
  const code = encodeURIComponent(awb);
  const c = (courier || 'Blue Dart').toLowerCase();
  if (c.includes('blue dart') || c.includes('bluedart'))
    return `https://www.bluedart.com/web/guest/trackdartresultthirdparty?trackFor=0&trackNo=${code}`;
  if (c.includes('delhivery'))
    return `https://www.delhivery.com/track/package/${code}`;
  if (c.includes('dtdc'))
    return `https://www.dtdc.in/tracking.asp?cno=${code}`;
  if (c.includes('ekart'))
    return `https://ekartlogistics.com/shipmenttrack/${code}`;
  if (c.includes('india post') || c.includes('indiapost'))
    return `https://www.indiapost.gov.in/vas/pages/trackconsignment.aspx?consignmentno=${code}`;
  if (c.includes('xpressbees'))
    return `https://www.xpressbees.com/shipment/tracking/?awb=${code}`;
  if (c.includes('shadowfax'))
    return `https://tracker.shadowfax.in/track?order_id=${code}`;
  return null;
}

// The admin can paste the carrier's exact link. Never turn SNERA email or
// Track Order into a link to an unrelated site. Don't fetch a submitted URL.
function courierLink(courier, value) {
  if (!value || typeof value !== 'string' || /[\s\\]/.test(value)) return null;
  const sample = automaticLink(courier, 'check');
  if (!sample) return null;
  try {
    const url = new URL(value);
    const domain = address => address.hostname.replace(/^www\./, '');
    const expected = domain(new URL(sample));
    const match = domain(url) === expected || (expected === 'dtdc.in' && domain(url) === 'dtdc.com');
    if (!match || url.protocol !== 'https:' || url.port || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

function getCourierTrackingUrl(courier, awb, trackingUrl) {
  if (!awb?.trim()) return null;
  return courierLink(courier, trackingUrl) || automaticLink(courier, awb.trim());
}

// Run before the version-checked write, so an invalid link cannot save half an edit.
function planTracking(previous, changes, retry) {
  const oldID = previous.trackingId?.trim() || '';
  const id = changes.trackingId ?? oldID;
  const oldCourier = previous.courier || 'Blue Dart';
  const courier = changes.courier ?? oldCourier;
  const status = changes.status ?? previous.status;
  const oldURL = previous.trackingUrl || '';
  const differentParcel = (oldID && oldID !== id) || courier !== oldCourier;
  if (differentParcel && oldURL && (!changes.trackingUrl || changes.trackingUrl === oldURL)) {
    changes.trackingUrl = '';
  }
  if (changes.trackingUrl) {
    const url = courierLink(courier, changes.trackingUrl);
    if (!url) return { error: 'Use an HTTPS tracking link from the selected courier or leave it blank for automatic tracking.' };
    changes.trackingUrl = url;
  }
  const before = getCourierTrackingUrl(oldCourier, oldID, oldURL);
  const after = getCourierTrackingUrl(courier, id, changes.trackingUrl ?? oldURL);
  // A first pasted link may equal the generated URL on older orders with
  // tracking already saved. It still needs a first notification.
  const firstLink = !previous.trackingEmailStatus && !oldURL && Boolean(changes.trackingUrl);
  const changed = id !== oldID || after !== before || firstLink;
  const firstDispatch = status === 'shipped' && previous.status !== 'shipped' && !previous.trackingEmailStatus;
  const eligible = after && !['cancelled', 'delivered'].includes(status);
  if (retry && (!eligible || (previous.trackingEmailStatus && previous.trackingEmailStatus !== 'unconfirmed'))) {
    return { error: 'Reload this order to check its current tracking email status.' };
  }
  if (id && !after && (changed || firstDispatch || changes.courier)) {
    return { error: 'Select a supported courier to generate the tracking link.' };
  }
  return { send: Boolean(eligible && (changed || firstDispatch || retry)), clear: changed && !eligible };
}

module.exports = { getCourierTrackingUrl, planTracking };
