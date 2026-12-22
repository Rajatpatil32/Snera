'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const seo=require('../backend/services/seo');
const render=require('../backend/services/seoRender');
const discovery=require('../invitations/server/discovery');
const catalogue=require('../invitations/server/catalog.json');

test('individual buyer notes keep merchant data, prices and canonical paths intact',()=>{
 const slugs=[
  "minecraft-totem-of-undying-keychain",
  "goku-black-orange-vertical-graphic-t-shirt-1",
  "goku-black-red-graphic-t-shirt-1",
  "snera-bhai-tu-bol-tee-1",
  "evil-eye-double-charm-keychain",
  "snera-udhaar-baaki-hai-tee-1",
  "pain-akatsuki-graphic-t-shirt",
  "shaun-the-sheep-figure-keychain",
  "why-not-me-goku-t-shirt-1",
  "minecraft-tnt-cube-keychain",
  "chaos-kitty-oversized-t-shirt",
  "midnight-lantern-glow-glass-case-starry-night-aesthetic-cover",
  "iphone-7-plus-silicone-case",
  "krishna-flute-and-peacock-feather-showpiece",
  "mini-stethoscope-keychain",
  "minecraft-creeper-keychain",
  "iphone-8-silicone-case",
  "iphone-6-silicone-case",
  "bmw-m-badge-keychain",
  "pen-and-keychain-gift-set",
  "mini-gym-dumbbell-keychain",
  "ak-47-silhouette-keychain",
  "minecraft-pixel-heart-keychain",
  "bitten-chocolate-bar-keychain",
  "new-balance-mini-trainer-keychain",
  "flexi-dolphin-keychain",
  "personalised-kettlebell-keychain",
  "3d-hammer-proof-iphone-screen-protector",
  "iphone-11-clear-case-with-magsafe",
  "silicone-grip-cover-for-iphone-15-pro",
  "iphone-7-silicone-case",
  "snera-ek-din-zaroor-tee-1",
  "power-comes-with-responsibility-goku-t-shirt-1",
  "black-notebook-pen-card-holder-and-keychain-gift-set",
  "chod-de-oversized-t-shirt",
  "performance-trio-3d-car-frame",
  "porsche-duo-3d-car-frame",
  "porsche-911-gt2-rs-led-frame-night",
  "red-bull-formula-1-3d-race-car-frame",
  "bmw-s1000rr-3d-bike-frame",
  "kawasaki-ninja-h2r-3d-bike-frame",
  "bmw-m8-led-car-frame-motorsport-stripe",
  "bentley-continental-gt-led-frame-crimson",
  "toyota-supra-mk5-led-frame-gold-line",
  "porsche-911-3d-car-frame-red-track",
  "luxury-car-trio-led-frame-gold",
  "porsche-911-gt2-rs-led-frame-aqua",
  "dodge-challenger-srt-demon-170-led-frame",
  "bugatti-chiron-led-car-frame-contrast",
  "dodge-viper-police-led-car-frame",
  "supercar-trio-led-car-frame-deep-box",
  "toyota-land-cruiser-led-car-frame",
  "mercedes-g63-led-car-frame-ember",
  "bugatti-chiron-3d-car-frame-twin-lines",
  "porsche-gt2-rs-led-car-frame-amber",
  "dodge-challenger-demon-3d-car-frame-diagonal",
  "kitten-nfc-keychain",
  "porsche-911-gt2-rs-3d-car-frame-centre-stripe",
  "bentley-3d-car-frame-racing-arc",
  "supercar-trio-3d-car-frame-slim",
  "formula-1-3d-race-car-frame-apex",
  "pagani-huayra-3d-car-frame-carbon-black",
  "mercedes-amg-3d-car-frame-black-stripe",
  "toyota-supra-mk5-3d-car-frame-lime",
  "nissan-gt-r-r35-3d-car-frame-twin-stripes",
  "lamborghini-aventador-svj-3d-car-frame-yellow",
  "performance-car-print-single-frame",
  "superbike-trio-3d-bike-frame-led-display",
  "bmw-m1000rr-3d-bike-frame",
  "performance-car-wall-art-seven-frame-set",
  "porsche-911-wall-art-three-panel-set",
  "ferrari-488-3d-car-frame-racing-red",
  "bugatti-chiron-3d-car-frame-black-gold",
  "articulated-giraffe-keychain",
  "articulated-pony-keychain",
  "articulated-skeleton-keychain",
  "dog-quotes-nfc-set-of-six-keychain",
  "articulated-flexi-fox-keychain",
  "i-love-you-keychain",
  "gta-v-wasted-keychain",
  "gta-v-busted-keychain",
  "captain-america-shield-keychain",
  "personalised-vehicle-number-plate-keychain",
  "deadpool-mask-keychain",
  "iphone-16-pro-miniature-keychain",
  "personalised-name-tag-keychain",
  "spinning-wheel-keychain",
  "ps5-mini-console-keychain",
  "custom-gym-weight-plate-keychain",
  "knit-texture-puppy-keychain",
  "volkswagen-beetle-keychain",
  "squid-game-guard-keychain",
  "folded-paper-plane-keychain",
  "volkswagen-polo-gt-keychain",
  "jordan-high-tops-keychain",
  "custom-meme-face-keychain",
  "grand-theft-auto-lettering-keychain",
  "personalised-toad-kart-keychain",
  "mini-chair-keychain",
  "red-spider-keychain",
  "carrot-fidget-toy",
  "pizza-slice-keychain",
  "hellboy-figure-keychain",
  "shiva-and-trishul-keychain",
  "gyro-fidget-spinner-keychain",
  "minecraft-lettering-keychain",
  "superman-shield-keychain",
  "wolverine-mask-keychain",
  "x-men-wordmark-keychain",
  "hand-painted-sneaker-keychain",
  "fortnite-lettering-keychain",
  "mini-jewellery-case-keychain",
  "miniature-cigarette-keychain",
  "cigarette-storage-tube-keychain",
  "iphone-17-pro-miniature-keychain",
  "nike-air-max-1-sneaker-keychain",
  "nike-slide-sandal-keychain",
  "marlboro-lettering-keychain",
  "winged-caduceus-keychain",
  "pocket-phone-stand-keychain",
  "piano-keyboard-keychain",
  "gamer-question-block-keychain",
  "retro-gamepad-keychain",
  "helmeted-bike-rider-keychain",
  "winking-tongue-out-emoji-keychain",
  "screw-top-pill-box-capsule-keychain",
  "personalized-video-invitation",
  "silicone-grip-cover-for-iphone-15",
  "silicone-grip-cover-for-iphone-13-pro",
  "silicone-grip-cover-for-iphone-13-mini",
  "silicone-grip-cover-for-iphone-13",
  "iphone-leather-wallet",
  "silicone-grip-cover-for-iphone-11",
  "silicone-grip-cover-for-iphone-12",
  "silicone-grip-cover-for-iphone-12-pro-max",
  "silicone-grip-cover-for-iphone-14",
  "silicone-grip-cover-for-iphone-14-plus",
  "impact-screen-protector-for-iphone-15-pro-max",
  "iphone-15-silicone-case-with-magsafe",
  "iphone-14-silicone-case-with-magsafe",
  "silicone-grip-cover-for-iphone-14-pro",
  "silicone-grip-cover-for-iphone-11-pro",
  "iphone-15-pro-max-clear-case-with-magsafe",
  "iphone-15-pro-clear-case-with-magsafe",
  "iphone-14-pro-clear-case-with-magsafe",
  "iphone-14-pro-max-clear-case-with-magsafe",
  "iphone-15-clear-case-with-magsafe",
  "iphone-15-plus-clear-case-with-magsafe",
  "iphone-14-plus-clear-case-with-magsafe",
  "iphone-13-pro-max-clear-case-with-magsafe",
  "iphone-13-mini-clear-case-with-magsafe",
  "iphone-13-clear-case-with-magsafe",
  "iphone-12-pro-max-clear-case-with-magsafe",
  "iphone-12-pro-clear-case-with-magsafe",
  "iphone-12-mini-clear-case-with-magsafe",
  "iphone-11-pro-clear-case-with-magsafe",
  "iphone-11-pro-max-clear-case-with-magsafe",
  "silicone-grip-cover-for-iphone-15-pro-max",
  "iphone-8-plus-silicone-case",
  "airpods-pro-pro-2-cartoon-cover",
  "diamonds-flower-apple-watch-strap",
  "premium-silicone-case-for-iphone-16-pro",
  "multi-color-silicone-suction-pads",
  "cute-girl-pink-floral-custom-name-soft-case",
  "cute-line-art-flower-clear-soft-case-cover",
  "artlyn-grace-floral-glass-phone-case",
  "premium-silicone-iphone-case-77-colors",
  "summer-dream-frame-glass-case-ocean-fire-camp-vibe",
  "barbie-fire-mood-glass-case-pink-flame-vibe-cover",
  "premium-silicone-case-for-iphone-16e",
  "lito-wooden-magsafe-case",
  "iphone-17-silicone-magsafe-case",
  "snera-mind-nahi-karta-tee-1",
  "personalised-3d-printed-name-pen-holder",
  "snera-struggle-ki-story-tee-1",
  "snera-meri-kaun-sunega-tee-1",
  "snera-papa-ko-proud-tee-1",
  "snera-ladke-bhi-toot-te-hain-tee-1",
  "lonely-nights-anime-graphic-t-shirt-1",
  "personalized-led-anniversary-lamp",
  "cat-family-hanging-leg-figurine-set",
  "decorative-hand-gesture-showpiece-set-1",
  "three-mask-face-decorative-showpiece-set",
  "roll-the-dice-oversized-t-shirt",
  "believe-in-him-oversized-t-shirt",
  "jai-hanuman-oversized-t-shirt",
  "reaper-breakout-oversized-t-shirt",
  "break-the-rules-oversized-t-shirt"
];
 const seen=new Set();
 for(const slug of slugs){
   const product={name:'Test product',slug,price:549,description:'Seller copy',images:['/sample.webp']};
   const result=seo.buildProductSeo(product);
   assert.ok(result.longDescription.startsWith('Seller copy'),slug);
   assert.ok(result.longDescription.length>65,slug);
   assert.equal(result.price,549);
   assert.equal(result.canonical,'https://snera.in/product/'+slug);
   seen.add(result.longDescription);
 }
 assert.equal(seen.size,188);
});
test('invitation dates agree with visible text and template notes are present',()=>{
 for(const key of ['whatsapp-invitation-message','wedding-invitation-wording','hindi-invitation-maker','birthday-invitation-wording']){
   const html=discovery.discover(key,catalogue,159900,true);
   assert.match(html,/"datePublished":"2026-12-17"/);
   assert.match(html,/<time datetime="2026-12-17">/);
 }
 for(const key of ['birthday-dream','mundan','retirement','annaprashan','seemantham','simant','godh','announcement','teej']){
   const html=discovery.discover('create-'+key,catalogue,159900,true);
   assert.ok(html.includes('Planning your invitation'),key);
 }
});
test('store information and purchase help appear in the initial document',()=>{
 const pages=render.buildManifest([],[]).pages;
 for(const path of ['/about','/contact','/privacy-policy','/shipping-policy','/terms','/refund-policy','/size-guide','/care-guide','/stl-files','/build-your-nfc-pack','/build-your-bag-charm-pack']){
    const page=pages.find(x=>x.path===path);
    assert.ok(page.body.replace(/<[^>]*>/g,' ').trim().split(/\s+/).length>=300,path);
    assert.doesNotMatch(page.body,/\{analytics|<PolicySection|className=/);
 }
});
test('accessory navigation only includes listed products',()=>{
 const p={slug:'iphone-6-silicone-case',name:'iPhone 6 Silicone Case',price:549};
 const c={name:'Phone Cases & Accessories',slug:'phone-cases-accessories'};
 assert.deepEqual(seo.buildCollectionSeo(c,[p]).shoppingLinks.map(x=>x.path),['/product/'+p.slug]);
 assert.equal(seo.buildCollectionSeo(c,[{...p,isActive:false}]).shoppingLinks,undefined);
});
