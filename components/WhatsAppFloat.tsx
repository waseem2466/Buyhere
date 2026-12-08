import React from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { WHATSAPP_NUMBER, APP_NAME } from '../constants';

const WhatsAppFloat: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/admin') || pathname === '/checkout') {
    return null;
  }

  const isProductPage = pathname.startsWith('/product/') || pathname.startsWith('/shop/');

  return (
    <a
      href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi ${APP_NAME}, I need help with an order or product.`)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className={`fixed ${isProductPage ? 'bottom-20 md:bottom-6' : 'bottom-4 sm:bottom-6'} right-4 sm:right-6 z-40 flex items-center gap-2 p-3 sm:px-4 sm:py-3 rounded-full bg-[#25D366] text-white font-bold text-sm shadow-2xl shadow-green-500/30 hover:scale-105 active:scale-95 transition-transform print:hidden`}
    >
      <MessageCircle size={20} />
      <span className="hidden sm:inline">Chat with Us</span>
    </a>
  );
};

export default WhatsAppFloat;
