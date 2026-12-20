import React, { useState } from 'react';
import { Truck, RotateCcw, ShieldCheck, CreditCard, ChevronDown, MessageCircle } from 'lucide-react';
import { APP_NAME, WHATSAPP_NUMBER } from '../constants';

const faqs = [
  {
    q: 'How long does delivery take across Sri Lanka?',
    a: 'Orders within Colombo & suburbs typically arrive in 1–2 business days. Outstation deliveries across Sri Lanka take 2–4 business days via our courier partners.',
  },
  {
    q: 'What payment methods do you accept?',
    a: 'Checkout offers Cash on Delivery, Lanka QR / bank transfer arrangements through WhatsApp, and card or PayPal payment.',
  },
  {
    q: 'Can I return or exchange an item?',
    a: 'Yes! Unused items in original packaging with tags intact can be exchanged or returned within 7 days of delivery if there is a manufacturing defect or sizing issue.',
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
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Fast Delivery</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            1–4 business days island-wide with doorstep courier tracking.
          </p>
        </div>
        <div className="glass-card p-6 rounded-3xl">
          <CreditCard className="text-purple-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Flexible Pay</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            Pay with Cash on Delivery, Lanka QR, or bank transfer.
          </p>
        </div>
        <div className="glass-card p-6 rounded-3xl">
          <RotateCcw className="text-pink-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">7-Day Returns</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            Easy size exchanges or defect replacements within 7 days.
          </p>
        </div>
        <div className="glass-card p-6 rounded-3xl">
          <ShieldCheck className="text-emerald-500 mb-3" size={26} />
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Verified Quality</h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            Every order is inspected before dispatch from our Kanthale hub.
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
