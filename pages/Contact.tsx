import React, { useState } from 'react';
import { Mail, Phone, MapPin, Send, CheckCircle2, MessageCircle } from 'lucide-react';
import { MAP_EMBED_URL, APP_NAME, CONTACT_EMAIL, CONTACT_PHONES, STORE_ADDRESS, WHATSAPP_NUMBER } from '../constants';

const Contact: React.FC = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text =
      `*Store Inquiry - ${APP_NAME}*%0a%0a` +
      `*Name:* ${encodeURIComponent(formData.name.trim())}%0a` +
      `*Email:* ${encodeURIComponent(formData.email.trim())}%0a` +
      `*Subject:* ${encodeURIComponent(formData.subject.trim())}%0a%0a` +
      `*Message:*%0a${encodeURIComponent(formData.message.trim())}`;

    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${text}`, '_blank', 'noopener,noreferrer');
    setSubmitted(true);
  };

  return (
    <div className="pt-6 md:pt-8 pb-20 px-4 sm:px-6 max-w-7xl mx-auto min-h-screen">
      <div className="text-center mb-16 animate-fade-in-up">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-cyan-300 text-xs font-bold uppercase tracking-wider mb-4">
          <MessageCircle size={14} /> Direct WhatsApp &amp; Kanthale HQ
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 dark:text-white mb-4">Get in Touch</h1>
        <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
          Have a question about power tools, sizing, bulk wholesale orders, or delivery? Chat with our Sri Lanka support team directly.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-12">
        {/* Contact Form */}
        <div className="glass-panel p-8 rounded-3xl h-fit animate-slide-in-right">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-6">Send us a Message</h2>
          {submitted && (
            <div className="mb-6 p-4 rounded-2xl bg-green-500/10 border border-green-500/30 text-green-700 dark:text-green-300 text-sm flex items-start gap-3">
              <CheckCircle2 className="shrink-0 mt-0.5" size={18} />
              <div>
                <p className="font-semibold">WhatsApp chat opened with your inquiry.</p>
                <p className="text-xs opacity-80 mt-1">
                  Prefer email?{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(formData.subject || `${APP_NAME} Inquiry`)}&body=${encodeURIComponent(formData.message)}`}
                    className="underline font-semibold"
                  >
                    Send directly to {CONTACT_EMAIL}
                  </a>
                </p>
              </div>
            </div>
          )}
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Name</label>
                <input 
                  required
                  type="text" 
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                  placeholder="Your Name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Email</label>
                <input 
                  required
                  type="email" 
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                  placeholder="hello@example.com"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Subject</label>
              <input 
                required
                type="text" 
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="How can we help?"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Message</label>
              <textarea 
                required
                rows={4}
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="Write your message here..."
              />
            </div>
            <button type="submit" className="w-full py-4 bg-gradient-to-r from-violet-600 to-cyan-500 text-white rounded-xl font-bold shadow-lg shadow-violet-500/20 hover:opacity-95 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2">
              <Send size={18} /> Send via WhatsApp
            </button>
          </form>
        </div>

        {/* Info & Map */}
        <div className="space-y-8 animate-fade-in-up">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="glass-card p-6 rounded-2xl flex flex-col items-center text-center hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
              <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center text-purple-600 dark:text-purple-300 mb-4">
                <Phone size={24} />
              </div>
              <h3 className="font-bold text-gray-800 dark:text-gray-100">Phone</h3>
              {CONTACT_PHONES.map((phone) => (
                <a
                  key={phone}
                  href={`tel:${phone.replace(/\s+/g, '')}`}
                  className="text-gray-500 dark:text-gray-400 text-sm mt-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                >
                  {phone}
                </a>
              ))}
            </div>
            <div className="glass-card p-6 rounded-2xl flex flex-col items-center text-center hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
              <div className="w-12 h-12 rounded-full bg-pink-100 dark:bg-pink-900/50 flex items-center justify-center text-pink-600 dark:text-pink-300 mb-4">
                <Mail size={24} />
              </div>
              <h3 className="font-bold text-gray-800 dark:text-gray-100">Email</h3>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-gray-500 dark:text-gray-400 text-sm mt-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors break-all"
              >
                {CONTACT_EMAIL}
              </a>
            </div>
          </div>

          <div className="glass-panel p-2 rounded-3xl h-80 relative overflow-hidden">
            <iframe
              title="Location"
              src={MAP_EMBED_URL}
              width="100%"
              height="100%"
              style={{ border: 0, borderRadius: '20px' }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            ></iframe>
            <div className="absolute bottom-4 left-4 right-4 glass-card p-4 rounded-xl flex items-start gap-3 backdrop-blur-md">
              <MapPin className="text-red-500 shrink-0 mt-1" size={20} />
              <div>
                <h4 className="font-bold text-gray-900 dark:text-white">{APP_NAME} HQ</h4>
                <p className="text-sm text-gray-600 dark:text-gray-300">{STORE_ADDRESS}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;