'use strict';
const express = require('express');
const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const limit = require('../middleware/requestLimit');
const Product = require('../models/Product');

const router = express.Router();
const productId = '6b37917891236b4771839e92';
const path = '/admin/' + productId + '/cube-v3';
const file = 'SNERA-Chalisa-Cube-V3-04mm.zip';
const bytes = 9701306;
const sha256 = '73d38cdd576cc14264be12947fe130dd03e5f252013fa0f7f9f11cb4ac2bfac6';
const query = { _id: 'hanuman-photo-cube-v3', productId };
const files = () => mongoose.connection.collection('stlassets');
function valid(data) {
  return Buffer.isBuffer(data) && data.length === bytes &&
    createHash('sha256').update(data).digest('hex') === sha256;
}

// Only this release can be attached, and only to the original cube. This
// private fulfilment file is independent of mini-book receipts and public media.
async function archive(req, res) {
  res.set('Cache-Control', 'private, no-store');
  try {
    if (!await Product.exists({_id:productId})) return res.sendStatus(404);
    if (req.method === 'POST') {
      if (!valid(req.body)) return res.status(422).json({error:'Use the original V3 0.4 mm ZIP.'});
      await files().updateOne(query, {$setOnInsert:{
        file, bytes, sha256, archive:req.body, uploadedAt:new Date()
      }}, {upsert:true});
    }
    const row = await files().findOne(query, {projection:{archive:1}});
    const download = req.path.endsWith('/download');
    if (!row && !download && req.method === 'GET') return res.json({ready:false});
    const data = Buffer.isBuffer(row?.archive) ? row.archive : row?.archive?.value(true);
    if (!valid(data)) return res.status(409).json({error:'No verified V3 archive.'});
    if (download) return res.attachment(file).type('application/zip').send(data);
    return res.json({ready:true, file, bytes, sha256});
  } catch {
    return res.status(503).json({error:'Could not verify the V3 archive.'});
  }
}
router.get([path, path + '/download'], auth, limit({limit:30}), archive);
router.post(path, auth, limit({limit:5}),
  express.raw({type:'application/zip',limit:bytes,inflate:false}), archive);
module.exports = router;

// Paid fulfilment uses the exact same private archive verified during upload.
module.exports.asset = Object.freeze({
  bytes, digest:sha256, price:require('../data/cubeKit.json').price, file,
  async read(collection) {
    const row = await collection.findOne(query,{projection:{archive:1}});
    const data = Buffer.isBuffer(row?.archive) ? row.archive : row?.archive?.value(true);
    if (!valid(data)) throw Error('Cube V3 unavailable');
    return data;
  }
});
