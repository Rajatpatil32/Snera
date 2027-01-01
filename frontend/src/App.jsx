import dailyPaths from './data/dailyPaths.json';
import SneraLoader from './components/SneraLoader';
import { ProductPreview, ProductPreviewProvider } from './components/ProductPreview';
import './styles/approved-store.css';
import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { CartProvider } from './context/CartContext';
// Layout
import Navbar      from './components/Navbar';
import Footer      from './components/Footer';
import CartDrawer  from './components/CartDrawer';
import EnquiryChat from './components/EnquiryChat';
import GrowthConsent from './utils/growthConsent';
import { NfcRouteProvider } from './utils/nfcRoute';
import { useCheckoutActivity } from './utils/checkoutActivity';
import Toast       from './components/Toast';

// Keep the home screen in the entry bundle. Load other screens when visited.
import HomePage from './pages/HomePage';

const SeoLandingPage = lazy(() => import('./pages/SeoLandingPage'));
const ShopPage = lazy(() => import('./pages/ShopPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage').then(m => ({ default: m.OrderSuccessPage })));
const TrackOrderPage = lazy(() => import('./pages/TrackOrderPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const RefundPolicyPage = lazy(() => import('./pages/RefundPolicyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PackPage = lazy(() => import('./pages/PackPage'));
const MultiLinkCardPage = lazy(() => import('./pages/MultiLinkCardPage'));
const PersonalisedNfcPage = lazy(() => import('./pages/PersonalisedNfcPage'));
const DailyUsePage = lazy(() => import('./pages/DailyUsePage'));
const CubeKitPage = lazy(() => import('./pages/CubeKitPage'));
const GravityKitPage = lazy(() => import('./pages/GravityKitPage'));
const ChalisaKitPage = lazy(() => import('./pages/ChalisaKitPage'));
const StlPage = lazy(() => import('./pages/StlPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const ShippingPolicyPage = lazy(() => import('./pages/ShippingPolicyPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const SizeGuidePage = lazy(() => import('./pages/SizeGuidePage'));
const CareGuidePage = lazy(() => import('./pages/CareGuidePage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const BlogListPage = lazy(() => import('./pages/Bloglistpage'));
const BlogDetailPage = lazy(() => import('./pages/Blogdetailpage'));
const CollectionDetailPage = lazy(() => import('./pages/Collectiondetailpage'));

// Admin screens are code-split: shoppers and crawlers never download the admin bundle.
const AdminHomepage = lazy(() => import('./pages/admin/AdminHomepage'));
const AdminCollectionsPage = lazy(() => import('./pages/admin/AdminCollectionsPage'));
const AdminGrowthPage = lazy(() => import('./pages/admin/AdminGrowthPage'));
const AdminSeoPage = lazy(() => import('./pages/admin/AdminSeoPage'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminMailPage = lazy(() => import('./pages/admin/AdminMailPage'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminOrderDetailPage = lazy(() => import('./pages/admin/AdminOrderDetailPage'));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage'));
const AdminProductFormPage = lazy(() => import('./pages/admin/AdminProductFormPage'));
const AdminImagesPage = lazy(() => import('./pages/admin/AdminImagesPage'));
const AdminMockupsPage = lazy(() => import('./pages/admin/AdminMockupsPage'));
const AdminBlogPage = lazy(() => import('./pages/admin/Adminblogpage'));
const AdminBlogFormPage = lazy(() => import('./pages/admin/Adminblogformpage'));
const AdminCollectionFormPage = lazy(() => import('./pages/admin/Admincollectionsformpage'));
const AdminProductImportPage = lazy(() => import('./pages/admin/Adminproductimportpage'));

// Browsers can still have an older entry bundle open after a deployment.
// Offer a deliberate reload if a requested JS or CSS file is no longer available.
class ChunkBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError(error) {
    if (error?.name !== 'ChunkLoadError' && error?.code !== 'CSS_CHUNK_LOAD_FAILED') throw error;
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main>
        <ProductPreview retry={() => window.location.reload()}>
          <div role="alert" style={{ padding: '3rem', textAlign: 'center' }}>
            <p>This page could not load. Check your connection and reload to try again.</p>
            <button type="button" onClick={() => window.location.reload()}>Reload page</button>
          </div>
        </ProductPreview>
      </main>
    );
  }
}

// The standalone preview is shipped in the storefront build; the dedicated
// invitation service takes precedence at this URL once deployed on the VPS.
function InvitationStudioEntry() {
  React.useEffect(() => {
    window.location.replace('/invitations/index.html' + window.location.hash);
  }, []);
  return <main style={{padding:'2rem',textAlign:'center'}}>
    <p>Opening the invitation studio…</p>
    <a href="/invitations/index.html">Open video invitations</a>
  </main>;
}

function StoreLayout() {
  const {pathname,search} = useLocation();
  React.useLayoutEffect(() => {
    window.SneraMarket?.check();
  }, [pathname,search]);
  useCheckoutActivity();
  if (!window.SneraMarket?.isIndia?.() && dailyPaths.includes(pathname.toLowerCase().replace(/\/$/,''))) {
    return <NfcRouteProvider><div className="approved-store">
      <header className="ap-wrap" style={{padding:'1rem',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:12}}>
        <a href="/digital/custom-stl">SNERA · Digital shop</a>
        <button type="button" style={{minHeight:44,color:'#163f33',textDecoration:'underline'}} onClick={()=>window.SneraMarket?.setMarket('IN')}>Shopping in India?</button>
      </header>
      {process.env.REACT_APP_GROWTH_ENABLED !== 'false' && <GrowthConsent/>}
      <main><Suspense fallback={<SneraLoader label="Loading designs…"/>}><Outlet /></Suspense></main>
    </div></NfcRouteProvider>;
  }
  // Keep existing order access available without the domestic catalogue navigation.
  if (window.SneraMarket?.isInternational() && /^\/(track-order|order-success)\/?$/.test(pathname)) {
    return <NfcRouteProvider><div className="approved-store">
      <header className="ap-wrap" style={{padding:'1rem'}}><a href="/digital/stl-kit">SNERA · Digital shop</a></header>
      <main><Suspense fallback={<SneraLoader label="Loading order…"/>}><Outlet /></Suspense></main>
      <Toast />
    </div></NfcRouteProvider>;
  }
  return (
    <NfcRouteProvider><div className="approved-store">
      <Navbar />
      {process.env.REACT_APP_GROWTH_ENABLED !== 'false' && <GrowthConsent/>}
      <main>
        <Suspense fallback={<ProductPreview><SneraLoader label="Loading page…"/></ProductPreview>}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <EnquiryChat />   {/* guided "Tell us what you need" chat → WhatsApp, on every storefront page */}
      <Toast />
    </div></NfcRouteProvider>
  );
}

export default function App({ productPreview }) {
  return (
    <HelmetProvider>
      <CartProvider>
        <BrowserRouter>
          <ProductPreviewProvider initial={productPreview}>
          <ChunkBoundary>
            <Suspense fallback={<SneraLoader label="Loading page…"/>}>
              <Routes>

                <Route path="/invitations" element={<InvitationStudioEntry/>}/>
                <Route element={<StoreLayout/>}>
                  <Route path="/" element={<HomePage/>}/>
                  <Route path="/shop" element={<ShopPage/>}/>
                  <Route path="/product/:slug" element={<ProductDetailPage/>}/>
                  <Route path="/checkout" element={<CheckoutPage/>}/>
                  <Route path="/order-success" element={<OrderSuccessPage/>}/>
                  <Route path="/track-order" element={<TrackOrderPage/>}/>
                  <Route path="/privacy-policy" element={<PrivacyPolicyPage/>}/>
                  <Route path="/refund-policy" element={<RefundPolicyPage/>}/>
                  <Route path="/terms" element={<TermsPage/>}/>
                  <Route path="/personalised-nfc/multi-link-social-card" element={<MultiLinkCardPage/>}/>
                  <Route path="/personalised-nfc/business-card" element={<PersonalisedNfcPage/>}/>
                  <Route path="/personalised-nfc/google-review-stand" element={<PersonalisedNfcPage/>}/>
                  <Route path="/personalised-nfc" element={<PersonalisedNfcPage/>}/>
                  <Route path="/build-your-nfc-pack" element={<PackPage key="nfc" nfc/>}/>
                  <Route path="/build-your-bag-charm-pack" element={<PackPage key="charms"/>}/>
                  {dailyPaths.map(path=><Route key={path} path={path} element={<DailyUsePage/>}/>)}
                  <Route path="/stl-files" element={<StlPage/>}/>
                  <Route path="/stl-files/image-to-stl" element={<StlPage/>}/>
                  <Route path="/stl-files/replacement-parts" element={<StlPage/>}/>
                  <Route path="/stl-files/gravity-phone-holder-v2" element={<GravityKitPage/>}/>
                  <Route path="/stl-files/hanuman-chalisa-mini-book" element={<ChalisaKitPage/>}/>
                  <Route path="/stl-files/hanuman-chalisa-photo-cube" element={<CubeKitPage/>}/>
                  <Route path="/stl-files/keychains" element={<StlPage/>}/>
                  <Route path="/contact" element={<ContactPage/>}/>
                  <Route path="/about" element={<AboutPage/>}/>
                  <Route path="/size-guide" element={<SizeGuidePage/>}/>
                  <Route path="/care-guide" element={<CareGuidePage/>}/>
                  <Route path="/shipping-policy" element={<ShippingPolicyPage/>}/>
                  <Route path="/custom" element={<SeoLandingPage/>}/>
                  <Route path="/custom/:slug" element={<SeoLandingPage/>}/>
                  <Route path="/blog" element={<BlogListPage/>}/>
                  <Route path="/blog/:slug" element={<BlogDetailPage/>}/>
                  <Route path="/collection/:slug" element={<CollectionDetailPage/>}/>
                  <Route path="*" element={<NotFoundPage/>}/>
                </Route>

                {/* ── Admin ── */}
                <Route path="/admin/login" element={<AdminLoginPage/>}/>

                {/* Admin layout with nested routes */}
                <Route path="/admin" element={<AdminLayout/>}>
                  <Route index element={<Navigate to="dashboard" replace/>}/>
                  <Route path="homepage" element={<AdminHomepage/>}/>
                  <Route path="growth" element={<AdminGrowthPage/>}/>
                  <Route path="dashboard"              element={<AdminDashboard/>}/>
                  <Route path="mail" element={<AdminMailPage/>}/>
                  <Route path="orders"                 element={<AdminOrdersPage/>}/>
                  <Route path="orders/:id"             element={<AdminOrderDetailPage/>}/>
                  <Route path="products"               element={<AdminProductsPage/>}/>
                  <Route path="products/new"           element={<AdminProductFormPage/>}/>
                  <Route path="products/:id/edit"      element={<AdminProductFormPage/>}/>
                  <Route path="collections"            element={<AdminCollectionsPage/>}/>
                  <Route path="images"                 element={<AdminImagesPage/>}/>
                  <Route path="mockups"                element={<AdminMockupsPage/>}/>

                  <Route path="blog"               element={<AdminBlogPage/>}/>
                  <Route path="blog/new"           element={<AdminBlogFormPage/>}/>
                  <Route path="blog/:id/edit"      element={<AdminBlogFormPage/>}/>
                  <Route path="collections/new"    element={<AdminCollectionFormPage/>}/>
                  <Route path="collections/:id/edit" element={<AdminCollectionFormPage/>}/>
                  <Route path="products/import"     element={<AdminProductImportPage/>}/>
                  <Route path="seo"                  element={<AdminSeoPage/>}/>
                </Route>
              </Routes>
            </Suspense>
          </ChunkBoundary>
          </ProductPreviewProvider>
        </BrowserRouter>
      </CartProvider>
    </HelmetProvider>
  );
}

