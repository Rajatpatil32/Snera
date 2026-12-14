module.exports = function requestLimit({limit=60, windowMs=60000}={}) {
 const buckets=new Map(); let nextSweep=0;
 return (req,res,next)=>{ const now=Date.now(); if(now>=nextSweep){for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);nextSweep=now+windowMs;} const key=req.ip; let b=buckets.get(key); if(!b||b.until<=now){if(buckets.size>=10000)return res.status(503).json({error:'Try again later'});b={count:0,until:now+windowMs};buckets.set(key,b);} if(++b.count>limit){res.set('Retry-After',String(Math.ceil((b.until-now)/1000)));return res.status(429).json({error:'Too many requests'});} next(); };
};
