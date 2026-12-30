'use strict';
const mongoose = require('mongoose');

const KEEP_SECONDS = 30 * 86400;
const PAGE_SIZE = 20;
let preparedDb, prepared;

// This collection contains customer correspondence, never a behavioural event,
// attribution ID, IP, checkout token or an unfiltered request body. Enforce
// expiration on reads too: MongoDB's TTL process runs asynchronously.
async function inbox() {
  const { db, readyState } = mongoose.connection;
  if (!db || readyState !== 1) throw Error('Enquiry storage unavailable');
  const rows = db.collection('websiteenquiries');
  if (preparedDb !== db || !prepared) {
    preparedDb = db;
    prepared = rows.createIndex({ createdAt: 1 }, { expireAfterSeconds: KEEP_SECONDS, maxTimeMS: 3000 })
      .catch(error => { if (preparedDb === db) prepared = null; throw error; });
  }
  await prepared;
  return rows;
}

async function save(enquiry, source) {
  const rows = await inbox();
  const entry = { source, createdAt: new Date() };
  for (const field of ['page', 'name', 'email', 'phone', 'interest', 'quantity', 'message']) {
    if (enquiry[field]) entry[field] = enquiry[field];
  }
  const result = await rows.insertOne(entry, { writeConcern: { w: 'majority', wtimeoutMS: 3000 } });
  if (!result.acknowledged || !result.insertedId) throw Error('Enquiry write not confirmed');
  return result.insertedId;
}

async function recordNotification(id, accepted) {
  const rows = await inbox();
  await rows.updateOne({ _id: id }, { $set: { notified: accepted === true } }, {maxTimeMS: 3000});
}

async function list(before) {
  const rows = await inbox();
  const query = { createdAt: { $gt: new Date(Date.now() - KEEP_SECONDS * 1000) } };
  if (before) query._id = { $lt: new mongoose.Types.ObjectId(before) };
  const projection = { _id:1, createdAt:1, source:1, page:1, name:1, email:1, phone:1,
    interest:1, quantity:1, message:1, notified:1 };
  const found = await rows.find(query, { projection, maxTimeMS: 3000 })
    .sort({ _id: -1 }).limit(PAGE_SIZE + 1).toArray();
  const items = found.slice(0, PAGE_SIZE);
  return { items, next: found.length > PAGE_SIZE ? String(items.at(-1)._id) : null };
}

module.exports = { save, recordNotification, list };
