'use strict';
const { createHash, createDecipheriv, privateDecrypt } = require('node:crypto');
const fs = require('node:fs/promises');
const file = require('node:path').join(__dirname, '../data/gravity-v2.sealed');
const digest = '31118a0f92182af8ebb3d720ba0b2cda512107170570e7fe08f997c1047b0e88';
const bytes = 3804320;
const price = require('../data/gravityKit.json').price;

// The single immutable V2 archive is encrypted to a dedicated store key.
// The ZIP never enters the web build, a public directory or the Git tree.
// Frame = RSA-3072 OAEP-SHA256 wrapped AES key | 12-byte IV | GCM tag | ciphertext.
async function read(files) {
  const [row, payload] = await Promise.all([
    files.findOne({_id:'gravity-holder-v2'}, {projection:{privateKey:1}}),
    fs.readFile(file)
  ]);
  if (!row?.privateKey || payload.length!==bytes+412) throw Error('V2 asset unavailable');
  const key = privateDecrypt({key:row.privateKey,oaepHash:'sha256'},payload.subarray(0,384));
  try {
    const cipher = createDecipheriv('aes-256-gcm',key,payload.subarray(384,396),{authTagLength:16});
    cipher.setAAD(Buffer.from(digest,'hex'));
    cipher.setAuthTag(payload.subarray(396,412));
    const data = Buffer.concat([cipher.update(payload.subarray(412)),cipher.final()]);
    if (data.length!==bytes || createHash('sha256').update(data).digest('hex')!==digest)
      throw Error('Unexpected V2 release');
    return data;
  } finally { key.fill(0); }
}
module.exports = Object.freeze({price, digest, bytes, read});
