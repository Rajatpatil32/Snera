import cubeKit from '../data/cubeKit.json';
import ChalisaCubeV3, {cubeId, cubeSlug} from '../components/ChalisaCubeV3';
import { collectionLabel } from '../utils/collectionLabel';
import { CopyChoice, offerLink, OptionFinder } from '../components/ProductChoice';
import PrintDemos, { bookSlug, printVideoSchemas, PrinterDemo } from '../components/PrintDemos';
import ProductAnswers from '../components/ProductAnswers';
import SneraLoader from '../components/SneraLoader';
import { ProductPreview } from '../components/ProductPreview';
import gravityKit from '../data/gravityKit.json';
import React, { useEffect, useState } from 'react';
import { useParams, Link, Navigate, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import API, { fmt, getImageUrl } from '../utils/api';
import SEOHead from '../components/SEOHead';
import { InvitationIdeas, StudioAnswers, WeddingMessageLink } from '../components/InvitationFeature';
import { Card, ShopByInterest } from '../components/ApprovedCatalogue';
import { isGiftItem } from '../utils/giftItems';
import useSEO from '../hooks/useseo';
import { useCart } from '../context/CartContext';
import { trackGrowth, useGrowthExposure } from '../utils/growth';
import { UnitOffer } from '../context/CartContext';
import { whatsAppLink, nfcWhatsAppLink, isNfcProduct } from '../utils/whatsapp';
import { useNfcProductRoute } from '../utils/nfcRoute';

const gravitySlug = 'self-centring-gravity-phone-holder-v2';

function BuyerReviews({id,onCount}) {
  const [rows,setRows]=useState([]);
  useEffect(()=>{
    if (!id) return;
    const controller=new AbortController();
    API.get('/orders/reviews/product/'+id,{signal:controller.signal}).then(({data})=>{
      if (!controller.signal.aborted && Array.isArray(data)) { setRows(data); onCount({id,count:data.length,latest:data[0]}); }
    }).catch(()=>{});
    return ()=>controller.abort();
  },[id,onCount]);
  return <section id="buyer-reviews" className="ap-section" style={{scrollMarginTop:100,lineHeight:1.7,overflowWrap:'anywhere'}}>
    {rows.length > 0 && <h2>Verified buyer reviews</h2>}
    {rows.map(({stars,text},i)=><article key={i} style={{marginBlock:16}}>
      <strong>Verified buyer · {stars}/5</strong><p>{text}</p>
    </article>)}
    <p>Already received yours? <Link style={{textDecoration:'underline'}} to="/track-order">Find your paid order to leave a review</Link>.</p>
  </section>;
}

function QuickQuestion({ product, draft }) {
  const [status, setStatus] = useState('idle');
  const lock = React.useRef(false);
  async function send(event) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = data.get('name').trim();
    const email = data.get('email').trim();
    const note = data.get('note').trim();
    if (name.length < 2) { setStatus('name'); return; }
    lock.current = true;
    setStatus('sending');
    try {
      const {data:result} = await API.post('/enquiries', {
        source:'contact', website:'', name, email, interest:'Product question',
        page:'/product/'+product.slug, message:[draft, note].filter(Boolean).join('\n').slice(0,1000)
      }, {timeout:25000});
      if (result?.ok !== true) throw Error('Delivery unconfirmed');
      form.reset();
      setStatus('sent');
      try { trackGrowth('enquiry', product._id, product.slug); } catch { /* Delivery is already confirmed. */ }
    } catch {
      setStatus('error');
      trackGrowth('enquiry_failed', undefined, product.slug);
    } finally { lock.current = false; }
  }
  const pending = status === 'sending';
  const field = {width:'100%',boxSizing:'border-box',padding:11,border:'1px solid #938c81',background:'white',color:'#222',borderRadius:7,fontSize:16};
  return <details style={{flexBasis:'100%',minWidth:0}}>
    <summary style={{cursor:'pointer',textDecoration:'underline',paddingBlock:12}}>Ask by email without leaving this page</summary>
    {status === 'sent' ? <p role="status">Enquiry received. SNERA will reply by email. <button type="button" onClick={()=>setStatus('idle')} style={{textDecoration:'underline'}}>Ask another question</button></p> :
    <form onSubmit={send} style={{display:'grid',gap:10,fontSize:14,lineHeight:1.6}}>
      <p style={{whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{draft}</p>
      <label>Your name<input name="name" autoComplete="name" style={field} minLength={2} maxLength={80} required disabled={pending}/></label>
      <label>Reply email<input type="email" name="email" autoComplete="email" style={field} maxLength={254} required disabled={pending}/></label>
      <label>Extra details or deadline (optional)<textarea name="note" style={field} rows={2} maxLength={Math.max(0,999-draft.length)} disabled={pending}/></label>
      {status === 'name' && <p role="alert">Please enter at least two characters for your name.</p>}
      {status === 'error' && <p role="alert">We couldn’t confirm delivery. Your details are still here. Retry or email contact@snera.in.</p>}
      <button type="submit" className="btn btn-dark" disabled={pending}>{pending?'Sending…':'Send my question'}</button>
    </form>}
  </details>;
}

function ProductEnquiry({ product, selection, qty = 1, link }) {
  const tech = isNfcProduct(product);
  const details = product.seoMeta?.enquiry;
  const url = 'https://snera.in/product/' + product.slug;
  const category = String(product.category || '');
  const [label, question, hint] =
    product.slug === gravitySlug ? ['Check phone fit', 'Can you check my phone and case dimensions and confirm the dispatch date?', 'Include your phone model and measurements with the case on. Mention side buttons near the rollers.'] :
    /\bconverter\b/i.test(product.name) ? ['Check my phone model', 'Can you confirm this style fits my current phone and explain what the kit includes?', 'For a fit check, share the exact Model Name from Settings → General → About. These kits change the look of the phone only.'] :
    tech ? ['Ask about NFC setup', 'Which phones can tap this and how do I set up my link?', 'Tell us what you want a tap to open, such as a profile or business page.'] :
    /keychain/i.test(product.name) ? ['Ask about this keychain', 'What are the dimensions and personalisation options?', 'For a gift or bulk order, mention the quantity and date you need it.'] :
    /3D (?:Car )?Frames?/i.test(category) || /3D (car |bike )?frame/i.test(product.name) ? ['Check frame details', 'Can you confirm the size, display format and available colours for this design?', 'Looking for another model or colour? Include it in your message.'] :
    /^(Anime|Just Mind Things|Outerwear)$/i.test(category) ? ['Get sizing help', 'Can you confirm the garment measurements for this design?', 'For help choosing a size, mention your usual size and preferred fit.'] :
    /Phone Cases/i.test(category) ? ['Check compatibility', 'Can you confirm compatibility with my device?', 'Include the full model name, including Pro, Max or Plus if applicable.'] :
    /Digital Video Invitations/i.test(category) || product.slug === 'personalized-video-invitation' ? ['Ask about this invitation', 'Which design suits my event and can it be ready by my deadline?', 'Mention your occasion, language and event date.'] :
    ['Ask about this product', '', 'If you need this by a particular date, mention it in your enquiry.'];
  const reviewedEnquiry = !tech && product.seoMeta?.preOrderAdvice && details?.label && details?.message;
  const message = reviewedEnquiry ? details.message : question ? 'Hi SNERA, I’m interested in ' + product.name + '. ' + question + '\n' + url :
    details?.message || 'Hi SNERA, can you help me with ' + product.name + '?\n' + url;
  const linked = !link ? message : message.includes(url) ? message.replace(url, () => link) : message + '\n' + link;
  const text = [tech ? linked.replace(/^Hi SNERA,/, 'Hi SNERA Tech Team,') : linked, selection && 'Selected option: ' + selection, qty > 1 && 'Quantity: ' + qty].filter(Boolean).join('\n');
  return <div style={{display:'flex',flexWrap:'wrap',gap:10,alignItems:'center',marginBlock:12}}>
    <p style={{flexBasis:"100%",fontSize:"0.92rem",lineHeight:1.5,margin:0}}>{hint}</p>
    <a href={(tech ? nfcWhatsAppLink : whatsAppLink)(text)} target="_blank" rel="noopener noreferrer"
      style={{display:'inline-flex',alignItems:'center',justifyContent:'center',minHeight:46,flex:'1 1 225px',
        textAlign:'center',padding:'10px 14px',borderRadius:10,color:'#fff',background:'#146442',fontWeight:600}}
      onClick={() => trackGrowth('whatsapp',product._id)}>{reviewedEnquiry ? details.label : label + ' on WhatsApp'}</a>
    {tech ? <><p style={{flexBasis:'100%',fontSize:13,margin:0}}>Chat with the SNERA tech team for NFC customisation. Open WhatsApp and press Send.</p>
      <Link to={/key[ -]?(?:chain|ring)/i.test(product.name) ? "/personalised-nfc#nfc-keychain" : "/personalised-nfc"} style={{textDecoration:'underline'}}>Explore personalised NFC options</Link></> :
      <><small style={{flexBasis:'100%'}}>Press Send in WhatsApp to share your question.</small><QuickQuestion product={product} draft={text}/>
      <Link to="/contact" state={{productDraft:text, productSlug:product.slug}}
        style={{display:'inline-flex',alignItems:'center',minHeight:44,textDecoration:'underline'}}>Edit message in full form</Link></>}
  </div>;
}

export default function ProductDetailPage() {
  const { slug } = useParams();
  return <ProductRoute key={slug} slug={slug}/>;
}

// These retired listings have alternatives, not equivalent replacement products.
// Never redirect a shopper or carry a size selection across different models.
function RetiredProductOptions({ slug }) {
  const linkStyle = { display:'inline-flex', alignItems:'center', justifyContent:'center', minHeight:44, textDecoration:'underline' };
  let options;
  switch (slug) {
    case 'casesafe-xmart-8k-borderless-tempered-glass-iphone-13-17-9217180074122':
      options = <>
        <p>This Xmart glass is unavailable. For a privacy screen, check your exact iPhone model in the options before ordering.</p>
        <Link style={linkStyle} to="/product/privacy-tempered-glass-screen-protector-for-iphone">Privacy tempered glass for iPhone 13–15 models</Link>
        <Link style={linkStyle} to="/collection/phone-cases-accessories?model=Screen+Protector&kind=accessory">Browse all screen protectors</Link>
      </>;
      break;
    case 'alpin-loop-for-apple-watch-rugged-stylish-band-for-adventurers':
      options = <>
        <p>This band is unavailable. Check the series and case size on the back of your Apple Watch before choosing a strap.</p>
        <Link style={linkStyle} to="/collection/phone-cases-accessories?model=Watch+Band&kind=accessory">Browse watch straps</Link>
      </>;
      break;
    case 'personalized-couple-phone-case-with-names-eyes-on-you-illustrated-design':
    case 'personalized-couple-phone-case-with-names-together-forever-illustrated-design':
      options = <>
        <p>This couple design is unavailable. Check which designs support two names and your exact phone model.</p>
        <Link style={linkStyle} to="/collection/browse-personalised-phone-cases">Browse personalised phone cases</Link>
      </>;
      break;
    case 'personalized-name-pink-girl-floral-phone-case':
    case 'personalized-pink-bow-girl-phone-case-with-name-floral-aesthetic-cover':
    case 'personalized-doctor-name-phone-case-custom-medical-cover':
      options = <>
        <p>This design is unavailable. Check your phone model and the artwork on each case before adding your name.</p>
        {slug !== 'personalized-doctor-name-phone-case-custom-medical-cover' &&
          <Link style={linkStyle} to="/product/cute-girl-pink-floral-custom-name-soft-case">See a different pink floral name case</Link>}
        <Link style={linkStyle} to="/collection/browse-personalised-phone-cases">Browse personalised phone cases</Link>
      </>;
      break;
    default:
      return null;
  }
  return <nav aria-label="Product alternatives" style={{ display:'grid', maxWidth:'48ch', margin:'0 auto 1rem', lineHeight:1.6 }}>{options}</nav>;
}

function ProductRoute({ slug }) {
  const [searchParams] = useSearchParams();
  const { search } = useLocation();
  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  useNfcProductRoute(product);
  useGrowthExposure('product', product?.slug === slug && product?._id, product?._id);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    window.scrollTo(0, 0);
    let retryTimer;
    const load = canRetry => API.get(`/products/${encodeURIComponent(slug)}?related=false`, { signal, timeout: canRetry ? 15000 : 5000 })
      .then(({ data }) => {
        if (signal.aborted) return;
        if (!data?.slug || !data.name || !Number.isFinite(data.price)) throw new Error('Incomplete product response');
        if (Array.isArray(data.sizes) && data.sizes.length) {
          data.sizes = data.sizes.filter(s => s != null && String(s).trim() && !/^(true|false)$/i.test(String(s).trim()));
          if (!data.sizes.length) data.invalidSizes = true;
        }
        // Design-mode products have a single composite image per colour.
        if (data.designMode && data.designColors?.length && !data.colorGroups?.length) {
          const colorGroups = data.designColors.map(c => ({
            name: c.name, hex: c.hex, images: c.image ? [c.image] : [],
            soldSizes: c.soldSizes || [], isDefault: c.isDefault,
          }));
          setProduct({ ...data, colorGroups });
        } else {
          setProduct(data);
        }
        setStatus('ready');
        // Recommendations must not keep customers or crawlers waiting for the
        // real price, stock, variant selectors and shopping controls.
        API.get(`/products/${encodeURIComponent(data.slug)}/related`, { signal, timeout:5000 })
          .then(({data: result}) => {
            if (!signal.aborted && Array.isArray(result?.relatedProducts)) {
              setProduct(current => current?.slug === data.slug ? {...current, relatedProducts: result.relatedProducts} : current);
            }
          }).catch(() => {});
      })
      .catch(error => {
        if (signal.aborted) return;
        const { status, headers } = error.response || {};
        // Retry this public read only. Respect throttling, Retry-After and
        // permanent failures, and never double a shopper's timeout.
        const transient = [502, 503, 504].includes(status) ||
          (!error.response && error.code === 'ERR_NETWORK' && navigator.onLine !== false);
        if (canRetry && transient && headers?.['retry-after'] == null) {
          retryTimer = setTimeout(() => load(false), 750);
          return;
        }
        setStatus([404, 410].includes(status) ? 'missing' : 'error');
      });
    load(true);
    return () => {
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [slug, attempt]);

  const retry = () => { setStatus('loading'); setAttempt(a => a + 1); };
  if (status === 'loading') return <ProductPreview><div style={{ paddingTop:'var(--nav-h)' }}><SneraLoader label="Loading product…"/></div></ProductPreview>;
  if (status === 'error') return (
    <ProductPreview retry={retry}>
      <div role="alert" style={{ padding: '5rem 1rem', textAlign: 'center' }}>
        Unable to load this product.{' '}
        <button className="ap-btn" onClick={retry}>Try again</button>
      </div>
    </ProductPreview>
  );
  if (!product) return (
    <div style={{ paddingTop:'var(--nav-h)', textAlign:'center', padding:'8rem 2rem' }}>
      <SEOHead title="Product not found | SNERA" description="This product is no longer available. Browse the SNERA collection." url={`https://snera.in/product/${slug}`} noindex={true} />
      <h1 style={{ fontFamily:'var(--serif)', fontSize:'2rem', fontWeight:300, marginBottom:'1rem' }}>Product not found</h1>
      {status === 'missing' && <RetiredProductOptions slug={slug}/>}
      <Link to="/shop" className="btn btn-dark">Back to Shop</Link>
    </div>
  );

  // A renamed product must retain variant and campaign parameters.
  if (product.slug && product.slug !== slug) return <Navigate replace to={`/product/${product.slug}${search}`}/>;

  if (product.productType === 'digital-invitation' || product.slug === 'personalized-video-invitation') return <InvitationProduct product={product}/>;

  // Changing a variant via a deep link does not need to fetch the product again.
  const colour = searchParams.get('colour');
  const size = searchParams.get('size');
  return <ProductView key={JSON.stringify([colour, size])} product={product} colour={colour} size={size}/>;
}

function InvitationProduct({ product }) {
  const image = getImageUrl(product.images?.[0]);
  const sm = product.seoMeta;
  const title = sm?.title || product.seo?.metaTitle || product.name + ' | SNERA';
  const description = sm?.description || product.seo?.metaDescription || product.description;
  const data = sm?.jsonLd?.product;
  const schemas = useSEO({
    type: 'product',
    product,
    primaryImage: sm?.images?.[0],
    productJsonLd: data?.offers?.availableDeliveryMethod?.endsWith?.('#DeliveryModeDirectDownload') ? data : null,
    breadcrumbs: sm?.breadcrumbs,
    pageUrl: '/product/' + product.slug,
    pageName: title,
    pageDescription: description,
  });
  return (
    <main style={{maxWidth:1120,margin:'0 auto',padding:'calc(var(--nav-h) + 2rem) 1.25rem 4rem'}}>
      <SEOHead title={title} description={description} schemas={schemas} canonical={sm?.canonical} noindex={sm?.indexable === false} product={{price:product.price,inStock:sm?.inStock}} url={`https://snera.in/product/${product.slug}`} image={sm?.og?.image || image} imageAlt={sm?.og?.imageAlt || product.name}/>
      <nav aria-label="Breadcrumb" style={{marginBottom:'1.5rem'}}><Link to="/shop">Shop</Link> / <Link to="/collection/digital-video-invitations">Digital video invitations</Link></nav>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',gap:'2rem',alignItems:'center'}}>
        {image && <img src={image} alt="Original wedding and celebration video invitation examples" style={{width:'100%',maxWidth:520,aspectRatio:'1/1',objectFit:'cover',borderRadius:12}}/>}
        <div>
          <p style={{color:'var(--accent)',fontSize:'.8rem',fontWeight:600,letterSpacing:'.12em',textTransform:'uppercase'}}>Digital product · No shipping</p>
          <h1 style={{fontFamily:'var(--serif)',fontSize:'clamp(2rem, 5vw, 3.5rem)',fontWeight:400,margin:'1rem 0'}}>{product.name}</h1>
          <p style={{fontSize:'1.15rem',fontWeight:600,marginBottom:'1rem'}}>Free preview · Standard HD MP4 price {fmt(product.price)}. Check your chosen design for its exact price.</p>
          <a className="btn btn-dark" href="/invitations/invitation-templates.html" style={{display:'inline-flex',maxWidth:'100%',whiteSpace:'normal',padding:'1rem 1.5rem',marginBottom:16}}>Choose a design and preview free</a>
          <StudioAnswers answers={sm?.studioAnswers}/>
          <p style={{lineHeight:1.75,marginBottom:'1rem'}}>{sm?.longDescription || product.description}</p>
          <ul style={{paddingLeft:'1.2rem',lineHeight:1.9,marginBottom:'1.4rem'}}><li>Regional and occasion-based invitation designs</li><li>Personalize names, dates, venue, photos and soundtrack</li><li>Preview free. Download the HD MP4 after payment and rendering.</li></ul>
          <p style={{marginBlock:16}}>Want a custom film? <a href="/custom-greetings" style={{textDecoration:"underline"}}>Watch 78 video samples and request a separate quote</a>.</p>
          <ProductEnquiry product={product}/>
          <CopyChoice url={offerLink(product)}/>
          <p style={{marginTop:'1rem'}}><a href="/invitations/index.html" style={{textDecoration:'underline'}}>Explore the online invitation maker</a> · <a href="/invitations/invitation-templates.html" style={{textDecoration:'underline'}}>Browse invitation templates</a> · <a href="/invitations/wedding-invitations.html" style={{textDecoration:'underline'}}>Wedding invitations</a> · <a href="/invitations/birthday-invitations.html" style={{textDecoration:'underline'}}>Birthday invitations</a> · <a href="/invitations/whatsapp-invitation-message.html" style={{textDecoration:'underline'}}>Invitation messages</a></p>
          <p style={{marginTop:'1rem',fontSize:'.85rem',color:'var(--stone)'}}>Pay securely with Razorpay in the invitation studio. This digital product is not added to the shipping cart.</p>
          <nav aria-label="Wedding invitation tools" style={{display:'flex', flexWrap:'wrap', gap:'8px 18px', marginTop:'1rem'}}>
            <a href="/invitations/weddings.html" style={{textDecoration:'underline'}}>Wedding websites with RSVP</a>
            <WeddingMessageLink/>
          </nav>
        </div>
      </div>
      <InvitationIdeas/>

      {!!sm?.faq?.length && <ProductAnswers product={product} rows={sm.faq}/>}
    </main>
  );
}

// Matches the order pricing service. An empty per-colour list falls back
// to product-wide stock, including on the first selection and colour changes.
function unavailableSizes(product, index) {
  const unavailable = product.colorGroups?.[index]?.soldSizes;
  return unavailable?.length ? unavailable : product.soldSizes || [];
}

function availableSize(product, index, preferred) {
  const sold = unavailableSizes(product, index);
  const choices = product.sizes || [];
  if (preferred && choices.includes(preferred) && !sold.includes(preferred)) return preferred;
  return choices.find(s => !sold.includes(s)) || '';
}

// Merchant links identify a specific offer. A sold-out offer must stay selected
// until the visitor chooses another one. Invalid links use the normal defaults.
function linkedChoice(product, colour, size) {
  const groups = product.colorGroups || [];
  const index = Number(colour);
  const validColour = colour !== null && String(index) === colour && Number.isInteger(index) && !!groups[index];
  const chosen = validColour ? index : Math.max(0, groups.findIndex(g => g.isDefault));
  const validSize = (validColour || colour === null) && product.sizes?.includes(size);
  if (validSize) return { colour: chosen, size };
  const preferred = availableSize(product, chosen);
  if (!validColour && !preferred && product.sizes?.length) {
    const other = groups.findIndex((_, i) => availableSize(product, i));
    if (other >= 0) return { colour: other, size: availableSize(product, other) };
  }
  return { colour: chosen, size: preferred };
}

function ProductView({ product, colour, size }) {
  const { dispatch, toast } = useCart();
  const navigate = useNavigate();
  const [choice, setChoice] = useState(() => linkedChoice(product, colour, size));
  const { colour: activeColour, size: selSize } = choice;
  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 2000);
    return () => clearTimeout(timer);
  }, [added]);

  const handleColourSwitch = (i) => {
    if (activeColour === i) return;
    setChoice({ colour: i, size: availableSize(product, i, selSize) });
    setActiveImg(0);
    setAdded(false);
  };

  const setSelSize = nextSize => {
    if (product.seoMeta?.optionImages || product.seoMeta?.optionPreviewImages) setActiveImg(0);
    setChoice({ colour: activeColour, size: nextSize });
    setAdded(false);
  };

  // ── Derive active images & sold-out sizes ──────────────────────────────────
  const hasGroups   = product.colorGroups?.length > 0;
  const activeGroup = hasGroups ? product.colorGroups[activeColour] : null;
  const showColour = activeGroup && !/^(default|new colou?r)$/i.test(activeGroup.name);
  const selectedPhoto = product.seoMeta?.optionImages?.[selSize];
  // The verified comparison gallery is representative only; keep both original photos
  // and use their own alt text, rather than naming it as the exact selected variant.
  const samplePhoto = product.seoMeta?.optionPreviewImages?.[selSize];
  const gallery = product.images || [];
  const images = selectedPhoto ? [selectedPhoto, ...gallery.slice(1)]
    : samplePhoto && gallery.includes(samplePhoto) ? [samplePhoto, ...gallery.filter(src => src !== samplePhoto)]
    : activeGroup?.images?.length ? activeGroup.images : gallery;
  const soldSizes   = unavailableSizes(product, activeColour);

  const isSold = (sz) => soldSizes.includes(sz);
  const requiresSize = (product.sizes || []).length > 0; // some gift items have no size/variant at all

  const unavailable = product.invalidSizes || product.seoMeta?.inStock === false || (requiresSize && (!selSize || isSold(selSize)));
  const clothing = ['Outerwear','Anime','Just Mind Things'].includes(product.category);
  const ordered = product.seoMeta?.sizes;
  const displaySizes = clothing && ordered?.length && ordered.length === product.sizes?.length &&
    product.sizes.every(sz => ordered.includes(sz)) ? ordered : product.sizes;
  // Keep the original colour identifier for checkout.
  const colourLabel = name => /^muti-colou?r$/i.test(name) ? 'Multicolour' : name;
  const fixedOption = product.sizes?.length === 1 && /^(standard|default title|one size)$/i.test(product.sizes[0]);
  const optionLabel = clothing ? 'Size' : 'Choose option';
  const choiceSummary = [showColour && colourLabel(activeGroup.name), !fixedOption && selSize].filter(Boolean).join(' · ');
  const nfcGift = product.category === 'Gifts' && /\bNFC\b/i.test(product.name);
  const sizeExtra = sz => Number(product.sizePricing?.find(row => row.size === sz)?.extraPrice) || 0;
  const adjusted = price => Math.round((Number(price) + sizeExtra(selSize)) * 100) / 100;
  const finalPrice = adjusted(product.price);
  const delivery = product.seoMeta?.standardDelivery;
  const subtotal = Math.round(finalPrice * qty * 100) / 100;
  const shipping = delivery && subtotal >= delivery.threshold ? 0 : delivery?.fee;
  const finalCompare = Number(product.comparePrice) > Number(product.price) ? adjusted(product.comparePrice) : null;

  // ── Add to cart ────────────────────────────────────────────────────────────
  const link = offerLink(product, activeColour, selSize);
  const addToCart = (checkout = false) => {
    if (unavailable) return;
    dispatch({
      type: 'ADD',
      payload: {
        product: {
          ...product,
          images: images.length ? images : product.images,
        },
        size: requiresSize ? selSize : null,
        qty,
        price: finalPrice, // size-adjusted unit price
        // The chosen colour was never passed here, so colour variants merged and the order lost the colour.
        colour: activeGroup ? { name: activeGroup.name, hex: activeGroup.hex, image: images[0] } : undefined,
      },
    });
    if (checkout) {
      dispatch({ type: 'CLOSE' });
      navigate('/checkout');
      return;
    }
    dispatch({ type: 'OPEN' });
    toast(`${product.name}${showColour ? ` (${colourLabel(activeGroup.name)})` : ''} added`);
    setAdded(true);
  };

  // ── SEO ────────────────────────────────────────────────────────────────────
  // The API returns `seoMeta` (generated server-side from the real product data — the same
  // values baked into the prerendered HTML). Fallbacks keep older API versions working.
  const sm = product.seoMeta;
  const description = sm?.longDescription || product.description || '';
  const paragraphs = description.split(/[━─]{3,}|\n+/).map(text => text.trim()).filter(Boolean);
  const facts = sm?.facts || [
    { label: 'Fabric', value: product.fabric },
    { label: 'Care', value: product.careInstructions },
  ].filter(f => f.value);
  const tip = sm?.buyerTip;
  const faq = (sm?.faq || []).filter(f => f.a !== tip?.a);
  const related = product.relatedProducts || [];

  const crumbs = sm?.breadcrumbs || [
    { name: 'Home', url: '/' },
    { name: 'Shop', url: '/shop' },
    { name: product.name, url: `/product/${product.slug}` },
  ];

  const seoTitle = sm?.title || product.seo?.metaTitle || `${product.name} | SNERA`;
  const metaDescription = sm?.description || product.seo?.metaDescription
    || description.slice(0, 160) || `${product.name} | ${fmt(finalPrice)} | SNERA`;
  const ogImg = selectedPhoto || sm?.og?.image || getImageUrl(images[0]) || 'https://snera.in/images/og-image.webp';

  // Alt text: admin override / generated text from the server, with the old text as fallback.
  const altFor = (src, fallback) => selectedPhoto && selectedPhoto === src ? `${product.name} — ${selSize} design preview` : sm?.images?.find(i => i.url === getImageUrl(src))?.alt || fallback;

  // SEOHead only receives the values the server already validated (never the raw canonical override).
  const isPhotoCube = product._id === cubeId || product.slug === cubeSlug;
  const isMiniBook = product.slug === bookSlug;
  const isGravityHolder = product.slug === gravitySlug && product.category === 'Gifts';
  const preOrder = isPhotoCube || isGravityHolder && (sm?.preOrder ?? product.tags?.includes('made to order'));
  const showMechanism = isGravityHolder && activeImg === 'demo';
  const headProduct = sm
    ? { price: finalPrice, inStock: !unavailable, preOrder, seo: { metaTitle: sm.title, metaDescription: sm.description, keywords: sm.keywords, ogTitle: sm.og?.title, ogDescription: sm.og?.description } }
    : { ...product, price: finalPrice, inStock: !unavailable, preOrder };

  // Keep product JSON-LD in sync with the server-generated metadata.
  const schemas = useSEO({
    type: 'product',
    product,
    primaryImage: sm?.images?.[0],
    productJsonLd: sm?.jsonLd?.product,
    breadcrumbs: crumbs,
    pageUrl: `/product/${product.slug}`,
    pageName: seoTitle,
    pageDescription: metaDescription,
  });

  const showPrinter = isPhotoCube || isMiniBook || isGravityHolder ||
    /3d[ -]?print/i.test([product.name,...(product.tags || [])].join(' '));
  const pageSchemas = isMiniBook ? [...schemas, ...printVideoSchemas()] :
    showPrinter ? [...schemas, printVideoSchemas()[1]] : schemas;
  return (
    <>
      <SEOHead
        title={seoTitle}
        description={metaDescription}
        url={`https://snera.in/product/${product.slug}`}
        canonical={sm?.canonical}
        noindex={sm?.indexable === false}
        image={ogImg}
        imageAlt={selectedPhoto ? altFor(selectedPhoto, product.name) : sm?.og?.imageAlt || product.name}
        product={headProduct}
        schemas={(sm?.devotional || sm?.photoGift || sm?.phoneGuide || /^(Anime|Just Mind Things)$/.test(product.category)) && sm.jsonLd?.faq ? [...pageSchemas, sm.jsonLd.faq] : pageSchemas}
      />

      <div style={{ paddingTop:'var(--nav-h)' }}>
        <div className="container" style={{ paddingTop:'.75rem' }}>
          <nav className="breadcrumb" aria-label="Breadcrumb" style={{ flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
            {crumbs.map((c, i) => (
              <React.Fragment key={c.url + i}>
                {i > 0 && <span aria-hidden="true">/</span>}
                {i === crumbs.length - 1
                  ? <span aria-current="page" style={{ color:'var(--ink)' }}>{collectionLabel(c.name)}</span>
                  : <Link to={c.url}>{collectionLabel(c.name)}</Link>}
              </React.Fragment>
            ))}
          </nav>
        </div>

        <div className="container" style={{ paddingBottom:'5rem' }}>
          <div className="snera-product-layout">

            {/* ── LEFT: images ── */}
            <div>
              {/* Main image */}
              <div style={{ aspectRatio:(sm?.optionImages || isGravityHolder) ? '1/1' : '3/4', background:'var(--off)', overflow:'hidden', marginBottom:'.65rem', display:'flex', alignItems:'center', justifyContent:'center', position:'relative' }}>
                {showMechanism ? (
                  <video controls playsInline preload="none" poster="/gravity-v2/phone.webp" src="/gravity-v2/preview.mp4"
                    aria-label="CAD animation showing the V2 arms closing under the phone’s weight and opening as it lifts"
                    style={{width:'100%',height:'100%',objectFit:'contain'}}/>
                ) : images[activeImg] ? (
                  <img
                    src={getImageUrl(images[activeImg])}
                    alt={altFor(images[activeImg], `${product.name}${showColour ? ` — ${colourLabel(activeGroup.name)}` : ''} view ${activeImg+1}`)}
                    width={isGravityHolder ? 1680 : 900} height={isGravityHolder ? 1680 : 1200}
                    fetchpriority="high" loading="eager" decoding="async"
                    style={{ width:'100%', height:'100%', objectFit:'contain' }}
                  />
                ) : (
                  <span style={{ fontFamily:'var(--serif)', fontSize:'8rem', fontWeight:300, color:'rgba(28,27,24,.08)' }}>
                    {product.glyph || '◈'}
                  </span>
                )}
                {product.badge && !isGravityHolder && (
                  <span className={`prod-badge prod-badge-${product.badge.toLowerCase()}`} style={{ position:'absolute', top:'1rem', left:'1rem' }}>
                    {product.badge}
                  </span>
                )}

                {/* Colour name label overlay */}
                {showColour && (
                  <div style={{ position:'absolute', bottom:'1rem', right:'1rem', display:'flex', alignItems:'center', gap:'.45rem', background:'rgba(255,255,255,.92)', padding:'.35rem .65rem', backdropFilter:'blur(4px)' }}>
                    <span style={{ width:12, height:12, borderRadius:'50%', background:activeGroup.hex, border:'1px solid rgba(0,0,0,.18)', flexShrink:0 }}/>
                    <span style={{ fontSize:'.62rem', letterSpacing:'.1em', color:'var(--ink)', textTransform:'uppercase' }}>{colourLabel(activeGroup.name)}</span>
                  </div>
                )}
              </div>

              {sm?.imageNotice && <p style={{fontSize:'.86rem',lineHeight:1.5,marginBottom:'.65rem'}}>{sm.imageNotice}</p>}

              {/* Thumbnails for active colour */}
              {images.length > 1 && (
                <div style={{ display:'flex', gap:'.5rem', flexWrap:'wrap', marginBottom:'.65rem' }}>
                  {images.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveImg(i)}
                      aria-pressed={isGravityHolder ? i===activeImg : undefined}
                      style={{
                        width:64, height:isGravityHolder ? 64 : 86, overflow:'hidden', padding:0,
                        border: `1px solid ${i===activeImg ? 'var(--ink)' : 'var(--sand)'}`,
                        cursor:'pointer', background:'none', transition:'border-color var(--t)',
                      }}
                    >
                      <img src={getImageUrl(img)} alt={altFor(img, `${product.name}${showColour ? ` ${colourLabel(activeGroup.name)}` : ''} — view ${i + 1}`)} width="64" height="86" loading="lazy" decoding="async" style={{ width:'100%', height:'100%', objectFit:'contain' }}/>
                    </button>
                  ))}
                  {isGravityHolder && <button type="button" onClick={() => setActiveImg('demo')}
                    aria-label="Show CAD animation of the gravity mechanism" aria-pressed={showMechanism}
                    style={{width:64,height:64,lineHeight:1.45,fontSize:13,fontWeight:600,cursor:'pointer',background:'var(--off)',
                      border:`1px solid ${showMechanism ? 'var(--ink)' : 'var(--sand)'}`}}>
                    <span aria-hidden="true">▶</span><br/>Demo
                  </button>}
                </div>
              )}
            </div>

            {/* ── RIGHT: info ── */}
            <div style={{ display:'flex', flexDirection:'column', gap:'1.15rem', paddingTop:'1rem' }}>
              <div style={{ fontSize:'.58rem', letterSpacing:'.22em', textTransform:'uppercase', color:'var(--stone)' }}>
                {[collectionLabel(product.category), product.gender !== 'Unisex' && product.gender].filter(Boolean).join(' · ')}
              </div>

              <h1 style={{ fontFamily:'var(--serif)', fontWeight:300, fontSize:'clamp(1.5rem,3vw,2.5rem)', lineHeight:1.15, letterSpacing:'-.01em' }}>
                {sm?.h1 || product.name}
              </h1>

              {/* Price */}
              <div aria-live="polite" style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:'.9rem' }}>
                {isGravityHolder && <strong style={{fontSize:'.92rem'}}>Assembled desk holder{preOrder && !unavailable ? ' · Pre-order' : ''}</strong>}
                {isMiniBook && <strong style={{fontSize:'.92rem'}}>Printed keychain</strong>}
                <span style={{ fontSize:'1.2rem', fontWeight:500 }}>{fmt(finalPrice)}</span>
                {finalCompare && (
                  <span style={{ fontSize:'.9rem', color:'var(--stone)', textDecoration:'line-through' }}>{fmt(finalCompare)}</span>
                )}
                {finalCompare && (
                  <span style={{ fontSize:'.58rem', letterSpacing:'.14em', textTransform:'uppercase', fontWeight:600, padding:'.2rem .55rem', background:'var(--accent)', color:'var(--white)' }}>
                    {Math.round((1-finalPrice/finalCompare)*100)}% off
                  </span>
                )}
              </div>
              {isPhotoCube ? <div style={{paddingBlock:12,lineHeight:1.6}}>
                <p>{sm?.preOrderAdvice || 'Physical pre-order for India. This is a CAD preview. Print testing is pending. Check dispatch timing before payment.'}</p>
                <a href="#cube-motion" style={{textDecoration:'underline'}}>Watch the cube unfold</a>
                {' · '}<Link to={cubeKit.path} style={{textDecoration:'underline'}}>Buy the digital files · ₹{cubeKit.price}</Link>
              </div> : isGravityHolder ? (
                <div style={{background:'var(--off)',borderRadius:8,padding:'.8rem 1rem .35rem',fontSize:'.92rem',lineHeight:1.55}}>
                  <p style={{margin:0}}>{unavailable ? 'The assembled holder is currently unavailable.' :
                    sm?.preOrderAdvice || 'Check phone fit and dispatch timing before paying. The images are CAD previews.'}</p>
                  <Link to="/stl-files/gravity-phone-holder-v2" state={{product:product.slug}}
                    style={{display:'inline-flex',alignItems:'center',minHeight:44,textDecoration:'underline',fontWeight:600}}>
                    Print your own · ₹{gravityKit.price} STL and 3MF download
                  </Link>
                </div>
              ) : <p style={{fontSize:14,lineHeight:1.55,marginBlock:10,color:'var(--ink)'}}>
                {unavailable ? 'This selection is unavailable. Ask about another option.' :
                  sm?.madeToOrder ? 'Made to order. Ask us to confirm the design and dispatch date before paying.' :
                  sm?.faq?.find(row=>row.q==='How long does delivery take?')?.a}
              </p>}
              {!unavailable && <UnitOffer price={finalPrice}/>}
              {isMiniBook && (
                <div style={{background:'var(--off)',borderRadius:8,padding:'.75rem 1rem 0',fontSize:'.9rem',lineHeight:1.55}}>
                  <p style={{margin:0}}>The printed keychain and the digital files are sold separately.</p>
                  <nav aria-label="Hanuman Chalisa mini book" style={{display:'flex',flexWrap:'wrap',columnGap:18}}>
                    <a href="#print-videos" style={{display:'inline-flex',alignItems:'center',minHeight:44}}>Watch the keychain open</a>
                    <Link to="/stl-files/hanuman-chalisa-mini-book" state={{product:product.slug}} style={{display:'inline-flex',alignItems:'center',minHeight:44,fontWeight:600}}>
                      Print your own · ₹250 STL download
                    </Link>
                  </nav>
                </div>
              )}
              {sizeExtra(selSize) > 0 && (
                <p style={{ fontSize:'.68rem', color:'var(--stone2)', marginTop:'-.7rem' }}>
                  Includes +{fmt(sizeExtra(selSize))} for {selSize}
                </p>
              )}

              <div style={{ height:1, background:'var(--sand)' }}/>

              {tip?.a && <details id={tip.anchor || 'buyer-advice'} style={{scrollMarginTop:200,background:'var(--off)',padding:'0 1rem',borderRadius:8,fontSize:'.9rem',lineHeight:1.6}}>
                <summary style={{cursor:'pointer',fontWeight:600,paddingBlock:12}}>{tip.q}</summary>
                <p style={{paddingBottom:14}}>{tip.a}{tip.href && !isGravityHolder && <> <Link style={{textDecoration:'underline'}} to={tip.href}>{tip.label}</Link></>}</p>
              </details>}
              {/* ── Colour picker ── */}
              {hasGroups && (product.colorGroups.length > 1 || !/^(default|new colou?r)$/i.test(product.colorGroups[0].name)) && (
                <div>
                  <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'.65rem' }}>
                    <span style={{ fontSize:'.6rem', letterSpacing:'.18em', textTransform:'uppercase', color:'var(--stone)' }}>
                      Colour
                    </span>
                    <span style={{ fontSize:'.78rem', fontWeight:500, color:'var(--ink)' }}>
                      {colourLabel(activeGroup?.name) || ''}
                    </span>
                  </div>
                  <div style={{ display:'flex', gap:'.6rem', flexWrap:'wrap' }}>
                    {product.colorGroups.map((g, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleColourSwitch(i)}
                        aria-pressed={i === activeColour}
                        title={colourLabel(g.name)}
                        aria-label={`${colourLabel(g.name)}${i===activeColour?' (selected)':''}`}
                        style={{
                          display:'flex', flexDirection:'column', alignItems:'center', gap:'.35rem',
                          background:'transparent', border:'none', cursor:'pointer', padding:'.35rem',
                        }}
                      >
                        <span style={{
                          display:'block',
                          width:28, height:28, borderRadius:'50%', background:g.hex,
                          border: i===activeColour ? '2.5px solid var(--ink)' : '1.5px solid rgba(0,0,0,.2)',
                          boxShadow: i===activeColour ? '0 0 0 2px var(--white),0 0 0 3.5px var(--ink)' : 'none',
                          transition:'box-shadow .18s, border .18s, transform .18s',
                          transform: i===activeColour ? 'scale(1.12)' : 'scale(1)',
                        }}/>
                        <span style={{ fontSize:'.56rem', color: i===activeColour ? 'var(--ink)' : 'var(--stone)', letterSpacing:'.06em', whiteSpace:'nowrap' }}>
                          {colourLabel(g.name)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Size picker (only for products that actually have sizes/variants) ── */}
              {requiresSize && !fixedOption && (
              <div data-snera-buy="">
                <div style={{ fontSize:'.6rem', letterSpacing:'.18em', textTransform:'uppercase', color:'var(--stone)', marginBottom:'.6rem' }}>{optionLabel}
                  {clothing && <Link to="/size-guide" style={{marginLeft:12,fontSize:'.85rem',letterSpacing:0,textTransform:'none',textDecoration:'underline'}}>Check size guide</Link>}
                </div>
                {product.sizes.length > 12 ? (<>
                  <select aria-label={optionLabel} value={selSize} onChange={e => setSelSize(e.target.value)}
                    style={{ width:'100%', fontSize:16, minHeight:46, padding:'.75rem', border:'1px solid var(--sand)', background:'var(--card)', color:'var(--ink)' }}>
                    {!selSize && <option disabled value="">Out of stock</option>}
                    {displaySizes.map(sz => (
                      <option key={sz} disabled={isSold(sz)} value={sz}>
                        {sz}{sizeExtra(sz) > 0 ? ` (+${fmt(sizeExtra(sz))})` : ''}{isSold(sz) ? ' — Out of stock' : ''}
                      </option>
                    ))}
                  </select>
                  <OptionFinder key={activeColour} sizes={displaySizes} selected={selSize} sold={isSold}
                    price={sz => Number(product.price) + sizeExtra(sz)} onChoose={setSelSize}/>
                </>) : (
                <div style={{ display:'flex', gap:'.45rem', flexWrap:'wrap' }}>
                  {(displaySizes || []).map(sz => {
                    const extra = sizeExtra(sz);
                    return (
                    <div key={sz} style={{ position:'relative' }}>
                      <button
                        type="button"
                        onClick={() => !isSold(sz) && setSelSize(sz)}
                        disabled={isSold(sz)}
                        aria-pressed={selSize === sz}
                        style={{
                          minWidth:46, minHeight:46, maxWidth:'100%', padding:'.4rem .5rem', border:'1px solid',
                          fontSize:'.7rem', fontWeight:500, letterSpacing:'.04em',
                          display:'flex', alignItems:'center', justifyContent:'center',
                          cursor: isSold(sz) ? 'not-allowed' : 'pointer',
                          fontFamily:'var(--sans)',
                          background:  selSize===sz ? 'var(--ink)' : 'transparent',
                          color:       selSize===sz ? 'var(--white)' : isSold(sz) ? 'var(--sand2)' : 'var(--stone2)',
                          borderColor: selSize===sz ? 'var(--ink)' : 'var(--sand)',
                          opacity:     isSold(sz) ? .4 : 1,
                          textDecoration: isSold(sz) ? 'line-through' : 'none',
                          transition:'all var(--t)',
                        }}
                      >{sz}</button>
                      {extra > 0 && !isSold(sz) && (
                        <span style={{
                          position:'absolute', top:-8, right:-8, background:'var(--accent)', color:'var(--white)',
                          fontSize:'.52rem', fontWeight:600, padding:'.1rem .3rem', lineHeight:1.4, whiteSpace:'nowrap',
                        }}>+{fmt(extra)}</span>
                      )}
                    </div>
                    );
                  })}
                </div>
                )}
              </div>
              )}

              <p role="status" style={{ fontSize:'.82rem', margin:0, color:'var(--accent)' }}>
                {product.invalidSizes ? 'Please ask us to confirm the available sizes.' : unavailable ? (selSize ? `${selSize} is out of stock` : 'Out of stock') : preOrder ? 'Pre-order · CAD preview' : sm?.madeToOrder ? 'Made to order · Design preview' : 'In stock'}
              </p>

              {/* Customised gifts: set expectations before the buyer reaches checkout */}
              {(sm ? sm.customisable : isGiftItem(product)) && (
                <p style={{ fontSize:'.78rem', color:'var(--stone2)', background:'var(--off)', border:'1px solid var(--sand)', padding:'.75rem 1rem', marginBottom:'1rem', lineHeight:1.6 }}>
                  {isGravityHolder ? <>In the checkout customisation box, enter your phone model and its width, height and thickness in mm with the case on. Include the camera bump.</> :
                    nfcGift ? <>Have your link ready. Open it on another phone first to check what the recipient will see. <Link to="/build-your-nfc-pack" style={{textDecoration:'underline'}}>Compare NFC packs</Link></>
                    : <>If your design needs a name, text or photo, add the details at checkout or arrange to send them on WhatsApp.</>}
                </p>
              )}

              {!unavailable && Number.isFinite(shipping) && subtotal > 0 && (
                <div aria-live="polite" style={{fontSize:'.86rem',lineHeight:1.6}}>
                  {choiceSummary && <div><strong>Selected</strong> · {choiceSummary}</div>}
                  <strong>{fmt(subtotal + shipping)} estimated for {qty}</strong>
                  <span> · {shipping ? fmt(shipping) + ' standard shipping included' : 'Free standard shipping'} in India</span>
                  <div style={{fontSize:'.78rem'}}>Before discounts, for this selection alone. Final total at checkout.</div>
                </div>
              )}
              {sm?.preOrderAdvice && !isGravityHolder && !isPhotoCube && <p style={{fontSize:'.9rem',lineHeight:1.6,padding:'.75rem',background:'var(--off)',border:'1px solid var(--sand)',margin:0}}>{sm.preOrderAdvice}</p>}
              {/* ── Qty + Add to cart ── */}
              <div data-snera-buy="" style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:'.65rem' }}>
                <div style={{ display:'flex', alignItems:'center', border:'1px solid var(--sand)' }}>
                  <button type="button" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => qty>1 && setQty(q=>q-1)} style={{ width:44, height:44, display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1rem', color:'var(--stone2)', background:'none', border:'none', cursor:'pointer' }}>−</button>
                  <span style={{ width:42, textAlign:'center', fontSize:'.83rem', fontWeight:500, height:36, display:'flex', alignItems:'center', justifyContent:'center', borderLeft:'1px solid var(--sand)', borderRight:'1px solid var(--sand)' }}>{qty}</span>
                  <button type="button" aria-label="Increase quantity" disabled={qty >= 10} onClick={() => qty<10 && setQty(q=>q+1)} style={{ width:44, height:44, display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1rem', color:'var(--stone2)', background:'none', border:'none', cursor:'pointer' }}>+</button>
                </div>

                <button
                  type="button"
                  onClick={() => addToCart()}
                  disabled={unavailable}
                  style={{
                    flex:'1 1 145px', minHeight:48, padding:'.95rem',
                    background: added ? 'var(--success)' : !unavailable ? 'var(--ink)' : 'var(--sand)',
                    color:'var(--white)',
                    fontFamily:'var(--sans)', fontSize:'.68rem', fontWeight:500, letterSpacing:'.2em', textTransform:'uppercase',
                    border:`1px solid ${added ? 'var(--success)' : !unavailable ? 'var(--ink)' : 'var(--sand)'}`,
                    display:'flex', alignItems:'center', justifyContent:'center', gap:'.6rem',
                    cursor: !unavailable ? 'pointer' : 'not-allowed',
                    transition:'all var(--t)',
                  }}
                >
                  {added ? '✓ Added to Cart' : preOrder && !unavailable ? 'Add pre-order to cart' : 'Add to Cart'}
                </button>
              </div>

              <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:'6px 18px'}}>
                {!unavailable && (added ?
                  <Link to="/checkout" style={{fontWeight:600,textDecoration:'underline'}}>Go to checkout</Link> :
                  <button type="button" onClick={()=>addToCart(true)}
                    style={{flex:'1 1 170px',minHeight:46,padding:'10px 14px',border:'1px solid var(--ink)',fontWeight:600}}>
                    {preOrder ? 'Pre-order & check out' : 'Add & check out'}
                  </button>)}
                <CopyChoice key={link} url={link}/>
              </div>

              {!unavailable && !isNfcProduct(product) && !sm?.customisable && !/digital|personali[sz]ed|custom|photo upload|name plate|engraved/i.test(product.name) &&
                <details style={{fontSize:14,lineHeight:1.6,marginBlock:8}}>
                  <summary style={{cursor:'pointer',paddingBlock:8}}>Partial COD for standard orders</summary>
                  <p>Subject to confirmation. 50% advance, balance on delivery, ₹50 extra. Custom orders are excluded.</p>
                  <a href={whatsAppLink('Hi SNERA, is partial COD available for this standard item? Please confirm the total including the ₹50 fee. '+link)}
                    onClick={()=>trackGrowth('whatsapp',product._id)} target="_blank" rel="noopener noreferrer" style={{display:'inline-block',paddingBlock:10,textDecoration:'underline'}}>Check eligibility on WhatsApp</a>
                </details>}
              {reviews?.id === product._id && reviews?.count > 0 &&
                <div style={{marginTop:12,overflowWrap:'anywhere'}}>
                  {reviews.latest?.text && <blockquote style={{margin:0,lineHeight:1.6}}>
                    <strong>Latest verified buyer · {reviews.latest.stars}/5</strong>
                    <p>{reviews.latest.text}</p>
                  </blockquote>}
                  <a href="#buyer-reviews" style={{display:'inline-block',paddingBlock:12,textDecoration:'underline'}}>Read verified buyer reviews ({reviews.count})</a>
                </div>}
              {product.category === '3D Car Frames' && <details style={{marginBlock:12}}>
                <summary style={{cursor:'pointer',paddingBlock:10}}>Compare frame designs · 20 sec</summary>
                <video controls playsInline preload="none" poster="/car-frames.jpg" style={{width:'100%',maxHeight:420,background:'#111'}} aria-label="Ten SNERA frame designs, including BMW and illuminated borders" src="/car-frames.mp4"/>
                <p style={{fontSize:14,lineHeight:1.5}}>Collection examples. See the product photos above for this design.</p>
              </details>}
              <ProductEnquiry product={product} link={link} qty={qty} selection={[colourLabel(product.colorGroups?.[activeColour]?.name), selSize].filter(v => v && !/^(standard|one size|default(?: title)?|new colou?r)$/i.test(v)).join(' / ')}/>
              {isMiniBook && <PrintDemos bookOnly/>}
              {isPhotoCube && <section id="cube-motion" style={{scrollMarginTop:160}} aria-label="How the Hanuman photo cube opens">
                <ChalisaCubeV3/>
                <Link to={cubeKit.path} style={{textDecoration:'underline'}}>Print your own cube · V3 STL and 3MF files</Link>
              </section>}
              <PrinterDemo compact={!showPrinter}/>
              <div style={{ display:'flex', flexWrap:'wrap', gap:'.65rem 1.25rem', fontSize:'.8rem' }}>
                {!isPhotoCube && !isGravityHolder && (product.category === 'Gifts' || /3d[ -]?print/i.test([product.category,product.name,...(product.tags || [])].join(' '))) &&
                  <Link to="/stl-files" state={{product:product.slug}} style={{textDecoration:'underline'}}>{isMiniBook ? 'Request a custom STL design' : 'Request an STL file'}</Link>}
                {faq.length > 0 && <a href="#product-faq" style={{textDecoration:'underline'}}>Find an answer</a>}
                <Link to="/shipping-policy">Shipping policy</Link>
                <Link to="/refund-policy">Refund policy</Link>

              </div>
            </div>
          </div>

          {(paragraphs.length > 0 || facts.length > 0) && (
            <section className="snera-product-info" aria-labelledby="product-details">
              <h2 id="product-details">About this product</h2>
              {paragraphs.map((text, i) => <p key={i} className="product-desc">{text}</p>)}
              {facts.length > 0 && (
                <dl>
                  {facts.map(({ label, value }) => (
                    <React.Fragment key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              )}
            </section>
          )}

          {faq.length > 0 && <ProductAnswers product={product} rows={faq} link={link}/>}

          {sm?.topicSlugs?.length > 0 && <ShopByInterest matches={sm.topicSlugs}/>}
          <BuyerReviews key={product._id} id={product._id} onCount={setReviews}/>
          {related.length > 0 && (
            <section className="ap-section" aria-labelledby="related-products">
              <div className="ap-sh"><h2 id="related-products">More from SNERA</h2></div>
              <div className="ap-grid">
                {related.map(item => <Card key={item.slug} p={item}/>)}
              </div>
            </section>
          )}
        </div>
      </div>

      <style>{`
        .snera-product-layout { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(2rem,5vw,5rem); align-items:start; overflow-wrap:anywhere }
        .snera-product-layout a { text-decoration:underline; text-underline-offset:3px }
        .snera-product-info { max-width:800px; margin:clamp(2rem,5vw,4rem) auto 0; line-height:1.7; overflow-wrap:anywhere }
        .snera-product-info h2 { font:400 clamp(1.5rem,3vw,2rem)/1.2 var(--serif); margin-bottom:1rem }
        .snera-product-info p, .snera-product-info dl { color:var(--stone2); font-size:.9rem; margin:0 0 1rem }
        .snera-product-info dl { display:grid; grid-template-columns:minmax(0,28%) 1fr; gap:.65rem 1rem; margin-top:1.5rem }
        .snera-product-info dt { font-weight:500; color:var(--ink) }
        .snera-product-info dd { margin:0 }
        .snera-product-info details { border-bottom:1px solid var(--sand) }
        .snera-product-info summary { font-size:.9rem; cursor:pointer; padding:1rem 0; font-weight:500 }
        @media(max-width:768px) {
          .snera-product-layout { grid-template-columns:minmax(0,1fr); gap:1rem }
        }
      `}</style>
    </>
  );
}
