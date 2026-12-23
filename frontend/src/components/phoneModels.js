export const phoneGroups = [
  {
    "title": "Latest Model",
    "links": [
      {
        "label": "iPhone 18 Pro",
        "model": "iPhone 18 Pro"
      },
      {
        "label": "iPhone 18 Pro Max",
        "model": "iPhone 18 Pro Max"
      },
      {
        "label": "iPhone 17",
        "model": "iPhone 17"
      },
      {
        "label": "iPhone Air",
        "model": "iPhone Air"
      },
      {
        "label": "iPhone 17 Pro",
        "model": "iPhone 17 Pro"
      },
      {
        "label": "iPhone 17 Pro Max",
        "model": "iPhone 17 Pro Max"
      },
      {
        "label": "iPhone 16 Series",
        "model": "iPhone 16 Series"
      },
      {
        "label": "iPhone 15 Series",
        "model": "iPhone 15 Series"
      }
    ]
  },
  {
    "title": "Older iPhones & iPad",
    "links": [
      {
        "label": "iPhone 14 Series",
        "model": "iPhone 14 Series"
      },
      {
        "label": "iPhone 13 Series",
        "model": "iPhone 13 Series"
      },
      {
        "label": "iPhone 12 Series",
        "model": "iPhone 12 Series"
      },
      {
        "label": "iPhone 11 Series",
        "model": "iPhone 11 Series"
      },
      {
        "label": "iPhone X Series",
        "model": "iPhone X Series"
      },
      {
        "label": "iPhone 8 & 8 Plus",
        "model": "iPhone 8 & 8 Plus"
      },
      {
        "label": "iPhone 7, 7 Plus & 6",
        "model": "iPhone 7, 7 Plus & 6"
      }
    ]
  },
  {
    "title": "Samsung",
    "links": [
      {
        "label": "Galaxy S22 Series",
        "model": "Samsung Galaxy S22 Series"
      },
      {
        "label": "Galaxy S24 Series",
        "model": "Samsung Galaxy S24 Series"
      },
      {
        "label": "Galaxy S25 Series",
        "model": "Samsung Galaxy S25 Series"
      },
      {
        "label": "Galaxy S26 Series",
        "model": "Samsung Galaxy S26 Series"
      }
    ]
  },
  {
    "title": "Accessories",
    "links": [
      {
        "label": "Wallet",
        "model": "Leather Wallet",
        "kind": "accessory"
      },
      {
        "label": "AirPods Case",
        "model": "AirPods Case",
        "kind": "accessory"
      },
      {
        "label": "Apple Watch",
        "model": "Apple Watch",
        "kind": "accessory"
      },
      {
        "label": "Watch Band",
        "model": "Watch Band",
        "kind": "accessory"
      },
      {
        "label": "Screen Protector",
        "model": "Screen Protector",
        "kind": "accessory"
      },
      {
        "label": "Camera Rings",
        "model": "Camera Rings",
        "kind": "accessory"
      },
      {
        "label": "Charger Case",
        "model": "Charger Case",
        "kind": "accessory"
      }
    ]
  }
];
const norm = s => String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const accessories = {'Leather Wallet':/wallet/i,'AirPods Case':/airpods/i,'Apple Watch':/apple watch/i,'Watch Band':/watch.*(?:band|strap)|(?:band|strap).*watch/i,'Screen Protector':/screen protector|tempered|glass protector|borderless glass/i,'Camera Rings':/camera ring|lens protector|camera protector/i,'Charger Case':/charger|cable/i};
export function matchesPhoneModel(p, model, kind) {
 if (!model) return true;
 if (kind==='accessory') return !!accessories[model]?.test([p.name,p.tags].flat().join(' '));
 const variants=[...(p.sizes||[]),...(p.sourceOptions||[]).flatMap(o=>o.values||[]),...(p.sourceVariants||[]).flatMap(v=>[v.option1,v.option2,v.option3,v.title])];
 // The style in a converter title is not a compatible device.
 const devices=variants.map(norm).filter(v=>/\b(?:iphone (?:\d|x|air)|(?:samsung |galaxy )s\d)/.test(v) && !/\biphone 13 plus\b/.test(v));
 const values=devices.length ? devices : /converter/i.test(p.name) ? [] : [norm(p.name)];
 const target=norm(model);
 const test=(rx)=>values.some(v=>rx.test(v));
 if(target==='iphone x series') return test(/\biphone (?:x|xr|xs)(?: max)?\b/);
 if(target==='iphone 8 8 plus') return test(/\biphone 8\b/);
 if(target==='iphone 7 7 plus 6') return test(/\biphone [67]s?\b/);
 if(target==='iphone air') return test(/\biphone (?:17 )?air\b/);
 if(target==='iphone 14 series' && test(/\biphone 13 14\b/)) return true;
 if(target==='iphone 16 series' && test(/\biphone 16e\b/)) return true;
 if(target==='ipad') return test(/\bipad\b/);
 const series=target.match(/^(?:samsung )?(?:galaxy )?(iphone |s)(\d+) series$/);
 if(series) return test(new RegExp('\\b'+series[1]+series[2]+'\\b'));
 const escaped=target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return test(new RegExp('\\b'+escaped+'\\b(?! (?:pro|max|plus|mini|air|ultra)\\b)'));
}
