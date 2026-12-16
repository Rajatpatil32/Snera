import SneraLoader from './components/SneraLoader';
import './styles/approved-store.css';
import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { CartProvider } from './context/CartContext';
// Layout
import Navbar      from './components/Navbar';
import Footer      from './components/Footer';
import CartDrawer  from './components/CartDrawer';
import EnquiryChat from './components/EnquiryChat';
import Toast       from './components/Toast';

// Public pages
import SeoLandingPage from './pages/SeoLandingPage';
import HomePage          from './pages/HomePage';
import ShopPage          from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage      from './pages/CheckoutPage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import TrackOrderPage    from './pages/TrackOrderPage';

// Policy pages
import PrivacyPolicyPage  from './pages/PrivacyPolicyPage';
import RefundPolicyPage   from './pages/RefundPolicyPage';
import TermsPage          from './pages/TermsPage';
import ContactPage        from './pages/ContactPage';
import ShippingPolicyPage from './pages/ShippingPolicyPage';
import AboutPage          from './pages/AboutPage';
import SizeGuidePage      from './pages/SizeGuidePage';
import CareGuidePage      from './pages/CareGuidePage';

// Admin pages
import NotFoundPage          from './pages/NotFoundPage';

import BlogListPage          from './pages/Bloglistpage';
import BlogDetailPage        from './pages/Blogdetailpage';
import CollectionDetailPage  from './pages/Collectiondetailpage';

// Admin screens are code-split: shoppers and crawlers never download the admin bundle.
const AdminHomepage = lazy(() => import('./pages/admin/AdminHomepage'));
const AdminCollectionsPage = lazy(() => import('./pages/admin/AdminCollectionsPage'));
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
// Storefront wrapper — includes Navbar, Footer, Cart
function StoreLayout({ children }) {
  return (
    <div className="approved-store">
      <Navbar />
      <main>{children}</main>
      <Footer />
      <CartDrawer />
      <EnquiryChat />   {/* guided "Tell us what you need" chat → WhatsApp, on every storefront page */}
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <CartProvider>
        <BrowserRouter>
          <Suspense fallback={<SneraLoader label="Loading page…"/>}>
          <Routes>

            {/* ── Public / Storefront ── */}
            <Route path="/" element={
              <StoreLayout><HomePage/></StoreLayout>
            }/>
            <Route path="/shop" element={
              <StoreLayout><ShopPage/></StoreLayout>
            }/>
            <Route path="/product/:slug" element={
              <StoreLayout><ProductDetailPage/></StoreLayout>
            }/>
            <Route path="/checkout" element={
              <StoreLayout><CheckoutPage/></StoreLayout>
            }/>
            <Route path="/order-success" element={
              <StoreLayout><OrderSuccessPage/></StoreLayout>
            }/>
            <Route path="/track-order" element={
              <StoreLayout><TrackOrderPage/></StoreLayout>
            }/>
            <Route path="/privacy-policy" element={
              <StoreLayout><PrivacyPolicyPage/></StoreLayout>
            }/>
            <Route path="/refund-policy" element={
              <StoreLayout><RefundPolicyPage/></StoreLayout>
            }/>
            <Route path="/terms" element={
              <StoreLayout><TermsPage/></StoreLayout>
            }/>
            <Route path="/contact" element={
              <StoreLayout><ContactPage/></StoreLayout>
            }/>
            <Route path="/about" element={
              <StoreLayout><AboutPage/></StoreLayout>
            }/>
            <Route path="/size-guide" element={
              <StoreLayout><SizeGuidePage/></StoreLayout>
            }/>
            <Route path="/care-guide" element={
              <StoreLayout><CareGuidePage/></StoreLayout>
            }/>
            <Route path="/shipping-policy" element={
              <StoreLayout><ShippingPolicyPage/></StoreLayout>
            }/>

            <Route path="/custom" element={<StoreLayout><SeoLandingPage/></StoreLayout>}/>
            <Route path="/custom/:slug" element={<StoreLayout><SeoLandingPage/></StoreLayout>}/>
            <Route path="/blog" element={<StoreLayout><BlogListPage/></StoreLayout>}/>
            <Route path="/blog/:slug" element={<StoreLayout><BlogDetailPage/></StoreLayout>}/>
            <Route path="/collection/:slug" element={<StoreLayout><CollectionDetailPage/></StoreLayout>}/>

            {/* ── Admin ── */}
            <Route path="/admin/login" element={<AdminLoginPage/>}/>

            {/* Admin layout with nested routes */}
            <Route path="/admin" element={<AdminLayout/>}>
              <Route index element={<Navigate to="dashboard" replace/>}/>
              <Route path="homepage" element={<AdminHomepage/>}/>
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
              <Route path="collections"        element={<AdminCollectionsPage/>}/>
              <Route path="collections/new"    element={<AdminCollectionFormPage/>}/>
              <Route path="collections/:id/edit" element={<AdminCollectionFormPage/>}/>
              <Route path="products/import"     element={<AdminProductImportPage/>}/>
              <Route path="seo"                  element={<AdminSeoPage/>}/>
            </Route>

            {/* Fallback — real 404, not a redirect. Better for SEO crawl budget. */}
            <Route path="*" element={
              <StoreLayout><NotFoundPage /></StoreLayout>
            }/>

          </Routes>
          </Suspense>
        </BrowserRouter>
      </CartProvider>
    </HelmetProvider>
  );
}