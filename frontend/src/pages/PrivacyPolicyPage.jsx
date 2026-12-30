import React, { useEffect } from 'react';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';
import { useGrowthChoice } from '../utils/growth';

export default function PrivacyPolicyPage() {
  const analytics = useGrowthChoice();
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const schemas = useSEO({
    type: 'webpage',
    pageUrl: '/privacy-policy',
    pageName: 'Privacy Policy & Data Choices | SNERA',
    pageDescription: 'Read SNERA\'s Privacy Policy — how we collect, use, and protect your personal information.',
    datePublished: '2025-05-01',
    breadcrumbs: [
      { name: 'Home', url: '/' },
      { name: 'Privacy Policy', url: '/privacy-policy' },
    ],
  });

  return (
    <>
      <SEOHead
        title="Privacy Policy | SNERA"
        description="Read SNERA's Privacy Policy — how we collect, use, and protect your personal information."
        url="https://snera.in/privacy-policy"
        schemas={schemas}
      />
    <div style={{ background: 'var(--white)', minHeight: '100vh', paddingTop: 'var(--nav-h)' }}>
      {/* Header */}
      <div style={{ background: 'var(--off)', borderBottom: '1px solid var(--sand)', padding: 'clamp(3rem,6vw,5rem) 0' }}>
        <div className="container">
          <span className="label">Legal</span>
          <h1 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: 'clamp(2rem,5vw,3.5rem)', letterSpacing: '-.01em', marginTop: '.5rem' }}>
            Privacy Policy
          </h1>
          <p style={{ fontSize: '.82rem', color: 'var(--stone2)', marginTop: '1rem' }}>
            Last updated 30 December 2026
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="container" style={{ padding: 'clamp(2.5rem,5vw,4rem) clamp(1.25rem,4vw,3rem)', maxWidth: '800px' }}>
        <PolicySection title="1. Information We Collect">
          <p>If you open online payment for a store order, this tab remembers the order number and time for up to seven days. This helps you check a payment after a refresh. To reopen an eligible order, enter the email or phone used at checkout. We check the payment status with Razorpay before offering a retry.</p>
          <p>If you choose to review the digital kit, we verify the purchase and save your public name, rating, feedback and permission to publish. Only approved reviews appear on the product page. Your order reference and payment information stay private.</p>
          <p>For digital kit orders, a private recovery code in your browser tab lets you recheck payment and download your files for seven days. We keep the order reference, licence, payment status and gateway identifiers to verify purchases and provide support. Our private admin inbox keeps website enquiries, including the message, supplied contact details, page and submission time, for 30 days to help us reply. Opening a WhatsApp link alone does not submit an enquiry. We collect information you provide directly to us when you place an order or contact us. This includes your name, email address, shipping address, phone number, and payment information.</p>
          <p>We also collect certain information automatically when you use our website, such as your IP address, browser type, pages viewed, and referring URLs.</p>
        </PolicySection>

        <PolicySection title="2. How We Use Your Information">
          <p>We use the information we collect to:</p>
          <ul>
            <li>Process and fulfill your orders</li>
            <li>Send order confirmations and shipping updates</li>
            <li>When checkout reminders are enabled, we use a temporary browser token to restart a 30-minute timer when you interact with the store. We may send one email about an unfinished checkout and copy the SNERA team. You can switch this off at checkout.</li>
            <li>Respond to your comments, questions, and customer service requests</li>
            <li>Send you marketing communications (with your consent)</li>
            <li>Monitor and analyze trends, usage, and activities on our website</li>
            <li>Detect and prevent fraudulent transactions and other illegal activities</li>
          </ul>
        </PolicySection>

        <PolicySection title="3. Sharing of Information">
          <p>We do not sell, trade, or rent your personal information to third parties. We may share your information with:</p>
          <ul>
            <li><strong>Payment processors:</strong> To handle payment transactions securely (e.g., Razorpay)</li>
            <li><strong>Shipping partners:</strong> To deliver your orders</li>
            <li><strong>Email service providers:</strong> To send order confirmations and communications</li>
            <li><strong>Analytics providers:</strong> To help us understand how customers use our website</li>
          </ul>
          <p>These third parties are obligated to keep your information confidential and may only use it for the purposes described above.</p>
        </PolicySection>

        <PolicySection title="4. Payment Security">
          <p>All payment information is processed through Razorpay, a PCI DSS-compliant payment gateway. We do not store your credit card or debit card details on our servers. Your payment information is encrypted and transmitted securely.</p>
        </PolicySection>

        <PolicySection title="5. Cookies">
          {analytics !== 'off' && <>
            <p><strong>Optional shop analytics are {analytics === 'allow' ? 'on' : 'off'} in this browser.</strong></p>
            <p>Shop analytics are optional. We remember your choice in this browser. In traffic-only mode, new opt-ins measure channel, public product and invitation page paths, invitation previews, customisation, HD video review and payment button clicks, shopping steps, payment attempts, failures, retries and confirmations, free STL clicks, website enquiry results and WhatsApp clicks without storing order IDs or contact details. In full growth mode, a random ID for this tab links the traffic channel, campaign label, page types, products viewed or added, enquiry and WhatsApp clicks, checkout starts and payment attempts to orders. The ID expires after 30 minutes without activity.</p>
            <p>Activity records expire after 90 days. We keep the tab ID with an order for 90 days, then remove that link during scheduled cleanup. Turn analytics off at the top of this page to stop future collection and clear your current tab ID. Declining does not affect checkout. This choice never signs you up for messages.</p>
          </>}
          <p>If you choose “Include Google”, Google Analytics uses cookies for up to 90 days to measure public store page views, product views, public sample previews and customisation clicks with new consent, cart additions, checkout starts, payment attempts and confirmations, website enquiries and WhatsApp clicks. Google receives page paths, product IDs and browser and device information. New opt-ins also report a recognised search or AI service name when available. We exclude the full referring URL, search text, invitation details and chat contents. The invitation studio, its editor and private guest pages do not load the Google tag. With Google enabled, SNERA counts Google tag load successes and failures by day for up to 90 days. These totals contain no visitor IDs or page addresses. We disable advertising features. Switch to SNERA only or turn analytics off here at any time. You can remove stored cookies in your browser.</p>
          <p>We use cookies and similar tracking technologies to track activity on our website and hold certain information. Cookies are files with a small amount of data that are sent to your browser from a website and stored on your device.</p>
          <p>You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent. However, if you do not accept cookies, some portions of our website may not function properly.</p>
        </PolicySection>

        <PolicySection title="6. Data Retention">
          <p>We retain your personal information for as long as necessary to fulfill the purposes outlined in this Privacy Policy, unless a longer retention period is required or permitted by law. Order records are typically retained for 7 years for legal and tax purposes.</p>
        </PolicySection>

        <PolicySection title="7. Your Rights">
          <p>You have the right to:</p>
          <ul>
            <li>Access the personal information we hold about you</li>
            <li>Request correction of inaccurate data</li>
            <li>Request deletion of your personal data</li>
            <li>Opt out of marketing communications at any time</li>
          </ul>
          <p>To exercise any of these rights, please contact us at the details provided below.</p>
        </PolicySection>

        <PolicySection title="8. Changes to This Policy">
          <p>We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new policy on this page and updating the "Last updated" date. We encourage you to review this Privacy Policy periodically.</p>
        </PolicySection>

        <PolicySection title="9. Contact Us">
          <p>If you have any questions about this Privacy Policy, please contact us:</p>
          <p><strong>Email:</strong> contact@snera.in</p>
          <p><strong>Address:</strong> SNERA, India</p>
        </PolicySection>
      </div>
    </div>
    </>
  );
}

function PolicySection({ title, children }) {
  return (
    <div style={{ marginBottom: '2.5rem', paddingBottom: '2.5rem', borderBottom: '1px solid var(--sand)' }}>
      <h2 style={{
        fontFamily: 'var(--serif)', fontWeight: 400, fontSize: 'clamp(1.1rem,2.5vw,1.4rem)',
        marginBottom: '1rem', color: 'var(--ink)'
      }}>
        {title}
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '.75rem', fontSize: '.85rem', color: 'var(--stone2)', lineHeight: 1.8 }}>
        {children}
      </div>
      <style>{`
        .policy-content ul { padding-left: 1.25rem; display: flex; flex-direction: column; gap: .4rem; list-style: disc; }
      `}</style>
    </div>
  );
}
