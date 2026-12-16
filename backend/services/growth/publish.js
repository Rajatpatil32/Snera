'use strict';

const timers = require('node:timers/promises');
const { createHash } = require('node:crypto');
const { promises: fs, constants } = require('node:fs');
const path = require('node:path');
const runtime = require('../runtime');
const { Task } = require('../../models/Growth');
const Product = require('../../models/Product');
const { clean, getImages, getVariants } = require('../seo');
const { esc } = require('../seoRender');

const digits = value => typeof value === 'string' && /^[1-9]\d{4,30}$/.test(value);
const productId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
const jpeg = /^https:\/\/cdn\.snera\.in\/images\/[\w-][\w.()+-]{0,245}\.jpe?g$/i;
const convertible = /^https:\/\/cdn\.snera\.in\/images\/([\w-][\w.()+-]{0,245}\.(?:webp|png))$/i;
const uploads = '/var/www/snera/uploads/images';
const localEnabled = () => runtime.isVps && process.platform === 'linux' &&
  process.env.GROWTH_INSTAGRAM_CONVERT_LOCAL === 'true' &&
  /^https:\/\/cdn\.snera\.in\/images\/?$/.test(process.env.CDN_BASE_URL);
const productLink = /^https:\/\/snera\.in\/product\/([a-z0-9-]+)(?:\?[\w.=&%+-]+)?$/i;
const hook = /^https:\/\/(?:(?:api\.)?snera\.in\/hooks\/rebuild|api\.netlify\.com\/build_hooks|api\.vercel\.com\/v1\/integrations\/deploy\/[\w-]+)\/[\w-]{16,256}$/;

function readiness() {
  const env = process.env;
  return {
    instagram: env.GROWTH_INSTAGRAM_ENABLED === 'true' && digits(env.GROWTH_INSTAGRAM_ID)
      && /^v\d{2}\.0$/.test(env.GROWTH_INSTAGRAM_VERSION) && !!env.GROWTH_INSTAGRAM_TOKEN?.trim(),
    seo: env.GROWTH_SEO_ENABLED === 'true' && hook.test(env.GROWTH_REBUILD_HOOK_URL),
  };
}

function mode(kind, payload) {
  if (!productId(payload?.productId)) return 'manual';
  const available = readiness();
  if (kind === 'seo' && available.seo && typeof payload.slug === 'string' &&
      /^[a-z0-9][a-z0-9-]{0,199}$/i.test(payload.slug) &&
      typeof payload.expectedUpdatedAt === 'string' && Number.isFinite(Date.parse(payload.expectedUpdatedAt)) &&
      [payload.title, payload.description].every(s => typeof s === 'string' && s && s === clean(s) && !/[<>]/.test(s)) &&
      payload.title.length <= 70 && payload.description.length <= 160) return 'seo';
  if (kind === 'social' && available.instagram && payload.channel === 'instagram' &&
      typeof payload.imageUrl === 'string' && !payload.imageUrl.includes('..') &&
      (jpeg.test(payload.imageUrl) || (localEnabled() && convertible.test(payload.imageUrl))) &&
      typeof payload.caption === 'string' && payload.caption.trim() && payload.caption.length <= 2200 &&
      typeof payload.link === 'string' && productLink.test(payload.link) && payload.caption.includes(payload.link)) {
    return 'instagram';
  }
  return 'manual';
}

function failure(publicMessage, uncertain = false) {
  return Object.assign(new Error(publicMessage), { publicMessage, uncertain });
}

// These are exact server-owned URLs, never URLs chosen by generated copy.
// No redirects, including when exchanging an Instagram credential.
function request(url, options = {}, ms = 7000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms), redirect: 'error' });
}

async function read(response, maxBytes) {
  if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw failure('The public file is missing or exceeds the size limit.');
  }
  let size = 0;
  const parts = [];
  for await (const part of response.body) {
    size += part.length;
    if (size > maxBytes) throw failure('The public file exceeds the size limit.');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

// A second claim at the action boundary persists recovery information before
// any public mutation. Do not resume a half-executed task automatically.
async function reserve(task, rollback) {
  const result = await Task.updateOne({
    _id: task._id, status: 'running', mode: task.mode, target: task.target,
    approvalHash: task.approvalHash, expiresAt: { $gt: new Date() }, rollback: { $exists: false },
  }, { $set: { rollback } });
  if (result.modifiedCount !== 1) throw failure('Approval changed or execution already started. Check task history.');
}

async function checkPhoto(imageUrl, expectedBytes) {
  const response = await request(imageUrl);
  if (response.headers.get('content-type')?.split(';')[0].toLowerCase() !== 'image/jpeg') {
    await response.body?.cancel();
    throw failure('The approved photo is not a public JPEG.');
  }
  const bytes = await read(response, 8 * 1024 * 1024);
  if (expectedBytes && !bytes.equals(expectedBytes)) throw failure('The public JPEG differs from the approved conversion.');
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw failure('Invalid JPEG.');
  const info = await require('sharp')(bytes, { limitInputPixels: 40000000 }).metadata();
  const ratio = info.orientation >= 5 ? info.height / info.width : info.width / info.height;
  if (info.format !== 'jpeg' || !(ratio >= 0.8 && ratio <= 1.91)) {
    throw failure('Use a JPEG with an aspect ratio between 4:5 and 1.91:1.');
  }
}

// Only the VPS's fixed shared uploads directory is eligible. Pin it by
// descriptor, then open one flat filename without following a symlink.
async function renderJPEG(filePath) {
  const file = await fs.open(filePath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let bytes;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.size < 12 || stat.size > 8 * 1024 * 1024) {
      throw failure('The original must be a regular image up to 8 MB.');
    }
    bytes = Buffer.alloc(stat.size);
    const { bytesRead } = await file.read(bytes, 0, stat.size, 0);
    if (bytesRead !== stat.size) throw failure('The image changed while preparing the post.');
  } finally { await file.close(); }
  const webp = /\.webp$/i.test(filePath);
  const header = webp ? bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP'
    : bytes.toString('hex', 0, 8) === '89504e470d0a1a0a';
  if (!header) throw failure('The original format does not match its filename.');
  const image = require('sharp')(bytes, { limitInputPixels: 25000000, failOn: 'error' });
  const info = await image.metadata();
  if (info.format !== (webp ? 'webp' : 'png') || info.pages > 1) {
    throw failure('Only single-frame WebP and PNG photos can be converted.');
  }
  return image.rotate().resize(1080, 1080, { fit: 'contain', background: 'white' })
    .flatten({ background: 'white' }).jpeg({ quality: 90 }).toBuffer();
}

async function withPhoto(task, prepare) {
  const { imageUrl } = task.payload;
  const instagramId = task.target;
  if (jpeg.test(imageUrl)) {
    await checkPhoto(imageUrl);
    await reserve(task, { instagramId });
    return prepare(imageUrl);
  }
  if (!localEnabled() || await fs.realpath(path.resolve(__dirname, '../../uploads')) !== uploads ||
      await fs.realpath(uploads) !== uploads) throw failure('Verify the shared upload directory.');
  const dir = await fs.open(uploads, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    const base = '/proc/self/fd/' + dir.fd + '/';
    const bytes = await renderJPEG(base + convertible.exec(imageUrl)[1]);
    const hash = createHash('sha256').update(String(task._id)).update(task.approvalHash).update(bytes).digest('hex');
    const temporary = 'snera_ig_' + hash.slice(0, 40) + '.jpg';
    await reserve(task, { instagramId, temporary });
    const dest = base + temporary;
    const file = await fs.open(dest, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644);
    try {
      await file.writeFile(bytes);
      const publicUrl = 'https://cdn.snera.in/images/' + temporary;
      await checkPhoto(publicUrl, bytes);
      return await prepare(publicUrl);
    } finally {
      // Remove only our own inode, after the container finishes or on error.
      // A conflicting pre-existing file was never opened and is never removed.
      try {
        const [created, current] = await Promise.all([file.stat(), fs.lstat(dest)]);
        if (current.ino !== created.ino || current.dev !== created.dev || !current.isFile()) {
          throw failure('Temporary file changed. Inspect the upload directory.');
        }
        await fs.unlink(dest);
      } finally { await file.close(); }
    }
  } finally { await dir.close(); }
}

async function instagram(task) {
  const { productId, imageUrl, caption, link } = task.payload;
  const { GROWTH_INSTAGRAM_ID: user, GROWTH_INSTAGRAM_VERSION: version, GROWTH_INSTAGRAM_TOKEN: token } = process.env;
  if (task.target !== user) throw failure('The Instagram destination changed. Review again.');
  const product = await Product.findOne({ _id: productId, slug: productLink.exec(link)[1], isActive: true })
    .select('name price sizes sizePricing soldSizes images colorGroups designMode designColors').lean();
  if (!product || !getImages(product).some(i => i.url === imageUrl) ||
      !getVariants(product).some(v => v.inStock && v.price > 0)) {
    throw failure('The product or its approved photo is no longer available.');
  }

  async function graph(path, data) {
    const response = await request('https://graph.instagram.com/' + version + '/' + path, {
      headers: { Authorization: 'Bearer ' + token },
      ...(data ? { method: 'POST', body: new URLSearchParams(data) } : {}),
    }, 10000);
    return JSON.parse((await read(response, 65536)).toString());
  }
  // FINISHED confirms Instagram consumed the image. Remove any temporary
  // conversion before publishing so a cleanup error can never cause a repost.
  const container = await withPhoto(task, async photo => {
    const created = await graph(user + '/media', { image_url: photo, caption });
    if (!digits(created.id)) throw failure('Instagram did not accept the image. Nothing was published.');
    const status = () => graph(created.id + '?fields=status_code');
    let check = await status();
    if (check.status_code === 'IN_PROGRESS') {
      await timers.setTimeout(60000);
      check = await status();
    }
    if (check.status_code !== 'FINISHED') throw failure('Instagram did not finish preparing the image. Nothing was published.');
    return created;
  });
  const ready = await Task.updateOne({
    _id: task._id, status: 'running', target: user, approvalHash: task.approvalHash,
    expiresAt: { $gt: new Date() }, 'rollback.instagramId': user, 'rollback.containerId': { $exists: false },
  }, { $set: { 'rollback.containerId': container.id } });
  if (ready.modifiedCount !== 1) throw failure('Instagram approval expired or changed. No post published.');
  try {
    const published = await graph(user + '/media_publish', { creation_id: container.id });
    if (!digits(published.id)) throw failure('Missing media ID.');
    return { message: 'Instagram confirmed publication of the approved photo and caption.', mediaId: published.id };
  } catch {
    throw failure('Instagram publication could not be confirmed. Check the account before posting again.', true);
  }
}

async function verifyPage(url, title, description) {
  // Match the actual product template. Ignore escaped text inside body scripts
  // and require the public page to advertise itself as canonical.
  const response = await request(url, { headers: { 'Cache-Control': 'no-cache' } }, 5000);
  const html = (await read(response, 1500000)).toString();
  const head = /<head(?:\s[^>]*)?>([\s\S]*?)<\/head>/i.exec(html)?.[1]?.replace(/ data-prerender="1"/g, '');
  return !!head && head.includes('<title>' + esc(title) + '</title>') &&
    head.includes('<meta name="description" content="' + esc(description) + '"') &&
    head.includes('<link rel="canonical" href="' + url + '"');
}

async function metadata(task) {
  const { productId, slug, expectedUpdatedAt, title, description } = task.payload;
  const rebuild = process.env.GROWTH_REBUILD_HOOK_URL;
  if (task.target !== productId) throw failure('This product was not approved.');
  const filter = { _id: productId, slug, isActive: true, 'seo.noIndex': { $ne: true }, updatedAt: new Date(expectedUpdatedAt) };
  const product = await Product.findOne(filter).select('seo.metaTitle seo.metaDescription').lean();
  if (!product) throw failure('Product changed. Review the latest product before applying SEO edits.');
  await reserve(task, { productId, slug, expectedUpdatedAt, previous: {
    metaTitle: product.seo?.metaTitle ?? null, metaDescription: product.seo?.metaDescription ?? null,
  } });
  let write;
  try {
    write = await Product.updateOne(filter, { $set: {
      'seo.metaTitle': title, 'seo.metaDescription': description,
    } }, { runValidators: true });
  } catch {
    throw failure('Could not confirm the database update. Check the product and saved previous values.', true);
  }
  if (write.matchedCount !== 1) throw failure('Product changed before the update. No SEO edits applied.');

  const url = 'https://snera.in/product/' + slug;
  try {
    const response = await request(rebuild, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'approved-product-metadata', taskId: String(task._id) }),
    }, 12000);
    await response.body?.cancel();
    if (response.ok) {
      for (const delay of [0, 10000, 20000, 25000]) {
        if (delay) await timers.setTimeout(delay);
        if (await verifyPage(url, title, description)) {
          return { message: 'Saved both metadata fields and verified them on the live product page.', url };
        }
      }
    }
  } catch { /* A rebuild can succeed after a client timeout. Never send it twice. */ }
  throw failure('Metadata saved. Live update unconfirmed. Check the rebuild and product page before retrying.', true);
}

async function execute(task) {
  const option = mode(task?.kind, task?.payload);
  if (option === 'manual' || option !== task.mode || task.status !== 'running' ||
      !task._id || !task.approvedAt || !task.approvedBy || !task.approvalHash) {
    throw failure('Automatic publishing is disabled or the approval is missing or stale.');
  }
  try {
    return option === 'seo' ? await metadata(task) : await instagram(task);
  } catch (err) {
    if (err?.publicMessage) throw err;
    throw failure('Could not prepare the approved action. Check the integration and public asset.');
  }
}

module.exports = { readiness, mode, execute };
