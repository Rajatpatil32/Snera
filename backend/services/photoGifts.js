'use strict';
const { validateProductFields, validateProductUrl } = require('./productUrls');
const batch = 'snera-photo-gifts-dec26';
const designs = [
  {
    key:'letter', name:'Love Letter Photo Keychain', slug:'love-letter-photo-keychain', price:299,
    alt:'Red envelope keychain with a heart seal and a portrait sliding out to the right',
    intro:'Pull the tab on this red envelope keychain to reveal one printed photo. Slide it back behind the heart seal to keep the picture hidden.',
    tip:'Send one original close-up and up to two initials. Leave a little space around each face so the small crop keeps everyone in view.',
    question:'How do I see the hidden photo?',
    detail:'Hold the envelope by its sides and slide the photo out using the tab. The heart stays on the envelope. Push the insert back in before clipping the ring to a bag or keys.',
    idea:'A favourite selfie makes a small anniversary surprise. For a long-distance gift, choose a picture from a place you both remember.'
  },
  {
    key:'book', name:'Mini Photo Book Keychain – 6 Photos', slug:'mini-photo-book-keychain-6-photos', price:399,
    alt:'Blue miniature book keychain open with one travel photo sliding out beneath another',
    intro:'Open the blue mini book keychain and slide out a page to see a picture. All six of your photos are printed and fitted inside.',
    tip:'Send six clear photos numbered 1 to 6 in the order you want. Choose close-ups so faces stay easy to see on the miniature pages.',
    question:'How do the six photo pages work?',
    detail:'Open the front cover, slide one photo page out at a time and slide it back before opening the next. Close the book with all six pages tucked inside.',
    idea:'Tell a short story with the pictures. Start with your first day together, add four favourite moments and finish with a recent photo.'
  },
  {
    key:'album', name:'Folding Desk Photo Album – 12 Photos', slug:'folding-desk-photo-album-12-photos', price:799,
    alt:'One red personalised desk album shown closed on its stand and unfolded with six hinged photo frames',
    intro:'Unfold a personalised red desk album to display your photos. One set includes 12 prints, six double-sided hinged frames and a desk stand.',
    tip:'Send 12 photos numbered in your preferred order and the short text for the folder. Check the spelling and keep faces away from the edges.',
    question:'How do 12 pictures fit in six frames?',
    detail:'Each hinged frame holds one print on each side. Fan the frames out on a flat surface to see six pictures, then turn the display around for the other six. Fold the album up and place it on the stand.',
    idea:'Choose one photograph for each month of a year, or pair then-and-now portraits on opposite sides. The open and closed views show the same album.'
  }
];
function catalogue() {
  return designs.map(d=>({
    name:d.name, slug:d.slug, category:'Gifts', price:d.price, isActive:true, isFeatured:false, sizes:[],
    tags:['photo gifts','made to order','personalised',...(d.key==='album'?['desk album']:['keychains'])],
    images:['https://snera.in/studio/photo-'+d.key+'-preview.webp'],
    description:[d.intro,d.idea,'Made to order. '+d.tip+' Share your photos on WhatsApp with your SNERA order ID after checkout. The image is a design preview with sample photos.'].join('\n\n'),
    seo:{metaTitle:d.name+(d.key==='letter'?' | Personalised Gifts':' | Made to Order')+' | SNERA', metaDescription:d.intro, focusKeyword:d.name.toLowerCase(), imageAlt:d.alt}
  }));
}
function guide(product, seo) {
  const d=designs.find(x=>x.slug===product.slug);
  if (!d || !product.tags?.includes('photo gifts')) return;
  seo.photoGift=true;
  seo.buyerTip={q:'What should I send after checkout?',a:d.tip+' Share these details on WhatsApp with your SNERA order ID.'};
  seo.faq.unshift({q:d.question,a:d.detail});
  seo.enquiry={label:'Ask about personalisation',message:'Hi SNERA, I’m interested in the '+d.name+'. Could you help with photo selection and dispatch timing?\n'+seo.url};
}
// The storefront builds against the previous API. Import once, then refresh
// the static catalogue after these rows are visible in the public API.
async function publish(Product, Collection, migrations) {
  if (await migrations.findOne({_id:batch})) return;
  if (!await Collection.exists({slug:'gifts',name:'Gifts',isActive:true})) throw Error('Active Gifts collection required');
  for (const row of catalogue()) {
    const _id=batch+'-'+row.slug;
    if (await migrations.findOne({_id})) continue;
    validateProductFields(row);
    validateProductUrl(row.slug,row.slug);
    const existing=await Product.exists({$or:[{slug:row.slug},{slugHistory:row.slug},{name:row.name}]});
    const item=existing || await Product.create(row);
    await migrations.updateOne({_id},{$setOnInsert:{product:item._id,skipped:!!existing}},{upsert:true});
  }
  await migrations.updateOne({_id:batch},{$setOnInsert:{completedAt:new Date()}},{upsert:true});
}
module.exports={catalogue,publish,guide};
