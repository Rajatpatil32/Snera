import GiftIcon from '../components/GiftIcon';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import API from '../utils/api';
import { matchesPhoneModel, phoneGroups } from '../components/phoneModels';
import { ProductPreview } from '../components/ProductPreview';
import SneraLoader from '../components/SneraLoader';
import packs from '../data/packs.json';
import SEOHead from '../components/SEOHead';
import { FilmShowcase, InvitationGallery, InvitationIdeas, StudioAnswers, WeddingMessageLink } from '../components/InvitationFeature';
import { Card, collectionUrl, CollectionShortcuts, PAGE_SIZE, pageNumber, pageUrl, productList } from '../components/ApprovedCatalogue';

// Match whole words independently so “3D frames” finds “3D car frame”.
const regionalTerms = new Map(Object.entries({
  'कार':'car','फ्रेम':'frame','कवर':'cover','केस':'case','आईफोन':'iphone','टीशर्ट':'tshirt',
  'कीचेन':'keychain','चाबी':'keychain','हनुमान':'hanuman','चालीसा':'chalisa','गिफ्ट':'gift',
  'शादी':'wedding','निमंत्रण':'invitation','वीडियो':'video','फोटो':'photo','shaadi':'wedding'
}));
function searchWords(value) {
  return value.toLowerCase().replace(/[०-९]/g,n=>String(n.charCodeAt(0)-2406))
    .split(/\s+/).map(w=>regionalTerms.get(w) ?? w).join(' ').replace(/\bt[\s-]?shirts?\b|\btees?\b/g, ' tshirt ')
    .replace(/\bpersonalized\b/g, 'personalised')
    .replace(/\bkey[ -]?(?:chain|ring)s?\b/g, 'keychain')
    .replace(/\b(?:convert|convertor)\b/g, 'converter')
    .replace(/\bx mart\b/g, 'xmart')
    .replace(/\b(frames|cases|covers|gifts|keychains|shirts|invitations|bikes|cars)\b/g, word => word.slice(0,-1))
    .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
}

export default function CollectionDetailPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const [c, setC] = useState(null);
  const [status, setStatus] = useState('loading');
  const sort = params.get('sort') || 'featured';
  const price = params.get('price') || '';
  const colour = params.get('colour') || '';
  const page = pageNumber(params);
  const q = params.get('q') || '';
  const model = params.get('model') || '';
  const kind = params.get('kind') || '';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setStatus('loading');
    setC(null);
    let retryTimer;
    async function load(canRetry) {
      try {
        const { data } = await API.get('/collections/slug/' + encodeURIComponent(slug), { params: { view: 'card' }, signal });
        if (signal.aborted) return;
        setC(slug === '3d-car-frames' ? {...data, name:'3D Frames'} : data);
        setStatus('ready');
      } catch (error) {
        if (signal.aborted) return;
        const statusCode = error.response?.status;
        const temporary = !error.response || [502, 503, 504].includes(statusCode);
        // Keep the page snapshot visible during a single network retry.
        if (canRetry && temporary && !error.response?.headers?.['retry-after']) {
          retryTimer = setTimeout(() => load(false), 1500);
          return;
        }
        setStatus(statusCode === 404 ? 'missing' : 'error');
      }
    }
    load(true);
    return () => {
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [slug]);

  // Normalize once per collection. Model matching can inspect every variant,
  // so only repeat it when the chosen phone or the collection changes.
  const items = useMemo(() => (slug === "gifts" ? [...packs, ...(c?.products || [])] : c?.products || []).map(product => ({
    product,
    colours: (product.colorGroups || []).map(g => g.name).filter(Boolean),
    search: new Set(searchWords([product.name, ...(product.tags || []), ...(product.sizes || []), product.category, ...(product.colorGroups || []).map(g => g.name)].join(' '))),
  })), [c, slug]);
  const colours = useMemo(() => [...new Set(items.flatMap(item => item.colours))], [items]);
  // Offer choices from the complete collection so a filter cannot hide its siblings.
  const phoneOptions = useMemo(() => slug === 'phone-cases-accessories'
    ? phoneGroups.flatMap(g => g.links).filter(link => items.some(({product}) =>
      matchesPhoneModel(product, link.model, link.kind))) : [], [items, slug]);
  const photoGifts = useMemo(() => slug === 'gifts'
    ? items.filter(({product}) => product.tags?.includes('photo gifts')) : [], [items, slug]);
  const inPhotos = slug === 'gifts' && params.get('section') === 'photo-gifts';
  const keychains = useMemo(() => slug === 'gifts'
    ? items.filter(({product}) => product.tags?.includes('keychains')) : [], [items, slug]);
  const nfcItems = useMemo(() => slug === 'gifts' ? items.filter(({product:p}) =>
    /\bnfc\b/i.test(p.name) || p.tags?.some(t => t.toLowerCase() === 'nfc')) : [], [items,slug]);
  const devotional = useMemo(() => slug === '3d-car-frames'
    ? items.filter(({product}) => product.tags?.includes('devotional')) : [], [items, slug]);
  const inDevotional = devotional.length > 0 && params.get('section') === 'devotional';
  const inNfc = slug === 'gifts' && params.get('section') === 'nfc';
  const inKeys = keychains.length > 0 && params.get('section') === 'keychains';
  const matches = useMemo(() => inPhotos ? photoGifts : inDevotional ? devotional : inNfc ? nfcItems : model && !inKeys
    ? items.filter(item => matchesPhoneModel(item.product, model, kind))
    : inKeys ? keychains : items, [items, inPhotos, photoGifts, model, kind, inKeys, keychains, inNfc, nfcItems, inDevotional, devotional]);

  const filtered = useMemo(() => {
    const terms = searchWords(q);
    const carsOnly = terms.includes('car') && !terms.some(term=>/^(?:(?:super|motor)?bike|motorcycle)$/.test(term));
    const results = matches.filter(item =>
      !(carsOnly && slug==='3d-car-frames' && (item.product.tags?.includes('devotional') ||
        /\b(?:(?:super|motor)[ -]?)?bikes?\b|\bmotor[ -]?cycles?\b/i.test(item.product.name))) &&
      terms.every(term => item.search.has(term) || (term.length >= 3 && [...item.search].some(word => word.startsWith(term)))) &&
      (!price || Number(item.product.price) <= Number(price)) &&
      (!colour || item.colours.includes(colour))
    ).map(item => item.product);
    if (sort === 'low') results.sort((a, b) => a.price - b.price);
    if (sort === 'high') results.sort((a, b) => b.price - a.price);
    if (sort === 'az') results.sort((a, b) => a.name.localeCompare(b.name));
    return results;
  }, [matches, q, price, colour, sort, slug]);

  if (status === 'loading') return <ProductPreview><div className="ap-wrap"><SneraLoader label="Loading collection…" skeleton/></div></ProductPreview>;
  if (!c && status !== 'missing') return <ProductPreview retry={() => window.location.reload()}>
    <div className="ap-wrap ap-status">Collection temporarily unavailable. <Link to="/shop">Browse shop</Link></div>
  </ProductPreview>;
  if (!c) return (
    <div className="ap-wrap ap-status">
      {status === 'missing'
        ? <><SEOHead title="Collection not found | SNERA" noindex/><p>Collection not found.</p></>
        : 'Collection temporarily unavailable.'}
      {' '}<Link to="/shop">Browse shop</Link>
    </div>
  );

  const sm = c.seoMeta;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const outOfRange = page > pages;
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasFilters = Boolean(params.has('section') || q || model || kind || price || colour || sort !== 'featured');
  const firstPage = page === 1 && !hasFilters;
  const singleInvite = firstPage && slug === 'digital-video-invitations' && items.length === 1;
  const path = collectionUrl(c);
  const canonical = pageUrl(sm?.canonical || `https://snera.in${path}`, hasFilters || outOfRange ? 1 : page);
  const noindex = hasFilters || outOfRange || !items.length || sm?.indexable === false;
  const title = inPhotos ? 'Personalised Photo Gifts | SNERA' : inNfc ? 'Personalised NFC Gifts & Keychains | SNERA' : (sm?.title || `${c.name} | SNERA`) + (page > 1 ? ` | Page ${page}` : '');
  const collection = sm?.jsonLd?.collection;
  const schemas = [sm?.jsonLd?.breadcrumb].filter(Boolean);
  const video = firstPage && !noindex && sm?.jsonLd?.video;
  if (video) schemas.push(video);
  if (collection && !noindex) {
    schemas.push({
      ...collection, '@id': `${canonical}#webpage`, url: canonical, name: title,
      mainEntity: productList(visible, filtered.length, page),
    });
  }

  // Keep a shopper's budget and sorting across sibling collections. A new
  // collection has its own models and colours, and always starts on page one.
  function destination(target, section) {
    const next = new URLSearchParams();
    if (section) next.set('section', section);
    if (price) next.set('price', price);
    if (sort !== 'featured') next.set('sort', sort);
    if (target === path && q) next.set('q', q);
    if (target === path && colour) next.set('colour', colour);
    return pageUrl(target, 1, next);
  }

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (key === 'model') {
      const selected = phoneOptions.find(link => link.model === value);
      if (selected?.kind) next.set('kind', selected.kind);
      else next.delete('kind');
    }
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  };

  return (
    <div className="ap-wrap">
      <SEOHead title={title} description={sm?.description || c.description || `Shop ${c.name} at SNERA.`}
        url={canonical} canonical={canonical} noindex={noindex} image={sm?.og?.image} schemas={schemas}/>
      <nav className="ap-crumb"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link> / {c.name}</nav>
      <div className="ap-head"><h1>{inPhotos ? 'Personalised Photo Gifts' : inDevotional ? 'Devotional 3D Frames' : inNfc ? 'NFC Gifts' : inKeys ? 'Keychains' : slug === 'gifts' ? 'Personalised gifts and keychains' : c.name}{model && !inNfc && !inKeys ? ` — ${model}` : null}{page > 1 ? ` · Page ${page}` : ''}</h1><p>{inPhotos ? 'Slide out a favourite photo, open a six-photo mini book or unfold 12 prints on your desk. Made to order with your photos. Images are design previews.' : inDevotional ? 'Made to order. Each image is a design preview. Confirm the finish and dimensions with SNERA before ordering.' : inNfc ? 'Share a profile, song or website with a tap. Choose a single NFC gift or build your own pack.' : inKeys ? 'Small 3D-printed gifts for keys, bags and everyday carry.' : sm?.intro || c.description}</p></div>
      {firstPage && !!sm?.giftGuides?.length && <nav aria-label="Gift ideas by occasion and recipient"
        style={{display:'flex',flexWrap:'wrap',columnGap:18,rowGap:8,marginBottom:20,lineHeight:1.7}}>
        {sm.giftGuides.map(g => <Link key={g.path} style={{textDecoration:'underline',textUnderlineOffset:3}} to={g.path}>{g.label}</Link>)}
      </nav>}
      {video && <figure style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:16,margin:'12px 0 24px'}}>
        <video controls muted playsInline preload="none" width="444" height="378" style={{width:'min(100%,250px)',height:'auto',borderRadius:12}}
          poster={video.thumbnailUrl} src={video.contentUrl} aria-label={video.name}/>
        <figcaption style={{flex:'1 1 230px',lineHeight:1.6}}><strong>{video.name}</strong><p>{video.description}</p></figcaption>
      </figure>}
      {firstPage && slug === 'digital-video-invitations' && <>
        {!!sm?.designChoices?.length && <nav aria-label="Compare invitation designs" style={{marginBottom:24}}>
          <h2 style={{fontFamily:'var(--serif)',fontSize:'1.5rem',marginBottom:12}}>Choose a video by occasion</h2>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 205px),1fr))',gap:12}}>
            {sm.designChoices.map(x=><a key={x.path} href={x.path} style={{padding:16,borderRadius:12,background:'var(--cream)',color:'inherit',lineHeight:1.5}}>
              <strong style={{display:'block',textDecoration:'underline'}}>{x.occasion} · {x.design}</strong>
              <span style={{fontSize:14}}>{x.tip}</span>
            </a>)}
          </div>
        </nav>}
        <StudioAnswers answers={sm?.studioAnswers}/>
        <InvitationGallery/><FilmShowcase/>
      </>}
      {sm?.guide && <details open={sm.guide.length < 550} style={{marginBottom:18,maxWidth:'72ch',lineHeight:1.6}}>
        <summary style={{cursor:'pointer'}}>Choosing from {c.name}</summary>
        {sm.guide.split(/\n\n+/).map((text, i) => <p key={i} style={{marginTop:10}}>{text}{i === 0 && slug === 'just-mind-things' && <Link to="/size-guide"> View size guide</Link>}</p>)}
      </details>}
      {!!sm?.shoppingLinks?.length && <details style={{marginBottom:18}}>
        <summary style={{cursor:'pointer'}}>{sm.shoppingHeading || 'Compare phone accessories'}</summary>
        <ul style={{lineHeight:1.8}}>{sm.shoppingLinks.map(x=><li key={x.path}><Link to={x.path}>{x.label}</Link></li>)}</ul>
      </details>}
      <CollectionShortcuts slug={slug} destination={destination}/>
      {slug === 'digital-video-invitations' && <nav aria-label="Invitation studio" style={{display:'flex', flexWrap:'wrap', gap:16, marginBottom:20, textDecoration:'underline'}}>
        <a href="/invitations/index.html">Open invitation studio</a>
        <a href="/invitations/invitation-templates.html">Compare video templates</a>
        <a href="/invitations/wedding-invitations.html">Wedding videos</a>
        <a href="/invitations/birthday-invitations.html">Birthday videos</a>
        <a href="/invitations/weddings.html">Wedding websites with RSVP</a>
        <a href="/invitations/whatsapp-invitation-message.html">WhatsApp invitation messages</a>
        <WeddingMessageLink/>
      </nav>}
      {['browse-bmw-car-frames','browse-fortuner-car-frames'].includes(slug) && <p style={{marginBottom:18}}>Printing a stand for your miniature? <Link style={{textDecoration:'underline'}} to="/stl-files">Request a custom STL design</Link>.</p>}
      {slug === 'browse-nfc-keychains' && <p style={{marginBottom:18}}>
        <Link className="ap-btn" to="/personalised-nfc#nfc-keychain">Customise an NFC keychain</Link>{' '}
        <Link className="ap-btn" to="/build-your-nfc-pack">Compare NFC pack sizes</Link>
      </p>}
      {inNfc && <p style={{marginBottom:18}}><a className="ap-btn" href={buildWhatsAppUrl('I would like help customising an NFC gift.', '/collection/gifts', {search:'?section=nfc'})} target="_blank" rel="noopener noreferrer" onClick={()=>trackGrowth('whatsapp')}>Ask the NFC tech team on WhatsApp</a></p>}
      {slug === 'gifts' && <p style={{marginBottom:18}}>Explore <Link style={{textDecoration:'underline'}} to="/personalised-nfc/business-card">NFC visiting cards</Link>, <Link style={{textDecoration:'underline'}} to="/personalised-nfc/google-review-stand">Google review stands</Link> and <Link style={{textDecoration:'underline'}} to="/personalised-nfc">personalised NFC gifts</Link>.</p>}
      {slug === 'gifts' && <p style={{marginBottom:18}}>Printing your own design? <Link style={{textDecoration:'underline'}} to="/stl-files">Request an STL file</Link> for a listed product or another idea.</p>}
      {devotional.length > 0 && <nav className="sn-gift-shortcuts" aria-label="Frame sections">
        <Link to={destination(path)} aria-current={!inDevotional ? 'page' : undefined}>All frames ({items.length})</Link>
        <Link to={destination(path, 'devotional')} aria-current={inDevotional ? 'page' : undefined}>Devotional frames ({devotional.length})</Link>
      </nav>}
      {(keychains.length > 0 || photoGifts.length > 0) && <nav aria-label="Gift sections" style={{display:'flex',flexWrap:'wrap',gap:10,marginBottom:20}}>
        <Link className="ap-btn" aria-current={!inNfc && !inKeys && !inPhotos ? 'page' : undefined} to={destination(path)}><GiftIcon name="gift"/>All gifts</Link>
        {photoGifts.length > 0 && <Link className="ap-btn" aria-current={inPhotos ? 'page' : undefined} to={destination(path, 'photo-gifts')}><GiftIcon name="gift"/>Personalised Photo Gifts ({photoGifts.length})</Link>}
        <Link className="ap-btn" aria-current={inKeys ? 'page' : undefined} to={destination(path, 'keychains')}><GiftIcon name="keychain"/>Keychains ({keychains.length})</Link>
        <Link className="ap-btn" aria-current={inNfc ? 'page' : undefined} to={destination(path, 'nfc')}><GiftIcon name="tap"/>NFC ({nfcItems.length})</Link>
      </nav>}
      <div className={singleInvite ? undefined : 'ap-layout'}>
        {!singleInvite && <aside className="ap-filter">
          {phoneOptions.length > 0 && <label>Phone or accessory
            <select value={model} onChange={e => updateFilter('model', e.target.value)}>
              <option value="">All models and accessories</option>
              {model && !phoneOptions.some(link => link.model === model) && <option value={model}>{model}</option>}
              {phoneOptions.map(link => <option key={link.model} value={link.model}>{link.label}</option>)}
            </select>
          </label>}
          <label>Search / model<input value={q} onChange={e => updateFilter('q', e.target.value)}/></label>
          <label>Maximum price
            <select value={price} onChange={e => updateFilter('price', e.target.value)}>
              <option value="">Any price</option>
              {[500, 1000, 1500, 2000, 3000].map(n => <option key={n} value={n}>₹{n}</option>)}
            </select>
          </label>
          {colours.length > 0 && <label>Colour
            <select value={colour} onChange={e => updateFilter('colour', e.target.value)}>
              <option value="">All colours</option>
              {colours.map(n => <option key={n}>{n}</option>)}
            </select>
          </label>}
          <button className="ap-btn" onClick={() => setParams(inPhotos ? {section:'photo-gifts'} : inDevotional ? {section:'devotional'} : inNfc ? {section:'nfc'} : inKeys ? {section:'keychains'} : {})}>
            Clear filters
          </button>
        </aside>}
        <div>
          {!singleInvite && <div className="ap-sort">
            <span>{filtered.length} {filtered.length === 1 ? 'product' : 'products'}</span>
            <select aria-label="Sort products" value={sort} onChange={e => updateFilter('sort', e.target.value === 'featured' ? '' : e.target.value)}>
              <option value="featured">Featured</option>
              <option value="az">Name A–Z</option>
              <option value="low">Price low to high</option>
              <option value="high">Price high to low</option>
            </select>
          </div>}
          <div className="ap-grid">
            {visible.map((p,i) => <Card priority={i<2} key={p._id || p.slug} p={p}/>)}
          </div>
          {!filtered.length && <p>No matching products.</p>}
          {outOfRange && <p>This page is no longer available. <Link to={path}>View all {c.name}</Link></p>}
          {!outOfRange && pages > 1 && (
            <nav className="ap-pages" aria-label="Collection pages">
              {page > 1 && <Link className="ap-btn" rel="prev" to={pageUrl(path, page - 1, params)}>Previous</Link>}
              <span aria-current="page">{page} / {pages}</span>
              {page < pages && <Link className="ap-btn" rel="next" to={pageUrl(path, page + 1, params)}>Next</Link>}
            </nav>
          )}
        </div>
      </div>
      {slug === 'digital-video-invitations' && <InvitationIdeas/>}
    </div>
  );
}

