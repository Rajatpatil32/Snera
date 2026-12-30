'use strict';
const mongoose = require('mongoose');

// Physical purchases do not have a public author. Digital buyers supply a
// separate display name and opt in to publication before moderation.
const schema = new mongoose.Schema({
  _id:String, product:String, name:String, author:String, stars:Number, text:String,
  state:{type:String,enum:['pending','approved','rejected'],default:'pending'},
  consentAt:Date
},{timestamps:true});
schema.index({product:1,state:1,createdAt:-1});
module.exports = mongoose.models.StoreReview || mongoose.model('StoreReview',schema);
