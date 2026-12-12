const CARD_FIELDS = 'name slug price comparePrice images colorGroups.images colorGroups.isDefault designColors.image designColors.isDefault designMode';
function card(p) { const {images=[],colorGroups=[],designColors=[],...rest}=p; const g=colorGroups.find(x=>x.isDefault)||colorGroups[0];const d=designColors.find(x=>x.isDefault)||designColors[0]; const primary=(p.designMode&&d?.image)||g?.images?.[0]||images[0]||d?.image;return {...rest,images:primary?[primary]:[],colorGroups:[],designColors:[]}; }
module.exports={CARD_FIELDS,card};
