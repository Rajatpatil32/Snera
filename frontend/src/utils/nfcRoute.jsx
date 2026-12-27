import React, { createContext, useContext, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { shoppingGuide } from '../data/shoppingGuide';
import { isNfcCart, isNfcEnquiryPage, isNfcProduct } from './whatsapp';
import { useCart } from '../context/CartContext';

const Context = createContext(null);
const canonicalPath = path => path.replace(/\/$/, '');
export function NfcRouteProvider({ children }) {
  const { pathname, search } = useLocation();
  const { items } = useCart();
  const path = canonicalPath(pathname);
  // The server snapshot can identify a tagged product whose slug does not contain NFC.
  const [record, setRecord] = useState(() => {
    const snapshotPath = document.querySelector('[data-snera-nfc-product]')?.getAttribute('data-snera-nfc-product');
    return snapshotPath === path ? {path, tech:true} : null;
  });
  const guide = /^\/(?:shop|collection\/gifts)$/i.test(path) && shoppingGuide(new URLSearchParams(search).get('q'));
  const nfcSearch = guide && (guide[0].startsWith('/personalised-nfc') || guide[0] === '/build-your-nfc-pack');
  const tech = Boolean(nfcSearch) || isNfcEnquiryPage(pathname, search) ||
    (path.toLowerCase() === '/checkout' && isNfcCart(items)) || (record?.path === path && record.tech === true);
  useLayoutEffect(() => {
    if (tech) document.documentElement.dataset.sneraNfcPath = path;
    else delete document.documentElement.dataset.sneraNfcPath;
    // The static helper is shared with pages outside React. Refresh it on
    // same-path collection filters and when product metadata arrives.
    window.dispatchEvent(new Event('snera:help-route'));
    return () => {delete document.documentElement.dataset.sneraNfcPath;};
  }, [path, search, tech]);
  return <Context.Provider value={{tech,setRecord}}>{children}</Context.Provider>;
}
export function useNfcEnquiryRoute() {
  const context = useContext(Context);
  const {pathname, search} = useLocation();
  return {pathname, search, tech: context?.tech || isNfcEnquiryPage(pathname,search)};
}
export function useNfcProductRoute(product) {
  const context = useContext(Context);
  const setRecord = context?.setRecord;
  const {pathname} = useLocation();
  const path = canonicalPath(pathname);
  const slug = product?.slug;
  const tech = isNfcProduct(product);
  useLayoutEffect(() => {
    if (setRecord && slug && path === '/product/'+slug) setRecord({path,tech});
  },[setRecord,path,slug,tech]);
}
