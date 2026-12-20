import React, { useCallback, useEffect, useState, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Package, Search, Truck, CheckCircle2, Clock, MessageCircle, Phone, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { Order } from '../types';
import { CURRENCY_SYMBOL, WHATSAPP_NUMBER, APP_NAME } from '../constants';
import { useAuth } from '../context/AuthContext';
import { storeService } from '../services/storeService';
import { sanitizeOrderId } from '../utils/orderTracking';

const statusSteps: Order['status'][] = ['pending', 'confirmed', 'shipped', 'delivered'];

interface TrackedOrderView {
  id: string;
  status: Order['status'];
  total: number;
  paymentMethod?: 'cod' | 'paypal';
  paymentStatus?: 'unpaid' | 'paid';
  createdAt: string;
  updatedAt?: string;
  items: Array<{
    title: string;
    qty: number;
    price_retail: number;
    selectedSize?: string;
    selectedColor?: string;
    selectedMaterial?: string;
  }>;
  source: 'live' | 'local';
}

const TrackOrder: React.FC = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [orderQuery, setOrderQuery] = useState('');
  const [phoneQuery, setPhoneQuery] = useState('');
  const [allKnownOrders, setAllKnownOrders] = useState<Order[]>([]);
  const ordersRef = useRef<Order[]>([]);
  ordersRef.current = allKnownOrders;
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [matchedOrder, setMatchedOrder] = useState<TrackedOrderView | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [searched, setSearched] = useState(false);

  const readLocalOrders = (): Order[] => {
    try {
      const local = localStorage.getItem('cached_orders');
      return local ? JSON.parse(local) : [];
    } catch {
      return [];
    }
  };

  const toViewModel = (order: Order, source: 'live' | 'local'): TrackedOrderView => ({
    id: order.id,
    status: order.status,
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
    items: order.items.map((item) => ({
      title: item.title,
      qty: item.qty,
      price_retail: item.price_retail,
      selectedSize: item.selectedSize,
      selectedColor: item.selectedColor,
      selectedMaterial: item.selectedMaterial,
    })),
    source,
  });

  const fetchLiveTracking = useCallback(async (orderId: string, phone: string, silent = false) => {
    const cleanId = sanitizeOrderId(orderId);
    const digits = phone.replace(/\D/g, '');
    if (!cleanId || digits.length < 7) return null;

    if (!silent) {
      setLoadingLive(true);
      setTrackError('');
    }
    try {
      const res = await fetch('/api/track-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: cleanId, phone }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        order?: Omit<TrackedOrderView, 'source'>;
        error?: string;
      };
      if (!res.ok || !data.order) {
        if (!silent && data.error) {
          setTrackError(data.error);
        }
        return null;
      }
      const liveView: TrackedOrderView = { ...data.order, source: 'live' };
      setMatchedOrder(liveView);
      setTrackError('');
      return liveView;
    } catch {
      if (!silent) {
        setTrackError('Could not connect to live tracking server right now.');
      }
      return null;
    } finally {
      if (!silent) {
        setLoadingLive(false);
      }
    }
  }, []);

  const lookupOrder = useCallback(
    async (rawOrderQuery: string, rawPhoneQuery: string, sourceOrders?: Order[]) => {
      const cleanId = sanitizeOrderId(rawOrderQuery);
      const q = cleanId.toLowerCase();
      const phoneClean = rawPhoneQuery.trim();
      if (!q && !phoneClean) { setMatchedOrder(null); setSearched(true); setTrackError('Enter your order reference and checkout phone number.'); return; }

      setSearched(true);
      setTrackError('');

      const pool = sourceOrders || (ordersRef.current.length > 0 ? ordersRef.current : readLocalOrders());
      const phoneDigits = phoneClean.replace(/\D/g, '');
      const foundLocal = pool.find((o) => {
        if (q && o.id.toLowerCase() === q) return true;
        if (!q && phoneDigits.length >= 6) {
          return o.customerPhone.replace(/\D/g, '').endsWith(phoneDigits.slice(-9));
        }
        return false;
      });

      if (foundLocal) {
        setMatchedOrder(toViewModel(foundLocal, 'local'));
        const verifyPhone = phoneDigits.length >= 7 ? phoneClean : foundLocal.customerPhone;
        if (verifyPhone) {
          await fetchLiveTracking(foundLocal.id, verifyPhone, true);
        }
        return;
      }

      setMatchedOrder(null);
      if (cleanId && phoneDigits.length >= 7) {
        await fetchLiveTracking(cleanId, phoneClean, false);
      } else if (cleanId && phoneDigits.length < 7) {
        setTrackError('Enter the phone number used at checkout to verify and load live tracking from any device.');
      } else if (!cleanId && phoneDigits.length >= 7) {
        setTrackError('Enter your Order Reference ID alongside your phone number to look up remote orders.');
      }
    },
    [fetchLiveTracking]
  );

  useEffect(() => {
    let cancelled = false;
    const localList = readLocalOrders();
    setAllKnownOrders(localList);
    setRecentOrders(localList.slice(0, 5));

    const idParam = new URLSearchParams(location.search).get('id');
    if (idParam) {
      setOrderQuery(idParam);
      void lookupOrder(idParam, '', localList);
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
            void lookupOrder(idParam, '', merged);
          }
        })
        .catch(() => {
          // Keep local cached fallback cleanly
        });
    }

    return () => {
      cancelled = true;
    };
  }, [location.search, user?.email, lookupOrder]);

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupOrder(orderQuery, phoneQuery);
  };

  const whatsappStatusUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hello ${APP_NAME}, please check the status of my order${orderQuery.trim() ? `: #${sanitizeOrderId(orderQuery)}` : '.'}`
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
          Enter your Order ID and checkout phone number to check live delivery status from any phone or computer.
        </p>
      </div>

      <form onSubmit={handleTrack} className="glass-panel p-4 sm:p-6 rounded-3xl flex flex-col md:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            aria-label="Order reference ID"
            value={orderQuery}
            onChange={(e) => setOrderQuery(e.target.value)}
            placeholder="Order Reference ID (e.g. X7kP9m...)"
            className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white/60 dark:bg-white/10 text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 focus:ring-2 focus:ring-purple-500 outline-none text-sm font-mono"
          />
        </div>
        <div className="relative md:w-56">
          <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="tel"
            aria-label="Checkout phone number"
            autoComplete="tel"
            value={phoneQuery}
            onChange={(e) => setPhoneQuery(e.target.value)}
            placeholder="Phone (077 123 4567)"
            className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-white/60 dark:bg-white/10 text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 focus:ring-2 focus:ring-purple-500 outline-none text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loadingLive}
          className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {loadingLive ? <Loader2 size={16} className="animate-spin" /> : null}
          {loadingLive ? 'Checking...' : 'Check Status'}
        </button>
      </form>

      {loadingLive && <p role="status" className="mb-4 text-sm text-gray-600 dark:text-gray-300">Checking your order status...</p>}
      {matchedOrder ? (
        <div className="glass-panel p-8 rounded-3xl space-y-6 mb-8 animate-fade-in-up">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-gray-200/50 dark:border-white/10">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <p className="text-xs uppercase font-bold text-gray-400 tracking-wider">Order Reference</p>
                {matchedOrder.source === 'live' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    <ShieldCheck size={11} /> Live Verified
                  </span>
                )}
                {matchedOrder.paymentMethod === 'paypal' && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-300 text-[10px] font-bold uppercase">
                    PayPal {matchedOrder.paymentStatus === 'paid' ? 'Paid' : 'Pending'}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold font-mono text-gray-900 dark:text-white">#{matchedOrder.id}</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Placed on {new Date(matchedOrder.createdAt).toLocaleString()}
                {matchedOrder.updatedAt && matchedOrder.updatedAt !== matchedOrder.createdAt
                  ? ` · Updated ${new Date(matchedOrder.updatedAt).toLocaleString()}`
                  : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase font-bold text-gray-400 tracking-wider">Total</p>
              <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {CURRENCY_SYMBOL} {matchedOrder.total.toLocaleString()}
              </p>
            </div>
          </div>

          {matchedOrder.source === 'local' && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Showing information saved on this device. The current order status may have changed.</p>}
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
                <div>
                  <span className="text-gray-800 dark:text-gray-200 font-medium">
                    {item.title} <span className="text-gray-400">x{item.qty}</span>
                  </span>
                  {(item.selectedSize || item.selectedColor || item.selectedMaterial) && (
                    <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] text-gray-500 dark:text-gray-400">
                      {item.selectedSize && <span>Size: {item.selectedSize}</span>}
                      {item.selectedColor && <span>Color: {item.selectedColor}</span>}
                      {item.selectedMaterial && <span>Mat: {item.selectedMaterial}</span>}
                    </div>
                  )}
                </div>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {CURRENCY_SYMBOL} {(item.price_retail * item.qty).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : searched ? (
        <div role="status" className="glass-panel p-8 rounded-3xl text-center space-y-4 mb-8">
          {trackError ? (
            <AlertCircle size={36} className="mx-auto text-amber-500" />
          ) : (
            <Package size={36} className="mx-auto text-gray-400" />
          )}
          <p className="text-gray-700 dark:text-gray-200 font-semibold">
            {trackError || `No order record found for "${orderQuery}".`}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Double-check both your Order ID and checkout phone number, or ask our WhatsApp support team for instant courier updates.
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
                  setPhoneQuery(o.customerPhone);
                  setMatchedOrder(toViewModel(o, 'local'));
                  setSearched(true);
                  void fetchLiveTracking(o.id, o.customerPhone, true);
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
