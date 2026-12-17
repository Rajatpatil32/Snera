'use strict';
const express = require('express');
const {createHash}=require('node:crypto');
const Admin=require('../models/Admin');
const auth=require('../middleware/auth');
const {createMailbox,MailError,requireInput,messageInput,checkId}=require('../services/adminMailbox');

function throttle(limit,ms) {
  let hits=[];
  return (req,res,next)=>{
    const now=Date.now();
    hits=hits.filter(t=>t+ms>now);
    if(hits.length>=limit) return res.set('Retry-After',String(Math.ceil((hits[0]+ms-now)/1000)))
      .status(429).json({error:'Too many requests. Wait a minute and try again.'});
    hits.push(now);
    next();
  };
}
function createRouter({mailbox=createMailbox(),adminModel=Admin}={}) {
  const router=express.Router();
  const attempts=new Map();
  let active=0;
  router.use((req,res,next)=>{
    res.set({'Cache-Control':'private, no-store','Pragma':'no-cache'});
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET==='snera_secret') {
      return res.status(503).json({error:'Configure admin authentication before using email.'});
    }
    if(!/^Bearer [^\s]+$/i.test(req.get('authorization')||'')) return res.status(401).json({error:'Sign in to use email.'});
    auth(req,res,next);
  });
  router.use(async(req,res,next)=>{
    const {id,adminId}=req.admin||{};
    const allowed=process.env.MAILBOX_ADMIN_ID;
    if (!allowed || typeof adminId!=='string' || adminId!==allowed || typeof id!=='string' || !/^[a-f0-9]{24}$/i.test(id)) {
      return res.status(403).json({error:'Mailbox access is not enabled for this admin.'});
    }
    try {
      if(!await adminModel.exists({_id:id,adminId})) return res.status(403).json({error:'Mailbox access denied.'});
    } catch {return res.status(503).json({error:'Could not verify admin access.'});}
    if(req.method==='POST'&&!req.is('application/json'))return res.status(415).json({error:'JSON required.'});
    next();
  });
  router.use(throttle(90,60000));
  function handle(fn) {
    return async(req,res)=>{
      if(active>=4) return res.status(429).json({error:'Mailbox busy. Wait a moment and retry.'});
      active++;
      try {
        const result=await fn(req);
        res.json(result);
      } catch(e) {
        if(e instanceof MailError)return res.status(e.status).json({error:e.message});
        res.status(502).json({error:'Mailbox unavailable. Check the connection and try again.'});
      } finally {active--;}
    };
  }
  function folder(input) {
    requireInput(input==='inbox'||input==='sent');
    return input;
  }
  function listing(data,search) {
    const {page=1,q=''}=data||{};
    requireInput((typeof page==='number'||typeof page==='string') && /^[1-9]\d{0,5}$/.test(String(page)));
    requireInput(typeof q==='string'&&q.length<=100&&(search||!q));
    return mailbox.list({folder:folder(data?.folder),page:Number(page),q});
  }
  router.get('/status',handle(()=>mailbox.status()));
  router.get('/messages',handle(req=>listing(req.query,false)));
  router.post('/search',handle(req=>listing(req.body,true)));
  router.get('/messages/:id',handle(req=>{
    const {id}=req.params;checkId(id);
    return mailbox.get({folder:folder(req.query.folder),id});
  }));
  router.post('/read',handle(req=>{
    const {id,unread}=req.body||{};
    checkId(id);requireInput(typeof unread==='boolean');
    return mailbox.read({folder:folder(req.body.folder),id,unread});
  }));
  // Only a short-lived fingerprint and outcome, never a mailbox archive.
  // Reusing a request ID within this single API process will not submit SMTP twice.
  router.post('/send',throttle(10,60000),handle(async req=>{
    const data=messageInput(req.body);
    const {requestId}=req.body;
    requireInput(typeof requestId==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId));
    const fingerprint=createHash('sha256').update(JSON.stringify(data)).digest('hex');
    for(const [key,entry] of attempts)if(entry.until<Date.now())attempts.delete(key);
    const seen=attempts.get(requestId);
    if(seen) {
      if(seen.fingerprint!==fingerprint)throw new MailError(409,'Start a new message for changed content.');
      return seen.promise;
    }
    const promise=mailbox.send(data);
    attempts.set(requestId,{fingerprint,promise,until:Date.now()+15*60000});
    try {
      const sent = await promise;
      const reminders = require('../services/checkoutReminders');
      await reminders.cancel({email:data.to}).catch(reminders.warn);
      return sent;
    }
    catch(e) {
      if(!e.uncertain) attempts.delete(requestId);
      throw e;
    }
  }));
  return router;
}
module.exports=createRouter();
module.exports.createRouter=createRouter;
