'use strict';
const express = require('express');
const mongoose = require('mongoose');
const limit = require('../middleware/requestLimit');
const auth = require('../middleware/auth');
const Admin = require('../models/Admin');
const router = express.Router();
const enabled = () => process.env.STORE_TRAFFIC_ENABLED !== 'false';
const kinds = ['checkout_validation_failed','order_create_failed','gateway_unavailable','payment_failed','payment_closed','payment_review','payment_retry','stl_order','stl_payment_failed','stl_delivered','stl_download','enquiry_failed','hd_review','hd_continue','preview','customise','visit','whatsapp','product','cart','checkout','payment_attempt','payment_verified','enquiry'];
const channels = ['ai_assistant','direct','referral','organic_search','social','instagram','whatsapp','paid_search','paid_social','email','other'];
const quotePages = new Set(['/digital/stl-kit','/digital/custom-stl','/digital/invitations','/digital/greetings','/digital/wedding-websites']);
const dailyPages = new Set(require('../data/dailyPaths.json'));
const kitPages = new Set(['/stl-files/hanuman-chalisa-mini-book','/stl-files/gravity-phone-holder-v2']);
const schema = new mongoose.Schema({
  eventId: { type: String, unique: true }, session: String,
  kind: { type: String, enum: kinds }, stl: Boolean, digital:String, product:String, channel:String,
  createdAt: { type: Date, default: Date.now, expires: 90 * 86400 }
});
const Hit = mongoose.model('StoreTraffic', schema);
let ready;
function prepare() {
  if (!ready) ready = Hit.createCollection().then(() => Hit.createIndexes())
    .catch(error => { ready = null; throw error; });
  return ready;
}

// Independent daily counters only. No session, event, URL or visitor data.
// This must never create a StoreTraffic hit or affect sales attribution.
const dailySchema = new mongoose.Schema({
  _id: String, loaded: Number, failed: Number,
  expiresAt: { type: Date, expires: 0 }
}, {versionKey:false});
const TagDay = mongoose.model('AnalyticsTagDay', dailySchema);
const dayMs = 86400000;
const istStart = ms => Math.floor((ms+19800000)/dayMs)*dayMs-19800000;
const istKey = start => new Date(start+19800000).toISOString().slice(0,10);
let tagReady;

router.post('/store-traffic/tag-status',limit({limit:60}),express.json({limit:'256b',inflate:false}),async(req,res)=>{
  res.set('Cache-Control','no-store');
  if (!enabled() || req.get('Origin')!=='https://snera.in' || req.get('Authorization') ||
      req.get('DNT')==='1' || req.get('Sec-GPC')==='1' ||
      /bot\b|spider|crawler|facebookexternalhit|lighthouse|pagespeed/i.test(req.get('User-Agent') || '')) return res.sendStatus(204);
  const {consent,status}=req.body||{};
  if (consent!==true || !['loaded','failed'].includes(status) ||
      Object.keys(req.body).length!==2) return res.sendStatus(400);
  try {
    if (!tagReady) tagReady=TagDay.createCollection().then(()=>TagDay.createIndexes())
      .catch(err=>{tagReady=null; throw err;});
    await tagReady;
    const start=istStart(Date.now());
    await TagDay.updateOne({_id:istKey(start)},{
      $inc:{[status]:1},$setOnInsert:{expiresAt:new Date(start+90*dayMs)}
    },{upsert:true});
    res.sendStatus(204);
  } catch { res.sendStatus(503); }
});

async function tagSummary(today) {
  // Keep optional diagnostics independent of the traffic report.
  try {
    const rows=await TagDay.find({_id:{$gte:istKey(today-7*dayMs),$lte:istKey(today)}})
      .select('_id loaded failed').sort({_id:-1}).limit(8).maxTimeMS(1500).lean();
    return rows.map(row=>({day:row._id,loaded:row.loaded||0,failed:row.failed||0}));
  } catch { return null; }
}

router.post('/store-traffic/events', limit({ limit: 120 }), express.json({limit:'1kb', inflate:false}), async (req,res) => {
  res.set('Cache-Control','no-store');
  const origins = ['https://snera.in','https://www.snera.in',process.env.FRONTEND_URL].filter(Boolean);
  if (process.env.NODE_ENV !== 'production') origins.push('http://localhost:3000');
  if (!enabled() || !origins.includes(req.get('Origin')) || req.get('Authorization') ||
      req.get('Sec-GPC') === '1' || req.get('DNT') === '1' ||
      /bot\b|spider|crawler|facebookexternalhit|lighthouse|pagespeed/i.test(req.get('User-Agent') || '')) return res.sendStatus(204);
  const {consent,eventId,session,kind,stl,digital,product,channel} = req.body || {};
  const kitPage = kitPages.has(digital);
  const dailyPage = dailyPages.has(digital);
  const quotePage = quotePages.has(digital);
  const valid = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
  if (consent !== true || !valid(eventId) || !valid(session) || typeof stl !== 'boolean' ||
      !kinds.includes(kind) || (channel === undefined ? (!['visit','whatsapp'].includes(kind) || product !== undefined) : !channels.includes(channel)) ||
      (product !== undefined && (typeof product !== 'string' || !/^[a-z0-9_-]{1,200}$/i.test(product))) ||
      (quotePage && (!['visit','whatsapp'].includes(kind) || stl || product !== undefined)) ||
      (dailyPage && (!stl || product !== undefined || !['visit','whatsapp','enquiry','enquiry_failed'].includes(kind))) ||
      (kitPage && (!stl || kind === 'stl_download')) ||
      (kind.startsWith('stl_') && (!stl || (!kitPage && digital !== '/stl-files'))) ||
      (['preview','customise'].includes(kind) && !digital) ||
      (['hd_review','hd_continue'].includes(kind) && (stl || typeof digital !== 'string' ||
        !/^\/invitations\/(?:index|create-[a-z0-9-]{1,83})\.html$/.test(digital))) ||
      (digital !== undefined && (channel === undefined || typeof digital !== 'string' || !quotePage && !dailyPage && !kitPage &&
        !/^\/(?:invitations\/[a-z0-9-]{1,90}\.html|wedding-websites\/[a-z0-9-]{1,70}|wedding-invitation-message|custom-greetings|invitation-samples\/[a-z0-9-]{1,90}|stl-files(?:\/(?:image-to-stl|replacement-parts|keychains))?|personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?|build-your-nfc-pack|collection\/digital-video-invitations|product\/personalized-video-invitation)$/.test(digital))) ||
      Object.keys(req.body).some(k => !['consent','eventId','session','kind','stl','digital','product','channel'].includes(k))) return res.sendStatus(400);
  try {
    await prepare();
    await Hit.create({eventId,session,kind,stl,digital,product,channel});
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
    function stages(key) {
      const counters = Object.fromEntries(kinds.map(kind => [kind,{$sum:{$cond:[{$in:[kind,'$steps']},1,0]}}]));
      return [
        {$match:{channel:{$exists:true},...(key==='product'?{product:{$exists:true}}:{})}},
        {$group:{_id:{session:'$session',key:key==='day'?date:"$"+key},steps:{$addToSet:'$kind'}}},
        {$group:{_id:'$_id.key',...counters,
          cartWithoutCheckout:{$sum:{$cond:[{$and:[{$in:['cart','$steps']},{$not:[{$in:['checkout','$steps']}]}]},1,0]}},
          checkoutWithoutPayment:{$sum:{$cond:[{$and:[{$in:['checkout','$steps']},{$not:[{$in:['payment_verified','$steps']}]}]},1,0]}}}},
        {$sort:key==='day'?{_id:-1}:{product:-1,visit:-1,_id:1}},{$limit:1000}
      ];
    }
    function digitalPages(byPage) {
      return [
        {$match:{digital:{$exists:true},kind:{$in:['visit','whatsapp','enquiry','preview','customise','hd_review','hd_continue','stl_download','enquiry_failed']}}},
        {$group:{_id:{day:date,page:byPage?'$digital':'All digital pages',session:'$session'},
          views:{$sum:{$cond:[{$eq:['$kind','visit']},1,0]}},
          clicks:{$sum:{$cond:[{$eq:['$kind','whatsapp']},1,0]}},
          samples:{$max:{$cond:[{$eq:['$kind','stl_download']},1,0]}},
          failedForms:{$max:{$cond:[{$eq:['$kind','enquiry_failed']},1,0]}},
          previews:{$max:{$cond:[{$eq:['$kind','preview']},1,0]}},
          edits:{$max:{$cond:[{$eq:['$kind','customise']},1,0]}},
          reviews:{$max:{$cond:[{$eq:['$kind','hd_review']},1,0]}},
          continues:{$max:{$cond:[{$eq:['$kind','hd_continue']},1,0]}},
          ai:{$max:{$cond:[{$and:[{$eq:['$kind','visit']},{$eq:['$channel','ai_assistant']}]},1,0]}},
          enquiries:{$sum:{$cond:[{$eq:['$kind','enquiry']},1,0]}}}},
        {$group:{_id:{day:'$_id.day',page:'$_id.page'},
          sessions:{$sum:{$cond:[{$gt:['$views',0]},1,0]}},views:{$sum:'$views'},
          samples:{$sum:'$samples'},failedForms:{$sum:'$failedForms'},
          previews:{$sum:'$previews'},edits:{$sum:'$edits'},reviews:{$sum:'$reviews'},continues:{$sum:'$continues'},ai:{$sum:'$ai'},
          clicks:{$sum:'$clicks'},enquiries:{$sum:'$enquiries'}}},
        {$sort:{'_id.day':-1,views:-1,'_id.page':1}},{$limit:1200}
      ];
    }
    const [rows] = await Hit.aggregate([
      {$match:{createdAt:{$gte:new Date(today-7*day)}}},
      {$facet:{digital: digitalPages(true),digitalTotals:digitalPages(false),days:stages('day'),products:stages('product'),channels:stages('channel'),store:summary(false,false),stl:summary(true,false),
        storeWeek:summary(false,true),stlWeek:summary(true,true)}}
    ]).option({maxTimeMS:8000});
    res.json({enabled:enabled(),...rows,tagLoads:await tagSummary(today)});
  } catch { res.sendStatus(503); }
});
module.exports = {router,enabled};
