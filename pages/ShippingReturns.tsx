import React, { useState } from 'react';
import { Truck, RotateCcw, ShieldCheck, CreditCard, ChevronDown, MessageCircle } from 'lucide-react';
import { APP_NAME, CONTACT_EMAIL, CONTACT_PHONES, CURRENCY_SYMBOL, FLAT_SHIPPING_FEE_LKR, RETURN_WINDOW_DAYS, STORE_ADDRESS, WHATSAPP_NUMBER } from '../constants';

const faqs = [
  {
    q: 'How much is delivery and how long does it take across Sri Lanka?',
    a: `We offer island-wide delivery across Sri Lanka for a flat rate of ${CURRENCY_SYMBOL} ${FLAT_SHIPPING_FEE_LKR} per order. Same-day dispatch (0 handling days) with 1–2 business days delivery in Colombo & suburbs and 1–4 business days island-wide.`,
  },
  {
    q: 'What payment methods do you accept?',
    a: 'Checkout offers Cash on Delivery, Lanka QR / bank transfer arrangements through WhatsApp, and card or PayPal payment.',
  },
  {
    q: 'What is your return & exchange policy?',
    a: `Yes! We accept returns and exchanges within ${RETURN_WINDOW_DAYS} days of delivery for new, unused products in their original packaging (covering both defective and non-defective eligible items). There is no restocking fee (LKR 0).`,
  },
  {
    q: 'How and where do I return an item?',
    a: `You can return eligible items in person at our Kanthale store (${STORE_ADDRESS}) or contact us on WhatsApp (${CONTACT_PHONES[0]}) or email (${CONTACT_EMAIL}) within ${RETURN_WINDOW_DAYS} days to arrange a courier return or exchange.`,
  },
  {
    q: 'How do promo codes work?',
    a: 'Enter an active promo code at checkout and select Apply. Any applicable discount will appear in your order summary.',
  },
];

const ShippingReturns: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="pt-6 md:pt-8 pb-20 px-4 sm:px-6 max-w-5xl mx-auto min-h-screen">
      <div className="text-center mb-14 animate-fade-in-up">
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-4">
          Shipping, Returns &amp; FAQ
        </h1>
        <p className="text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
          Everything you need to know about island-wide delivery, payment methods, and buyer protection at {APP_NAME}.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-14">
        <div className="glass-card p-6 rounded-3xl">
          <Truck className="text-cyan-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Flat Rate {CURRENCY_SYMBOL} {FLAT_SHIPPING_FEE_LKR}</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            Island-wide Sri Lanka delivery in 1–4 business days (0-day dispatch handling).
          </p>
        </div>
        <div className="glass-card p-6 rounded-3xl">
          <CreditCard className="text-purple-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Flexible Pay</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            Pay with Cash on Delivery, Lanka QR, or card / PayPal checkout.
          </p>
        </div>
        <div className="glass-card p-6 rounded-3xl">
          <RotateCcw className="text-pink-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">{RETURN_WINDOW_DAYS}-Day Returns</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            Returns &amp; exchanges on new, unused items within {RETURN_WINDOW_DAYS} days — zero restocking fee, in-store or via courier.
          </p>
        </div>
        <div className="glass-card p-6 rounded-3xl">
          <ShieldCheck className="text-emerald-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Store Drop-Off &amp; Support</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            {STORE_ADDRESS} · {CONTACT_PHONES[0]} · {CONTACT_EMAIL}
          </p>
        </div>
      </div>

      <div className="glass-panel p-6 sm:p-8 rounded-3xl space-y-3 mb-12">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">Frequently Asked Questions</h2>
        {faqs.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={idx} className="rounded-2xl border border-gray-200/70 dark:border-white/10 overflow-hidden bg-white/40 dark:bg-white/5">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`shipping-faq-${idx}`}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full flex items-center justify-between p-5 text-left font-semibold text-gray-900 dark:text-white"
              >
                <span>{item.q}</span>
                <ChevronDown size={18} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              <div id={`shipping-faq-${idx}`} hidden={!isOpen} className="px-5 pb-5 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                {item.a}
              </div>
            </div>
          );
        })}
      </div>

      <div className="text-center glass-panel p-8 rounded-3xl">
        <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Still have questions?</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-5">
          Chat directly with our customer care team on WhatsApp.
        </p>
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi ${APP_NAME}, I have a question about shipping or returns.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-[#25D366] text-white font-bold text-sm shadow-lg hover:opacity-95 transition-opacity"
        >
          <MessageCircle size={18} /> Chat on WhatsApp
        </a>
      </div>
    </div>
  );
};

export default ShippingReturns;
