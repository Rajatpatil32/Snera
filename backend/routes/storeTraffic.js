'use strict';
const express = require('express');
const mongoose = require('mongoose');
const limit = require('../middleware/requestLimit');
const auth = require('../middleware/auth');
const Admin = require('../models/Admin');
const router = express.Router();
const enabled = () => process.env.STORE_TRAFFIC_ENABLED !== 'false';
const schema = new mongoose.Schema({
  eventId: { type: String, unique: true }, session: String,
  kind: { type: String, enum: ['visit', 'whatsapp'] }, stl: Boolean,
  createdAt: { type: Date, default: Date.now, expires: 90 * 86400 }
});
const Hit = mongoose.model('StoreTraffic', schema);
let ready;
function prepare() {
  if (!ready) ready = Hit.createCollection().then(() => Hit.createIndexes())
    .catch(error => { ready = null; throw error; });
  return ready;
}

router.post('/store-traffic/events', limit({ limit: 120 }), express.json({limit:'1kb', inflate:false}), async (req,res) => {
  res.set('Cache-Control','no-store');
  const origins = ['https://snera.in','https://www.snera.in',process.env.FRONTEND_URL].filter(Boolean);
  if (process.env.NODE_ENV !== 'production') origins.push('http://localhost:3000');
  if (!enabled() || !origins.includes(req.get('Origin')) || req.get('Authorization') ||
      req.get('Sec-GPC') === '1' || req.get('DNT') === '1' ||
      /bot\b|spider|crawler|facebookexternalhit|lighthouse|pagespeed/i.test(req.get('User-Agent') || '')) return res.sendStatus(204);
  const {consent,eventId,session,kind,stl} = req.body || {};
  const valid = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
  if (consent !== true || !valid(eventId) || !valid(session) || typeof stl !== 'boolean' ||
      !['visit','whatsapp'].includes(kind) || Object.keys(req.body).length !== 5) return res.sendStatus(400);
  try {
    await prepare();
    await Hit.create({eventId,session,kind,stl});
  } catch (e) { if (e.code !== 11000) return res.sendStatus(503); }
  res.sendStatus(204);
});

router.get('/admin/store-traffic',auth,limit({limit:60}),async (req,res) => {
  res.set('Cache-Control','private, no-store');
  try {
    if (!await Admin.exists({_id:req.admin.id,adminId:req.admin.adminId})) return res.sendStatus(403);
    const day = 86400000, offset = 330 * 60000;
    const today = Math.floor((Date.now()+offset)/day)*day-offset;
    const date = { $dateToString: { format:'%Y-%m-%d', date:'$createdAt', timezone:'Asia/Kolkata' } };
    function summary(stl,week) {
      return [
        ...(stl ? [{$match:{stl:true}}] : []),
        ...(week ? [{$match:{createdAt:{$lt:new Date(today)}}}] : []),
        {$group:{_id:{period:week ? '7 complete days' : date,session:'$session'},
          views:{$sum:{$cond:[{$eq:['$kind','visit']},1,0]}},
          clicks:{$sum:{$cond:[{$eq:['$kind','whatsapp']},1,0]}}}},
        {$group:{_id:'$_id.period',sessions:{$sum:1},views:{$sum:'$views'},clicks:{$sum:'$clicks'},
          clicked:{$sum:{$cond:[{$gt:['$clicks',0]},1,0]}}}},
        {$sort:{_id:-1}}
      ];
    }
    const [rows] = await Hit.aggregate([
      {$match:{createdAt:{$gte:new Date(today-7*day)}}},
      {$facet:{store:summary(false,false),stl:summary(true,false),
        storeWeek:summary(false,true),stlWeek:summary(true,true)}}
    ]).option({maxTimeMS:8000});
    res.json({enabled:enabled(),...rows});
  } catch { res.sendStatus(503); }
});
module.exports = {router,enabled};
