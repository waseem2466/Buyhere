import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, MessageCircle, ShieldCheck, Truck, CreditCard, QrCode, Banknote } from 'lucide-react';
import { APP_NAME, CONTACT_EMAIL, CONTACT_PHONES, STORE_ADDRESS, WHATSAPP_NUMBER, LOGO_URL } from '../constants';

const Footer: React.FC = () => {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <footer className="mt-20 border-t border-gray-200/50 dark:border-gray-700/50 bg-white/30 dark:bg-black/20 backdrop-blur-lg">
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="grid md:grid-cols-4 gap-8">
          
          <div className="col-span-1 md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-3 mb-4">
              <div className="h-11 px-2.5 py-1.5 rounded-xl bg-white/95 shadow-md ring-1 ring-black/5 dark:ring-white/15 flex items-center justify-center">
                {logoFailed ? <span className="text-sm font-extrabold text-slate-900">WR</span> : <img
                  onError={() => setLogoFailed(true)}
                  src={LOGO_URL}
                  alt={APP_NAME}
                  className="h-full w-auto object-contain"
                />}
              </div>
              <span className="text-xl font-bold text-gray-900 dark:text-white">{APP_NAME}</span>
            </Link>
            <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-xs leading-relaxed">
              Your premium destination for luxury fashion, footwear, handbags, household electricals, baby essentials, and everyday lifestyle collections.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/50 dark:bg-white/10 hover:bg-green-100 dark:hover:bg-green-900/30 text-gray-700 dark:text-gray-200 hover:text-green-600 dark:hover:text-green-400 transition-colors text-xs font-semibold"
              >
                <MessageCircle size={16} /> WhatsApp
              </a>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/50 dark:bg-white/10 hover:bg-purple-100 dark:hover:bg-purple-900/30 text-gray-700 dark:text-gray-200 hover:text-purple-600 dark:hover:text-purple-400 transition-colors text-xs font-semibold"
              >
                <Mail size={16} /> Email Us
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-bold text-gray-900 dark:text-white mb-4">Quick Links</h3>
            <ul className="space-y-3">
              <li><Link to="/shop" className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">Shop All</Link></li>
              <li><Link to="/track-order" className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">Track Order</Link></li>
              <li><Link to="/shipping-returns" className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">Shipping &amp; Returns</Link></li>
              <li><Link to="/contact" className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">Contact Us</Link></li>
              <li><Link to="/login" className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">My Account</Link></li>
              <li><Link to="/privacy" className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">Privacy Policy</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-gray-900 dark:text-white mb-4">Contact</h3>
            <ul className="space-y-4">
              <li className="flex items-start gap-3 text-gray-600 dark:text-gray-400">
                <MapPin size={20} className="text-purple-600 shrink-0 mt-0.5" />
                <span>{STORE_ADDRESS}</span>
              </li>
              <li className="flex items-start gap-3 text-gray-600 dark:text-gray-400">
                <Phone size={20} className="text-purple-600 shrink-0 mt-0.5" />
                <div className="flex flex-col">
                  {CONTACT_PHONES.map((phone) => (
                    <a key={phone} href={`tel:${phone.replace(/\s+/g, '')}`} className="hover:text-purple-600 dark:hover:text-purple-400 transition-colors">
                      {phone}
                    </a>
                  ))}
                </div>
              </li>
              <li className="flex items-center gap-3 text-gray-600 dark:text-gray-400">
                <Mail size={20} className="text-purple-600 shrink-0" />
                <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-purple-600 dark:hover:text-purple-400 transition-colors break-all">
                  {CONTACT_EMAIL}
                </a>
              </li>
            </ul>
          </div>

        </div>

        <div className="border-t border-gray-200/50 dark:border-gray-700/50 mt-12 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-gray-500 dark:text-gray-400 text-sm">
          <p>&copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10">
              <Truck size={12} className="text-cyan-500" /> Island-Wide Delivery
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10">
              <Banknote size={12} className="text-emerald-500" /> COD
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10">
              <QrCode size={12} className="text-orange-500" /> Lanka QR
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10">
              <CreditCard size={12} className="text-blue-500" /> PayPal
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10">
              <ShieldCheck size={12} className="text-purple-500" /> Verified Store
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;