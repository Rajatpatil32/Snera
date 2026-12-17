import React from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import SEOHead from '../components/SEOHead';

export function OrderSuccessPage() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const orderNum = params.get('order') || '';
  const whatsapp = params.get('method') === 'whatsapp';
  // Old links, including WhatsApp requests, can be opened with any order number.
  // Only the successful checkout response supplies a matching confirmation.
  const confirmed = !!orderNum && !whatsapp && state?.confirmedOrder === orderNum;
  const title = confirmed ? 'Order confirmed' : whatsapp ? 'WhatsApp request' : 'Check order status';

  return (
    <>
      <SEOHead title={title + " | SNERA"} noindex={true} />
      <div style={{
        paddingTop:'var(--nav-h)',
        minHeight:'80vh',
        display:'flex',alignItems:'center',justifyContent:'center',
        textAlign:'center', padding:'var(--nav-h) 2rem 4rem'
      }}>
        <div style={{maxWidth:480}}>
          {confirmed && <div style={{
            width:72,height:72,borderRadius:'50%',
            background:'rgba(61,122,86,.12)',
            display:'flex',alignItems:'center',justifyContent:'center',
            margin:'0 auto 2rem'
          }}>
            <svg viewBox="0 0 24 24" style={{width:32,height:32,stroke:'var(--success)',fill:'none',strokeWidth:1.8}}>
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>}

          <h1 style={{fontFamily:'var(--serif)',fontWeight:300,fontSize:'clamp(2rem,4vw,3rem)',marginBottom:'.75rem'}}>
            {confirmed ? <>Order <em style={{fontStyle:'italic',color:'var(--accent)'}}>confirmed.</em></> : title}
          </h1>

          <p style={{fontSize:'.88rem',color:'var(--stone2)',lineHeight:1.8,marginBottom:'2rem'}}>
            {confirmed ? 'Thank you for your order! You can track its progress below.'
              : whatsapp ? 'Opening WhatsApp does not place or confirm a purchase. If you have a reference, check its current status below.'
              : 'Use your order number and the phone number or email you used at checkout to check your order.'}
          </p>

          {orderNum && (
            <div style={{
              background:'var(--off)',border:'1px solid var(--sand)',
              padding:'1.25rem 1.75rem',marginBottom:'2rem',
              display:'inline-block'
            }}>
              <div style={{fontSize:'.58rem',letterSpacing:'.22em',textTransform:'uppercase',color:'var(--stone)',marginBottom:'.35rem'}}>{whatsapp ? 'Reference' : 'Order Number'}</div>
              <div style={{fontFamily:'var(--serif)',fontSize:'1.5rem',fontWeight:400,letterSpacing:'.05em'}}>{orderNum}</div>
            </div>
          )}

          <div style={{display:'flex',gap:'1rem',justifyContent:'center',flexWrap:'wrap'}}>
            <Link to={orderNum ? `/track-order?order=${encodeURIComponent(orderNum)}` : '/track-order'} className="btn btn-outline">Track Order</Link>
            <Link to="/shop" className="btn btn-dark">Continue Shopping</Link>
          </div>
        </div>
      </div>
    </>
  );
}