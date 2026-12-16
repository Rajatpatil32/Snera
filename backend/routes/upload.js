/**
 * SNERA Upload Routes
 * Convert uploaded images to WebP and publish to the VPS image directory or local storage.
 */

const router = require('express').Router();
const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const auth   = require('../middleware/auth');
const Order  = require('../models/Order');
const { isVps } = require('../services/runtime');
const { smartUpload, deleteFromFTP, isFTPConfigured,toWebP } = require('../services/ftp');

// ─── Local fallback directory ─────────────────────────────────────────────────
const uploadDir = path.join(__dirname, '../uploads');
if (isVps) {
  if (!fs.lstatSync(uploadDir).isSymbolicLink() || !fs.statSync(uploadDir).isDirectory() || !process.env.CDN_BASE_URL) {
    throw new Error('Check the VPS uploads link and CDN_BASE_URL.');
  }
} else if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// ─── Multer: memory storage (we handle writing ourselves) ─────────────────────
const memStorage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  allowed.includes(file.mimetype)
    ? cb(null, true)
    : cb(new Error('Only JPEG, PNG, WebP, AVIF images are allowed'), false);
};

const upload = multer({
  storage:  memStorage,
  fileFilter,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB per file
});

// ─── Helper: save buffer locally as fallback ──────────────────────────────────
function saveLocally(buffer, filename) {
  const filePath = path.join(uploadDir, filename);
  fs.writeFileSync(filePath, buffer);
  return `/uploads/${filename}`;
}

// ─── Generate safe unique filename ───────────────────────────────────────────
function makeFilename(originalname) {
  return `snera_${Date.now()}_${Math.round(Math.random() * 1e6)}.webp`;
}

// ─── Process one uploaded file ────────────────────────────────────────────────
async function processFile(file) {
  const webpBuffer = await toWebP(file.buffer);
  const filename = makeFilename(file.originalname);
  if (isVps) return smartUpload(webpBuffer, filename);

  if (isFTPConfigured()) {
    const result = await smartUpload(webpBuffer, filename, null);
    // Also save locally as cache/backup
    try { saveLocally(webpBuffer, filename); } catch {}
    return result;
  }

  // Local only
  const url = saveLocally(webpBuffer, filename);
  return { url, storage: 'local' };
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/upload
 * Single image upload. Used by the Design Composer and quick-upload.
 */
router.post('/', auth, upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded' });
  try {
    const result = await processFile(req.file);
    res.json({ url: result.url, storage: result.storage });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/upload/multiple
 * Upload 1–20 images at once.
 * Field name: "images"
 */
router.post('/multiple', auth, upload.array('images', 20), async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ error: 'No images uploaded' });
  try {
    // Decode one image at a time to keep memory bounded on the VPS.
    const results = [];
    for (const file of req.files) results.push(await processFile(file));
    res.json({
      urls:    results.map(r => r.url),
      storage: results[0].storage,
      count:   results.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Keep filesystem work off the request thread and the number of pending stats
// bounded, even for libraries with thousands of files.
async function listImages() {
  const entries = await fs.promises.readdir(uploadDir, { withFileTypes: true });
  const images = [];
  const files = entries.filter(entry => entry.isFile() && /\.(jpe?g|png|webp|avif)$/i.test(entry.name));
  for (let i = 0; i < files.length; i += 16) {
    await Promise.all(files.slice(i, i + 16).map(async ({ name: filename }) => {
      try {
        const stat = await fs.promises.lstat(path.join(uploadDir, filename));
        if (stat.isFile()) images.push({ filename, size: stat.size, uploadedAt: stat.birthtime });
      } catch (err) {
        // A concurrent deletion should not break the entire library.
        if (err.code !== 'ENOENT') throw err;
      }
    }));
  }
  return images.sort((a, b) => b.uploadedAt - a.uploadedAt || a.filename.localeCompare(b.filename));
}

/**
 * GET /api/upload/list
 * The grid only needs names and sizes. Keep the full response for older clients.
 */
router.get('/list', auth, async (req, res) => {
  try {
    const cdnBase = (process.env.CDN_BASE_URL || '').replace(/\/$/, '');
    const backendUrl = (process.env.BACKEND_URL || '').replace(/\/$/, '');
    const baseUrl = cdnBase || `${backendUrl}/uploads`;
    const files = await listImages();
    if (req.query.compact === '1') {
      const images = files.map(({ filename, size }) => ({ filename, size }));
      return res.json({ images, baseUrl, total: images.length });
    }

    const onFTP = !!cdnBase && isFTPConfigured();
    const images = files.map(file => ({
      ...file,
      url: `${baseUrl}/${encodeURIComponent(file.filename)}`,
      localUrl: `/uploads/${file.filename}`,
      onFTP,
    }));
    res.json({ images, total: images.length });
  } catch (err) {
    res.status(500).json({ error: 'Unable to list images.' });
  }
});

/**
 * DELETE /api/upload/:filename
 * Admin: delete image from local storage and FTP.
 */
router.delete('/:filename', auth, async (req, res) => {
  try {
    const filename = req.params.filename;
    const safe     = path.basename(filename);

    // Security: block path traversal
    if (safe !== filename || safe.includes('..')) {
      return res.status(400).json({ error: 'Invalid filename' });
    }

    // Historical links may use an old host, /uploads, or a URL-encoded filename.
    const mongoose = require('mongoose');
    const encoded = encodeURIComponent(safe);
    const variants = new Set([safe, encoded, encoded.replace(/[!'()*]/g, ch => '%' + ch.charCodeAt(0).toString(16))]);
    const escaped = [...variants].map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const pattern = new RegExp(escaped, 'i');
    const fields = {
      products: ['images','colorGroups.images','designColors.image','designUrl','description','seo.ogImage'],
      collections: ['image','description','seo.ogImage'],
      blogs: ['featuredImage','content','seo.ogImage'],
      homepagesettings: ['sections','banner'],
      tshirtmockups: ['image']
    };
    for (const [collection, keys] of Object.entries(fields)) {
      const cursor = mongoose.connection.collection(collection).find({}, {projection:Object.fromEntries(keys.map(k=>[k,1]))});
      for await (const record of cursor) {
        if (pattern.test(JSON.stringify(record))) return res.status(409).json({error:'Image is referenced by existing content; remove the reference first'});
      }
    }
    // A purchased photo can outlive the product. Only request the first matching
    // order ID, never customer details. Match a whole filename, not a substring.
    const orderImage = new RegExp('^(?:[^?#]*/)?(?:' + escaped + ')(?:[?#]|$)', 'i');
    if (await Order.exists({ 'items.image': orderImage })) {
      return res.status(409).json({ error: 'This photo is saved on an order and cannot be deleted.' });
    }
    const localPath = path.join(uploadDir, safe);
    let deletedLocal = false;
    let deletedFTP   = false;

    // Delete locally
    if (fs.existsSync(localPath)) {
      fs.unlinkSync(localPath);
      deletedLocal = true;
    }

    // Delete from FTP if configured
    if (isFTPConfigured()) {
      deletedFTP = await deleteFromFTP(safe);
    }

    if (!deletedLocal && !deletedFTP) {
      return res.status(404).json({ error: 'File not found' });
    }

    res.json({ success: true, filename: safe, deletedLocal, deletedFTP });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/upload/status
 * Returns FTP configuration status for the admin UI.
 */
router.get('/status', auth, (req, res) => {
  const configured = isFTPConfigured();
  res.json({
    ftp: {
      configured,
      host:       configured ? process.env.FTP_HOST : null,
      remoteDir:  configured ? (process.env.FTP_REMOTE_DIR || '/public_html/snera/images') : null,
      cdnBase:    configured ? (process.env.CDN_BASE_URL || null) : null,
    },
    storage: configured ? 'ftp+local' : 'local',
  });
});

module.exports = router;
