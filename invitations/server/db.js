'use strict';
const mongoose=require('mongoose');
const config=require('./config');
const catalog=require('./catalog.json');
const prefix='invitation_';
function collection(db,name){return db.collection(prefix+name)}
async function connect(){
 if(!config.expectedDb?.trim())throw Error('Set INVITES_EXPECTED_DB_NAME to the existing SNERA database name');
 if(!config.mongoUri)throw Error('MONGODB_URI must reference the existing SNERA database');
 await mongoose.connect(config.mongoUri,{autoIndex:false,autoCreate:false,serverSelectionTimeoutMS:12000,maxPoolSize:15});
 const db=mongoose.connection.db;
 if(db.databaseName!==config.expectedDb){await mongoose.disconnect();throw Error('Configured MongoDB database does not match INVITES_EXPECTED_DB_NAME')}
 return db;
}
async function initialize(db){
 const ix=[
 ['users',{email:1},{unique:true}],['sessions',{expiresAt:1},{expireAfterSeconds:0}],['sessions',{accountId:1},{}],
 ['reset_tokens',{expiresAt:1},{expireAfterSeconds:0}],['templates',{id:1},{unique:true}],['templates',{active:1,category:1},{}],
 ['orders',{'snapshot.token':1},{unique:true,partialFilterExpression:{'snapshot.token':{$type:'string'}}}],['wedding_rsvps',{site:1,key:1},{unique:true}],
 ['projects',{ownerId:1,updatedAt:-1},{}],['orders',{ownerId:1,createdAt:-1},{}],
 ['orders',{gatewayOrderId:1},{unique:true,partialFilterExpression:{gatewayOrderId:{$type:'string'}}}],['orders',{gatewayPaymentId:1},{unique:true,partialFilterExpression:{gatewayPaymentId:{$type:'string'}}}],
 ['orders',{noticeStatus:1,noticeDue:1},{sparse:true}],['orders',{renderStatus:1,nextRunAt:1,leaseUntil:1},{}],['orders',{ownerId:1,requestKey:1},{unique:true,partialFilterExpression:{requestKey:{$type:'string'}}}],
 ['subscriptions',{ownerId:1,createdAt:-1},{}],['subscriptions',{gatewaySubscriptionId:1},{unique:true,partialFilterExpression:{gatewaySubscriptionId:{$type:'string'}}}],
 ['subscriptions',{ownerId:1,open:1},{unique:true,partialFilterExpression:{open:true}}],
 ['webhooks',{status:1,nextRunAt:1},{}],['quotas',{expiresAt:1},{expireAfterSeconds:0}],['audit',{createdAt:-1},{}]
 ];
 for(const [c,keys,opts] of ix)await collection(db,c).createIndex(keys,opts);
 for(const t of catalog){try{await collection(db,'templates').updateOne({id:t.id},{$setOnInsert:{...t,createdAt:new Date(),updatedAt:new Date()}},{upsert:true})}catch(e){if(e.code!==11000||!await collection(db,'templates').findOne({id:t.id}))throw e}}
}
module.exports={connect,initialize,collection,disconnect:()=>mongoose.disconnect()};
