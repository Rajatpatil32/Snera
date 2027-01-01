'use strict';
// The paid CAD files must never enter the public Git repo or the web build.
// A dedicated release key is created once inside the store database. Only
// its public half is needed to package the digital kit for the live server.
const { generateKeyPair } = require('node:crypto');
const { promisify } = require('node:util');
const assetId = 'gravity-holder-v2';
async function prepare(files) {
  const query = { _id:assetId };
  if (await files.findOne(query,{projection:{_id:1}})) return;
  const pair = await promisify(generateKeyPair)('rsa', {
    modulusLength:3072,
    publicKeyEncoding:{type:'spki',format:'pem'},
    privateKeyEncoding:{type:'pkcs8',format:'pem'}
  });
  await files.updateOne(query,{$setOnInsert:pair},{upsert:true});
}
async function publicKey(files) {
  const key = await files.findOne({_id:assetId},{projection:{publicKey:1}});
  return key?.publicKey || null;
}
module.exports = {prepare,publicKey};
