'use strict';
// As the store owner: node refresh-invitation-store.cjs FRONTEND [--restore BACKUP]
// Only the backup path goes to stdout. A no-op returns an empty string.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const routes = ['/product/personalized-video-invitation', '/collection/digital-video-invitations'];
const prefix = '.invitation-store-';
const studio = '/invitations/index.html';
const directory = '/invitations/invitation-templates.html';
const links = '<p><a href="' + studio + '">Create a video invitation online</a> · ' +
  '<a href="' + directory + '">Browse invitation templates</a></p>';
const digest = data => createHash('sha256').update(data).digest('hex');

function patch(html, index) {
  const url = 'https://snera.in' + routes[index];
  assert(html.includes('rel="canonical" href="' + url + '"') && html.includes('<div id="root">'),
    'Unexpected storefront page at ' + routes[index]);
  const snapshots = [...html.matchAll(/<div id="seo-snapshot">[\s\S]*?<main>([\s\S]*?)<\/main>/g)];
  assert.equal(snapshots.length, 1, 'Missing or ambiguous storefront snapshot');
  const old = snapshots[0][1];
  assert(!/<script\b/i.test(old), 'Unexpected script in snapshot');
  // The normal storefront can deploy before the isolated invitation service.
  // Preserve its entire product snapshot when upgrading the catalogue link.
  let body = old.replace('href="' + studio + '#templates"', 'href="' + directory + '"');
  const linked = body.includes('href="' + studio + '"') && body.includes('href="' + directory + '"');
  if (index === 0) {
    let product;
    html = html.replace(/(<script data-prerender="1" type="application\/ld\+json">)([\s\S]*?)<\/script>/g,
      (block, opener, raw) => {
        const data = JSON.parse(raw);
        if (data['@type'] !== 'Product') return block;
        assert(!product && data.url === url, 'Unexpected Product schema');
        product = data;
        const offer = product.offers;
        assert(offer?.['@type'] === 'Offer' && offer.priceCurrency === 'INR' &&
          Number.isFinite(Number(offer.price)) && Number(offer.price) > 0, 'Missing product price');
        delete offer.shippingDetails;
        delete offer.hasMerchantReturnPolicy;
        delete offer.itemCondition;
        offer.availableDeliveryMethod = 'http://purl.org/goodrelations/v1#DeliveryModeDirectDownload';
        return opener + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>';
      });
    assert(product, 'Missing invitation Product schema');
    if (!linked) {
      const title = old.match(/^<article>(<h1>[^<]+<\/h1>)/);
      const price = old.match(/<strong>(₹[0-9,.]+)<\/strong>/);
      const image = old.match(/<div>(?:<img [^>]+>\s*)+<\/div>/);
      assert(title && price && image && old.includes('Digital Video Invitations'), 'Unrecognised product markup');
      assert.equal(Number(price[1].slice(1).replaceAll(',', '')), Number(product.offers.price), 'Product prices disagree');
      body = '<article>' + title[1] + '<p><strong>' + price[1] + '</strong> · HD MP4 download</p>' +
        '<p>Make a personalised invitation for a wedding, birthday, baby shower or another celebration. Add your event details, photos and music, then preview the video for free.</p>' +
        links + image[0] +
        '<h2>How do I get the finished invitation?</h2>' +
        '<p>Sign in and confirm the price in Invitation Studio before paying. After payment verification, SNERA prepares the video. Download the finished HD MP4 from <a href="/invitations/index.html#orders">My video orders</a> and share it on WhatsApp.</p>' +
        '<h2>Will I receive printed cards?</h2>' +
        '<p>This invitation is a digital download only. There are no shipping charges.</p>' +
        '<p><a href="/refund-policy">Refund policy</a></p></article>';
    }
    assert(!/\bUnisex\b|shipping policy|before shipping|instructions at checkout|business days|damaged, defective/i.test(body),
      'Unexpected physical product copy in digital snapshot');
  } else {
    assert(old.includes('href="' + routes[0] + '"'), 'Unexpected collection');
    if (!linked) {
      assert(old.includes('<h1>Digital Video Invitations</h1>'), 'Unrecognised collection markup');
      body = old.replace('</h1>', '</h1>' +
        '<p>Choose a wedding, engagement, birthday or baby shower design. Personalise and preview it for free, then pay for the finished HD MP4. Digital delivery only, with no shipping charges.</p>' + links)
        .replace('<p>Personalized digital invitation videos for every celebration.</p>', '')
        .replace('<h2>Digital Video Invitations products</h2>', '<h2>Video invitation pricing</h2>');
    }
  }
  return html.replace('<main>' + old + '</main>', () => '<main>' + body + '</main>')
    .replace('Enable JavaScript to select an option and place an order.',
      'Enable JavaScript to customise and preview your invitation.');
}

function read(file) {
  assert(fs.lstatSync(file).isFile(), 'Expected regular file ' + file);
  return fs.readFileSync(file, 'utf8');
}

function write({file, before, after}) {
  const temp = file + '.' + randomUUID();
  try {
    fs.writeFileSync(temp, after, {flag: 'wx', mode: 0o600});
    fs.chmodSync(temp, 0o644);
    assert(read(file) === before, 'Storefront changed concurrently at ' + file);
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, {force: true});
  }
}

function update(directory, restore) {
  const root = fs.realpathSync(directory);
  const parent = path.dirname(root);
  let manifest;
  if (restore) {
    restore = fs.realpathSync(restore);
    assert(path.dirname(restore) === parent && path.basename(restore).startsWith(prefix), 'Unexpected backup path');
    manifest = JSON.parse(read(path.join(restore, 'manifest.json')));
    assert.equal(manifest.root, root, 'Backup belongs to a different storefront');
  }
  const entries = routes.map((route, i) => {
    const file = root + route + '.html';
    assert.equal(fs.realpathSync(file), file, 'Refusing symlink in storefront path');
    const before = read(file);
    const name = path.basename(file);
    if (restore) {
      const after = read(path.join(restore, name));
      const hashes = manifest.files[name];
      assert(digest(after) === hashes.original, 'Corrupt backup of ' + name);
      assert(before === after || digest(before) === hashes.updated, 'Refusing to overwrite newer ' + name);
      return {name, file, before, after};
    }
    return {name, file, before, after: patch(before, i)};
  });
  const changes = entries.filter(entry => entry.before !== entry.after);
  if (!changes.length) return;
  if (!restore) {
    const backup = fs.mkdtempSync(path.join(parent, prefix));
    const files = {};
    for (const {name, before, after} of entries) {
      fs.writeFileSync(path.join(backup, name), before, {flag: 'wx', mode: 0o600});
      files[name] = {original: digest(before), updated: digest(after)};
    }
    fs.writeFileSync(path.join(backup, 'manifest.json'), JSON.stringify({root, files}), {flag: 'wx', mode: 0o600});
    console.log(backup);
  }
  const done = [];
  try {
    for (const entry of changes) {
      write(entry);
      done.push(entry);
    }
  } catch (error) {
    for (const {file, before, after} of done.reverse()) write({file, before: after, after: before});
    throw error;
  }
}

if (require.main === module) {
  assert(process.getuid() !== 0, 'Run as the store owner');
  const [root, flag, backup] = process.argv.slice(2);
  assert(process.argv.length === 3 || (process.argv.length === 5 && flag === '--restore' && backup),
    'Expected FRONTEND [--restore BACKUP]');
  update(root, backup);
}
module.exports = {patch, update};
