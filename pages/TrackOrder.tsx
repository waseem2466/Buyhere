import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Package, Search, Truck, CheckCircle2, Clock, MessageCircle } from 'lucide-react';
import { Order } from '../types';
import { CURRENCY_SYMBOL, WHATSAPP_NUMBER, APP_NAME } from '../constants';
import { useAuth } from '../context/AuthContext';
import { storeService } from '../services/storeService';

const statusSteps: Order['status'][] = ['pending', 'confirmed', 'shipped', 'delivered'];

const TrackOrder: React.FC = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [orderQuery, setOrderQuery] = useState('');
  const [allKnownOrders, setAllKnownOrders] = useState<Order[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [matchedOrder, setMatchedOrder] = useState<Order | null>(null);
  const [searched, setSearched] = useState(false);

  const readLocalOrders = (): Order[] => {
    try {
      const local = localStorage.getItem('cached_orders');
      return local ? JSON.parse(local) : [];
    } catch {
      return [];
    }
  };

  const lookupOrder = (rawQuery: string, sourceOrders?: Order[]) => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return;
    setSearched(true);
    const pool = sourceOrders || (allKnownOrders.length > 0 ? allKnownOrders : readLocalOrders());
    const found = pool.find(
      (o) =>
        o.id.toLowerCase() === q ||
        o.customerPhone.replace(/\s+/g, '').toLowerCase().includes(q.replace(/\s+/g, ''))
    );
    setMatchedOrder(found || null);
  };

  useEffect(() => {
    let cancelled = false;
    const localList = readLocalOrders();
    setAllKnownOrders(localList);
    setRecentOrders(localList.slice(0, 5));

    const idParam = new URLSearchParams(location.search).get('id');
    if (idParam) {
      setOrderQuery(idParam);
      lookupOrder(idParam, localList);
    }

    if (user?.email) {
      storeService
        .getUserOrders(user.email)
        .then((remoteOrders) => {
          if (cancelled) return;
          const mergedMap = new Map<string, Order>();
          localList.forEach((o) => mergedMap.set(o.id, o));
          remoteOrders.forEach((o) => mergedMap.set(o.id, o));
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setAllKnownOrders(merged);
          setRecentOrders(merged.slice(0, 5));
          if (idParam) {
            lookupOrder(idParam, merged);
          }
        })
        .catch(() => {
          // Keep local cached fallback cleanly
        });
    }

    return () => {
      cancelled = true;
    };
  }, [location.search, user?.email]);

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    lookupOrder(orderQuery);
  };

  const whatsappStatusUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hello ${APP_NAME}, please check the status of my order${orderQuery.trim() ? `: #${orderQuery.trim()}` : '.'}`
  )}`;

  const currentStepIndex = matchedOrder ? statusSteps.indexOf(matchedOrder.status) : -1;

  return (
    <div className="pt-6 md:pt-8 pb-20 px-4 sm:px-6 max-w-4xl mx-auto min-h-screen">
      <div className="text-center mb-12 animate-fade-in-up">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 text-xs font-bold uppercase tracking-wider mb-4">
          <Truck size={14} /> Island-Wide Delivery Tracking
        </div>
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-4">Track Your Order</h1>
        <p className="text-gray-600 dark:text-gray-300 max-w-xl mx-auto">
          Enter your Order Reference ID or phone number used at checkout, or message our WhatsApp team directly for live courier updates.
        </p>
      </div>

      <form onSubmit={handleTrack} className="glass-panel p-4 sm:p-6 rounded-3xl flex flex-col sm:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            value={orderQuery}
            onChange={(e) => setOrderQuery(e.target.value)}
            placeholder="Order ID (e.g. order_ABC123) or Phone Number"
            className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white/60 dark:bg-white/10 text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 focus:ring-2 focus:ring-purple-500 outline-none text-sm"
          />
        </div>
        <button
          type="submit"
          className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm hover:opacity-95 transition-opacity"
        >
          Check Status
        </button>
      </form>

      {matchedOrder ? (
        <div className="glass-panel p-8 rounded-3xl space-y-6 mb-8 animate-fade-in-up">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-gray-200/50 dark:border-white/10">
            <div>
              <p className="text-xs uppercase font-bold text-gray-400 tracking-wider">Order Reference</p>
              <h2 className="text-xl font-bold font-mono text-gray-900 dark:text-white">#{matchedOrder.id}</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Placed on {new Date(matchedOrder.createdAt).toLocaleString()}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase font-bold text-gray-400 tracking-wider">Total</p>
              <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {CURRENCY_SYMBOL} {matchedOrder.total.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {statusSteps.map((step, idx) => {
              const reached = idx <= currentStepIndex;
              return (
                <div
                  key={step}
                  className={`p-4 rounded-2xl border text-center transition-all ${
                    reached
                      ? 'bg-purple-500/15 border-purple-500/40 text-purple-700 dark:text-purple-300'
                      : 'bg-white/30 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-400'
                  }`}
                >
                  <div className="flex justify-center mb-2">
                    {reached ? <CheckCircle2 size={20} /> : <Clock size={20} />}
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wider">{step}</p>
                </div>
              );
            })}
          </div>

          <div className="space-y-3 pt-2">
            {matchedOrder.items.map((item, i) => (
              <div key={i} className="flex items-center justify-between text-sm py-2 border-b border-gray-200/30 dark:border-white/5 last:border-0">
                <span className="text-gray-800 dark:text-gray-200 font-medium">
                  {item.title} <span className="text-gray-400">x{item.qty}</span>
                </span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {CURRENCY_SYMBOL} {(item.price_retail * item.qty).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : searched ? (
        <div className="glass-panel p-8 rounded-3xl text-center space-y-4 mb-8">
          <Package size={36} className="mx-auto text-gray-400" />
          <p className="text-gray-700 dark:text-gray-200 font-semibold">
            No local order record found on this device for "{orderQuery}".
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            If you ordered from another browser or want live courier tracking, ask our WhatsApp support team directly.
          </p>
          <a
            href={whatsappStatusUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#25D366] text-white font-bold text-sm hover:opacity-95 transition-opacity"
          >
            <MessageCircle size={18} /> Ask Status on WhatsApp
          </a>
        </div>
      ) : null}

      {recentOrders.length > 0 && (
        <div className="glass-card p-6 rounded-3xl mb-8">
          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-4">
            {user ? 'Your Recent Orders' : 'Recent Orders on This Device'}
          </h3>
          <div className="space-y-3">
            {recentOrders.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setOrderQuery(o.id);
                  setMatchedOrder(o);
                  setSearched(true);
                }}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-white/50 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border border-gray-200/70 dark:border-white/10 transition-colors text-left"
              >
                <div>
                  <p className="font-mono text-sm font-bold text-gray-900 dark:text-white">#{o.id}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {new Date(o.createdAt).toLocaleDateString()} • {o.items.length} item(s)
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                    {o.status}
                  </span>
                  <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mt-1">
                    {CURRENCY_SYMBOL} {o.total.toLocaleString()}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="text-center">
        <Link to="/shop" className="text-sm font-semibold text-purple-600 dark:text-purple-400 hover:underline">
          ← Back to Shop
        </Link>
      </div>
    </div>
  );
};

export default TrackOrder;
