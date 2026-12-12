const norm = s => String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const accessories = {'Leather Wallet':/wallet/i,'AirPods Case':/airpods/i,'Apple Watch':/apple watch/i,'Watch Band':/watch.*(?:band|strap)|(?:band|strap).*watch/i,'Screen Protector':/screen protector|tempered|glass protector/i,'Camera Rings':/camera ring|lens protector|camera protector/i,'Charger Case':/charger|cable/i};
function matchesPhoneModel(p, model, kind) {
 if (!model) return true;
 if (kind==='accessory') return !!accessories[model]?.test([p.name,p.tags].flat().join(' '));
 const variants=[...(p.sizes||[]),...(p.sourceOptions||[]).flatMap(o=>o.values||[]),...(p.sourceVariants||[]).flatMap(v=>[v.option1,v.option2,v.option3,v.title])];
 const values=[p.name,...variants,...(p.tags||[])].map(norm);
 const target=norm(model);
 const test=(rx)=>values.some(v=>rx.test(v));
 if(target==='iphone x series') return test(/\biphone (?:x|xr|xs)(?: max)?\b/);
 if(target==='iphone 8 8 plus') return test(/\biphone 8\b/);
 if(target==='iphone 7 7 plus 6') return test(/\biphone [67]s?\b/);
 if(target==='ipad') return test(/\bipad\b/);
 const series=target.match(/^(?:samsung )?(?:galaxy )?(iphone |s)(\d+) series$/);
 if(series) return test(new RegExp('\\b'+series[1]+series[2]+'\\b'));
 const escaped=target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return test(new RegExp('\\b'+escaped+'\\b(?! (?:pro|max|plus|mini|air|ultra)\\b)'));
}

module.exports={matchesPhoneModel};
