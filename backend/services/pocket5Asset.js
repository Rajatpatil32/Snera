'use strict';
const { createHash, createDecipheriv, privateDecrypt } = require('node:crypto');
const fs = require('node:fs/promises');
const file = require('node:path').join(__dirname, '../data/pocket5-snap.sealed');
const digest = 'd893701ab54fc86d1bc705432424171cfaaed9e0276fe25354434031017dc06b';
const bytes = 2523001;
const price = 1500 * 20 / 100;

// The single immutable Pocket 5 archive is encrypted to a dedicated store key.
// The ZIP never enters the web build, a public directory or the Git tree.
// Frame = RSA-3072 OAEP-SHA256 wrapped AES key | 12-byte IV | GCM tag | ciphertext.
async function read(files) {
  const [row, payload] = await Promise.all([
    files.findOne({_id:'pocket5-snap'}, {projection:{privateKey:1}}),
    fs.readFile(file)
  ]);
  if (!row?.privateKey || payload.length!==bytes+412) throw Error('Pocket 5 asset unavailable');
  const key = privateDecrypt({key:row.privateKey,oaepHash:'sha256'},payload.subarray(0,384));
  try {
    const cipher = createDecipheriv('aes-256-gcm',key,payload.subarray(384,396),{authTagLength:16});
    cipher.setAAD(Buffer.from(digest,'hex'));
    cipher.setAuthTag(payload.subarray(396,412));
    const data = Buffer.concat([cipher.update(payload.subarray(412)),cipher.final()]);
    if (data.length!==bytes || createHash('sha256').update(data).digest('hex')!==digest)
      throw Error('Unexpected Pocket 5 release');
    return data;
  } finally { key.fill(0); }
}
module.exports = Object.freeze({price, digest, bytes, read});
