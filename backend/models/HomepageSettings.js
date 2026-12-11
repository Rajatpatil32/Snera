const mongoose=require('mongoose');
const schema=new mongoose.Schema({key:{type:String,unique:true,required:true},sections:[{_id:false,collectionId:String,enabled:Boolean,count:Number,featureImage:{type:String,default:""},featuredProducts:[{_id:false,productId:String,image:String}]}],banner:{type:String,default:'/snera-banner.webp'},bannerAlt:{type:String,default:'Make it yours with SNERA'}},{timestamps:true});
module.exports=mongoose.model('HomepageSettings',schema);
