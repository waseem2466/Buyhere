import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag, ChevronDown, Send, MapPin, CheckCircle2, ExternalLink, CreditCard, Banknote, QrCode, ShieldCheck, AlertCircle, Tag, Copy, Check, Printer } from 'lucide-react';
import { PayPalScriptProvider } from '@paypal/react-paypal-js';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { CURRENCY_SYMBOL, FLAT_SHIPPING_FEE_LKR, WHATSAPP_NUMBER, PAYPAL_CLIENT_ID, DEFAULT_LKR_PER_USD } from '../constants';
import { storeService } from '../services/storeService';
import { auth } from '../firebase';
import { StoreSettings, Coupon } from '../types';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import LuxuryPaymentCardPanel from '../components/LuxuryPaymentCardPanel';
import { fetchLiveLkrPerUsd } from '../utils/fx';
import { findInvalidCartOptions, getCartLineKey, StockValidationIssue, validateCartStock } from '../utils/cartStock';
import {
  calculateCouponDiscount,
  findChangedCartPrices,
  calculateFinalTotalLkr,
  convertLkrToUsd,
  getDiscountedUnitPrice,
} from '../utils/pricing';

const allowGuestCardCheckout =
  import.meta.env.VITE_PAYPAL_CARD_ENABLED === 'true' ||
  import.meta.env.VITE_FIREBASE_TARGET === 'test';

const Checkout: React.FC = () => {
  const { cart, cartTotal, clearCart, syncCartStock, syncCartPrices, toggleCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [liveProducts, setLiveProducts] = useState<import('../types').Product[]>([]);
  const [stockIssues, setStockIssues] = useState<StockValidationIssue[]>([]);
  const [stockError, setStockError] = useState('');
  const [priceChanged, setPriceChanged] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'cod' | 'lanka_qr' | 'paypal'>('cod');
  const [paypalError, setPaypalError] = useState('');
  const [pendingPayPalRecovery, setPendingPayPalRecovery] = useState<{
    orderID: string;
    capability: string;
    approved: boolean;
  } | null>(() => {
    try {
      const raw = sessionStorage.getItem('wr_pending_paypal_checkout');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { orderID?: string; capability?: string; approved?: boolean; createdAt?: number };
      if (
        parsed.approved &&
        parsed.orderID &&
        parsed.capability &&
        parsed.createdAt &&
        Date.now() - parsed.createdAt < 30 * 60 * 1000
      ) {
        return { orderID: parsed.orderID, capability: parsed.capability, approved: true };
      }
    } catch {
      // Ignore invalid session recovery state
    }
    return null;
  });
  const paypalCapabilityRef = useRef('');
  const [liveLkrPerUsd, setLiveLkrPerUsd] = useState<number>(DEFAULT_LKR_PER_USD);
  const [fxSource, setFxSource] = useState<'live' | 'fallback'>('fallback');
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState<{
    orderId: string;
    whatsappUrl: string;
    total: number;
    paymentMethod: 'cod' | 'paypal';
    paypalCaptureId?: string;
    amountUsd?: string;
    storeOrderId?: string;
    orderSaved: boolean;
    customerName: string;
    shippingAddress: string;
    createdAt: string;
    items: Array<{ title: string; qty: number; subtotal: number }>;
  } | null>(null);
  
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    postalCode: ''
  });

  // Pre-fill data if user is logged in
  useEffect(() => {
    storeService.getSettings()
      .then(setSettings)
      .catch(err => console.error("Checkout: failed to fetch settings:", err instanceof Error ? err.message : String(err)));

    storeService.getProductsWithStatus()
      .then((result) => {
        if (result.source !== 'live') return;
        setLiveProducts(result.products);
        const check = validateCartStock(latestStateRef.current.cart, result.products);
        setStockIssues(check.issues);
      })
      .catch(() => {
        // Non-blocking fallback
      });

    fetchLiveLkrPerUsd(DEFAULT_LKR_PER_USD)
      .then((fx) => {
        setLiveLkrPerUsd(fx.rate);
        setFxSource(fx.source);
      })
      .catch(() => {
        // Retain default rate
      });

    if (user) {
      let defaultAddr: { phone?: string; address?: string; city?: string; postalCode?: string } = {};
      try {
        const saved = localStorage.getItem(`wr_addresses_${user.uid}`);
        if (saved) {
          const list = JSON.parse(saved);
          const chosen = list.find((a: any) => a.isDefault) || list[0];
          if (chosen) defaultAddr = chosen;
        }
      } catch {
        // Ignore invalid localStorage
      }
      setFormData(prev => ({
        ...prev,
        name: prev.name || user.name || '',
        phone: prev.phone || defaultAddr.phone || '',
        address: prev.address || defaultAddr.address || '',
        city: prev.city || defaultAddr.city || '',
        postalCode: prev.postalCode || defaultAddr.postalCode || '',
      }));
    }
  }, [user]);

  const handleApplyCoupon = async () => {
    if (!couponCodeInput.trim()) return;
    setCouponError('');
    setCouponSuccess('');
    
    try {
      const coupon = await storeService.getCouponByCode(couponCodeInput);
      if (!coupon) {
        setCouponError('Invalid promo code. Please try again.');
        return;
      }
      if (!coupon.isActive) {
        setCouponError('This promo code is no longer active.');
        return;
      }
      if (coupon.minSpend && cartTotal < coupon.minSpend) {
        setCouponError(`Minimum purchase of ${CURRENCY_SYMBOL} ${coupon.minSpend.toLocaleString()} is required.`);
        return;
      }
      
      setAppliedCoupon(coupon);
      setCouponSuccess(`Promo code "${coupon.code}" applied!`);
    } catch (err) {
      setCouponError('Error verifying promo code.');
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCodeInput('');
    setCouponSuccess('');
    setCouponError('');
  };

  const discountAmount = calculateCouponDiscount(cartTotal, appliedCoupon);
  const finalTotal = calculateFinalTotalLkr(cartTotal, discountAmount);
  const estimatedUsd = convertLkrToUsd(finalTotal, liveLkrPerUsd);

  const latestStateRef = useRef({
    cart,
    cartTotal,
    discountAmount,
    finalTotal,
    appliedCoupon,
    formData,
    settings,
    user,
  });
  latestStateRef.current = {
    cart,
    cartTotal,
    discountAmount,
    finalTotal,
    appliedCoupon,
    formData,
    settings,
    user,
  };

  if (orderConfirmation) {
    return (
      <div className="pt-6 md:pt-8 pb-20 px-4 sm:px-6 max-w-xl mx-auto min-h-screen flex items-center justify-center">
        <div className="glass-panel p-8 md:p-10 rounded-3xl text-center space-y-6 w-full animate-fade-in-up">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-green-500/15 border border-green-500/30 flex items-center justify-center text-green-500">
            <CheckCircle2 size={36} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
              {orderConfirmation.paymentMethod === 'paypal' ? 'Payment Successful' : 'Your order request is ready'}
            </h2>
            {orderConfirmation.orderSaved && <div className="flex items-center justify-center gap-2 mt-2">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Reference ID: <span className="font-mono font-semibold text-purple-500">{orderConfirmation.orderId}</span>
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(orderConfirmation.orderId);
                    setCopiedOrderId(true);
                    setTimeout(() => setCopiedOrderId(false), 1800);
                  } catch {
                    // Ignore clipboard errors
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-[11px] font-bold text-slate-700 dark:text-gray-200 hover:bg-slate-200 dark:hover:bg-white/20 print:hidden"
                aria-label="Copy Order ID"
              >
                {copiedOrderId ? <><Check size={12} className="text-emerald-500" /> Copied</> : <><Copy size={12} /> Copy</>}
              </button>
            </div>}
            {orderConfirmation.paypalCaptureId && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                PayPal Transaction: <span className="font-mono">{orderConfirmation.paypalCaptureId}</span>
                {orderConfirmation.amountUsd ? ` ($${orderConfirmation.amountUsd} USD)` : ''}
              </p>
            )}
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-3">
              Items total: {CURRENCY_SYMBOL} {orderConfirmation.total.toLocaleString()}
            </p>
          </div>

          {/* Printable Receipt Summary */}
          <div className="text-left p-4 rounded-2xl bg-white/60 dark:bg-black/25 border border-gray-200/70 dark:border-white/10 text-xs space-y-2">
            <div className="flex justify-between text-gray-500 dark:text-gray-400">
              <span>Recipient</span>
              <span className="font-semibold text-gray-800 dark:text-gray-200">{orderConfirmation.customerName}</span>
            </div>
            <div className="flex justify-between gap-4 text-gray-500 dark:text-gray-400">
              <span className="shrink-0">Deliver To</span>
              <span className="font-semibold text-gray-800 dark:text-gray-200 text-right">{orderConfirmation.shippingAddress}</span>
            </div>
            <div className="border-t border-gray-200/60 dark:border-white/10 pt-2 space-y-1">
              {orderConfirmation.items.map((it, idx) => (
                <div key={idx} className="flex justify-between gap-3 text-gray-700 dark:text-gray-300">
                  <span className="truncate">{it.title} × {it.qty}</span>
                  <span className="font-semibold shrink-0">{CURRENCY_SYMBOL} {it.subtotal.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed print:hidden">
            {orderConfirmation.paymentMethod === 'paypal'
              ? orderConfirmation.orderSaved
                ? 'Your PayPal payment is confirmed. You can optionally send a copy of your receipt to our WhatsApp team.'
                : 'Your payment was captured, but the order could not be saved. Please send this receipt to our WhatsApp team and keep your transaction ID.'
              : orderConfirmation.orderSaved
                ? 'Send your order details on WhatsApp to request confirmation. Your bag will remain available until you clear it.'
                : 'Your request was not saved online. Send it on WhatsApp to reach the store; your bag will remain available.'}
          </p>
          <a
            href={orderConfirmation.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-4 bg-[#25D366] text-white rounded-xl font-bold text-base shadow-lg hover:shadow-green-500/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 print:hidden"
          >
            <Send size={18} /> {orderConfirmation.paymentMethod === 'paypal' ? 'Send Receipt via WhatsApp' : 'Confirm via WhatsApp'} <ExternalLink size={16} />
          </a>
          <div className="flex flex-wrap gap-2.5 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="py-3 px-4 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-white/10 transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Printer size={14} /> Print Receipt
            </button>
            {orderConfirmation.orderSaved && <button
              type="button"
              onClick={() => navigate(`/track-order?id=${encodeURIComponent(orderConfirmation.orderId)}`)}
              className="py-3 px-4 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-white/10 transition-colors"
            >
              Track Order
            </button>}
            {user && (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-white/10 transition-colors"
              >
                My Orders
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="flex-1 py-3 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 text-gray-800 dark:text-gray-100">
        <h2 className="text-2xl font-bold">Your cart is empty</h2>
        <button onClick={() => navigate('/shop')} className="text-purple-600 dark:text-purple-400 hover:underline">Go Shopping</button>
      </div>
    );
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const finalizeOrder = async (paymentMeta: {
    paymentMethod: 'cod' | 'paypal';
    paymentStatus: 'unpaid' | 'paid';
    paypalOrderId?: string;
    paypalCaptureId?: string;
    amountUsd?: string;
    storeOrderId?: string;
  }) => {
    const snap = latestStateRef.current;
    const fullAddress = [snap.formData.address.trim(), snap.formData.city.trim(), snap.formData.postalCode.trim()]
      .filter(Boolean)
      .join(', ');

    let createdOrder: { id: string } | null = paymentMeta.storeOrderId ? { id: paymentMeta.storeOrderId } : null;
    let orderSaved = Boolean(paymentMeta.storeOrderId);
    try {
      if (!createdOrder) {
      const result = await storeService.createOrder({
        items: snap.cart,
        total: snap.finalTotal,
        customerName: snap.formData.name,
        customerPhone: snap.formData.phone,
        shippingAddress: fullAddress,
        userEmail: snap.user?.email,
        status: paymentMeta.paymentStatus === 'paid' ? 'confirmed' : 'pending',
        couponCode: snap.appliedCoupon?.code || undefined,
        couponDiscount: snap.discountAmount || undefined,
        paymentMethod: paymentMeta.paymentMethod,
        paymentStatus: paymentMeta.paymentStatus,
        paypalOrderId: paymentMeta.paypalOrderId,
        paypalCaptureId: paymentMeta.paypalCaptureId,
      });
      createdOrder = result;
      orderSaved = result.persisted;
      }
    } catch (orderError) {
      console.warn("Could not save order details to database (operating in offline/resilient fallback mode):", orderError instanceof Error ? orderError.message : String(orderError));
    }

    if (orderSaved && createdOrder && snap.settings?.whatsappWebhookEnabled && snap.settings?.whatsappWebhookUrl) {
      try {
        await fetch(snap.settings.whatsappWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'order.created', order: createdOrder }),
        });
      } catch (webhookError) {
        console.error("Failed to push to automated WhatsApp agent webhook:", webhookError instanceof Error ? webhookError.message : String(webhookError));
      }
    }

    const itemsList = snap.cart.map(item => {
      const variantSpecs = [];
      if (item.selectedSize) variantSpecs.push(`Size: ${item.selectedSize}`);
      if (item.selectedColor) variantSpecs.push(`Color: ${item.selectedColor}`);
      if (item.selectedMaterial) variantSpecs.push(`Mat: ${item.selectedMaterial}`);
      const variantStr = variantSpecs.length > 0 ? ` (${variantSpecs.join(', ')})` : '';
      const unitPrice = getDiscountedUnitPrice(item.price_retail, item.discount);
      return `- ${item.title}${variantStr} (x${item.qty}) - ${CURRENCY_SYMBOL} ${Math.round(unitPrice * item.qty).toLocaleString()}`;
    }).join('\n');

    const paymentLine = paymentMeta.paymentMethod === 'paypal'
      ? `*Payment:* Paid via Card / PayPal (${paymentMeta.paypalCaptureId || paymentMeta.paypalOrderId || 'COMPLETED'})`
      : paymentMode === 'lanka_qr'
        ? '*Payment:* Lanka QR / Bank Transfer (via WhatsApp)'
        : '*Payment:* Cash on Delivery';
    const message = [
      '*New Order Request*',
      orderSaved && createdOrder?.id ? `*Order ID:* ${createdOrder.id}` : '',
      paymentLine,
      `*Customer:* ${snap.formData.name.trim()}`,
      `*Phone:* ${snap.formData.phone.trim()}`,
      `*Address:* ${fullAddress}`,
      '', '*Items:*', itemsList, '',
      ...(snap.appliedCoupon ? [
        `*Subtotal:* ${CURRENCY_SYMBOL} ${Math.round(snap.cartTotal).toLocaleString()}`,
        `*Coupon Code:* ${snap.appliedCoupon.code} (-${CURRENCY_SYMBOL} ${Math.round(snap.discountAmount).toLocaleString()})`,
      ] : []),
      `*Items total (delivery not included):* ${CURRENCY_SYMBOL} ${snap.finalTotal.toLocaleString()}`,
    ].filter((line, index) => line !== '' || index > 4).join('\n');
    const targetWhatsapp = snap.settings?.whatsappNumber || WHATSAPP_NUMBER;
    const whatsappUrl = `https://wa.me/${targetWhatsapp}?text=${encodeURIComponent(message)}`;

    const receiptItems = snap.cart.map((item) => {
      const unitPrice = getDiscountedUnitPrice(item.price_retail, item.discount);
      return { title: item.title, qty: item.qty, subtotal: Math.round(unitPrice * item.qty) };
    });

    if (paymentMeta.paymentMethod === 'paypal') {
      try {
        sessionStorage.removeItem('wr_pending_paypal_checkout');
      } catch {
        // Ignore sessionStorage failures
      }
      setPendingPayPalRecovery(null);
      if (paymentMeta.storeOrderId) {
        try {
          const existing = JSON.parse(localStorage.getItem('cached_orders') || '[]');
          const nextOrder = {
            id: paymentMeta.storeOrderId,
            userEmail: snap.user?.email,
            items: snap.cart,
            total: snap.finalTotal,
            customerName: snap.formData.name.trim(),
            customerPhone: snap.formData.phone.trim(),
            shippingAddress: fullAddress,
            status: 'confirmed',
            createdAt: new Date().toISOString(),
            couponCode: snap.appliedCoupon?.code || undefined,
            paymentMethod: 'paypal',
            paymentStatus: 'paid',
            paypalOrderId: paymentMeta.paypalOrderId,
            paypalCaptureId: paymentMeta.paypalCaptureId,
          };
          const filtered = Array.isArray(existing) ? existing.filter((o: any) => o?.id !== paymentMeta.storeOrderId) : [];
          localStorage.setItem('cached_orders', JSON.stringify([nextOrder, ...filtered]));
        } catch {
          // Ignore local cache quota failures
        }
      }
      clearCart();
    }
    setLoading(false);
    setOrderConfirmation({
      orderId: orderSaved ? (createdOrder?.id || paymentMeta.paypalOrderId || '') : '',
      orderSaved,
      whatsappUrl,
      total: snap.finalTotal,
      paymentMethod: paymentMeta.paymentMethod,
      paypalCaptureId: paymentMeta.paypalCaptureId,
      amountUsd: paymentMeta.amountUsd,
      customerName: snap.formData.name,
      shippingAddress: fullAddress,
      createdAt: new Date().toISOString(),
      items: receiptItems,
    });

  };

  const verifyLiveStockBeforeCheckout = async (): Promise<boolean> => {
    setStockError('');
    setPriceChanged(false);
    try {
      let result = await storeService.getProductsWithStatus();
      if (result.source !== 'live') {
        await new Promise((resolve) => setTimeout(resolve, 250));
        result = await storeService.getProductsWithStatus();
      }
      if (result.source !== 'live') {
        setStockIssues([]);
        setStockError('We could not check current stock. Please check your connection and try again.');
        return false;
      }
      const freshProducts = result.products;
      setLiveProducts(freshProducts);
      const missing = latestStateRef.current.cart.filter(item => !freshProducts.some(product => product.id === item.id));
      if (missing.length) {
        setStockIssues([]);
        setStockError(`These items are no longer available: ${missing.map(item => item.title).join(', ')}. Please remove them from your bag.`);
        return false;
      }
      const invalidOptions = findInvalidCartOptions(latestStateRef.current.cart, freshProducts);
      if (invalidOptions.length) {
        setStockIssues([]);
        setStockError(`Product options changed for: ${invalidOptions.map(item => item.title).join(', ')}. Please remove these items and choose the available options again.`);
        return false;
      }
      const changedPrices = findChangedCartPrices(latestStateRef.current.cart, freshProducts);
      if (changedPrices.length) {
        setStockIssues([]);
        setPriceChanged(true);
        setStockError(`The price changed for: ${changedPrices.map(item => item.title).join(', ')}. Update your bag and review the new total before ordering.`);
        return false;
      }
      const check = validateCartStock(latestStateRef.current.cart, freshProducts);
      setStockIssues(check.issues);
      if (!check.valid) {
        const summary = check.issues.map(i => i.availableStock <= 0 ? `${i.title} (out of stock)` : `${i.title} (only ${i.availableStock} available)`).join(', ');
        setStockError(`Stock changed for: ${summary}. Please adjust your bag before placing the order.`);
        return false;
      }
      return true;
    } catch {
      setStockError('We could not check current stock. Please check your connection and try again.');
      return false;
    }
  };

  const handleWhatsAppCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const stockOk = await verifyLiveStockBeforeCheckout();
    if (!stockOk) {
      setLoading(false);
      return;
    }
    await finalizeOrder({ paymentMethod: 'cod', paymentStatus: 'unpaid' });
  };

  const hasValidDeliveryDetails = () => {
    const { name, phone, city, address } = latestStateRef.current.formData;
    return Boolean(name.trim() && phone.trim() && city.trim() && address.trim());
  };

  return (
    <div className="pt-6 md:pt-8 pb-20 px-4 sm:px-6 max-w-7xl mx-auto min-h-screen">
      <header className="mb-7 sm:mb-10 max-w-3xl">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-violet-600 dark:text-cyan-300">Your order</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white">Checkout</h1>
        <p className="mt-2 text-sm sm:text-base text-gray-600 dark:text-gray-300">Review your items, add your delivery details, and choose how to pay.</p>
      </header>

      <details className="group md:hidden mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white/70 dark:border-white/10 dark:bg-white/5">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-bold text-slate-900 dark:text-white">
          <span className="flex items-center gap-2"><ShoppingBag size={17} className="text-violet-500" /> Review items <span className="text-slate-500 dark:text-slate-400">({cart.reduce((count, item) => count + item.qty, 0)})</span></span>
          <span className="flex items-center gap-2">{CURRENCY_SYMBOL} {finalTotal.toLocaleString()} <ChevronDown size={16} className="text-slate-500 transition-transform group-open:rotate-180" /></span>
        </summary>
        <div className="space-y-3 border-t border-slate-200/80 p-4 dark:border-white/10">
          {cart.map(item => <div key={getCartLineKey(item)} className="flex justify-between gap-3 text-sm text-slate-600 dark:text-slate-300"><span className="min-w-0 break-words">{item.title} × {item.qty}</span><span className="shrink-0 font-semibold">{CURRENCY_SYMBOL} {(getDiscountedUnitPrice(item.price_retail, item.discount) * item.qty).toLocaleString()}</span></div>)}
          <p className="text-xs text-slate-500 dark:text-slate-400">Standard Sri Lanka delivery: Flat rate {CURRENCY_SYMBOL} {FLAT_SHIPPING_FEE_LKR} (1–4 business days, collected on delivery).</p>
          <div className="flex flex-wrap gap-4 text-xs font-bold"><a href="#order-summary" className="text-violet-600 dark:text-cyan-400 underline">View totals &amp; promo code</a><button type="button" onClick={() => toggleCart(true)} className="text-violet-600 dark:text-cyan-400 underline">Edit bag</button></div>
        </div>
      </details>

      <div className="grid md:grid-cols-2 gap-6 lg:gap-10">
        {/* Order Summary */}
        <div id="order-summary" className="glass-card p-5 sm:p-8 rounded-3xl h-fit order-2 md:order-1 scroll-mt-28 md:sticky md:top-28">
          <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-cyan-400">Your selection</p><h2 className="mt-1 text-xl font-bold text-gray-800 dark:text-gray-100">Order summary</h2></div><button type="button" onClick={() => toggleCart(true)} className="text-sm font-bold text-violet-600 dark:text-cyan-400 hover:underline">Edit bag</button></div>
          <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
            {cart.map(item => {
              const uniqueKey = getCartLineKey(item);
              const unitPrice = getDiscountedUnitPrice(item.price_retail, item.discount);
              return (
                <div key={uniqueKey} className="flex gap-4 py-4 border-b border-gray-200/30 dark:border-gray-700/30 last:border-0">
                  <img src={optimizeCloudinaryUrl(item.images[0], { width: 160 })} alt={item.title} className="w-16 h-16 rounded-lg object-cover" />
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-800 dark:text-gray-200 text-sm">{item.title}</h4>
                    
                    {/* Render variant labels */}
                    {(item.selectedSize || item.selectedColor || item.selectedMaterial) && (
                      <div className="flex flex-wrap gap-1 mt-1 text-[11px]">
                        {item.selectedSize && (
                          <span className="px-1.5 py-0.2 bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 rounded">
                            Size: {item.selectedSize}
                          </span>
                        )}
                        {item.selectedColor && (
                          <span className="px-1.5 py-0.2 bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 rounded">
                            Color: {item.selectedColor}
                          </span>
                        )}
                        {item.selectedMaterial && (
                          <span className="px-1.5 py-0.2 bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 rounded">
                            Mat: {item.selectedMaterial}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex justify-between mt-1 text-sm">
                      <span className="text-gray-500 dark:text-gray-400">Qty: {item.qty}</span>
                      <span className="font-medium text-gray-900 dark:text-gray-100">{CURRENCY_SYMBOL} {(unitPrice * item.qty).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          
          {/* Coupon Promo Widget */}
          <div className="mt-6 pt-6 border-t border-gray-200/30 dark:border-gray-700/30">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 text-sm mb-3 flex items-center gap-1.5">
              <Tag size={15} className="text-purple-500" /> Have a Promo Code?
            </h3>
            <div className="flex gap-2">
              <input 
                type="text" 
                placeholder="Enter promo code"
                aria-label="Promo code"
                value={couponCodeInput}
                onChange={(e) => {
                  setCouponCodeInput(e.target.value);
                  setCouponError('');
                  setCouponSuccess('');
                }}
                disabled={!!appliedCoupon}
                className="flex-1 px-4 py-2.5 rounded-xl bg-white/50 dark:bg-zinc-800 dark:text-white dark:border-gray-700 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none uppercase text-xs font-bold font-mono tracking-wider"
              />
              {appliedCoupon ? (
                <button 
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="px-4 py-2 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 font-bold rounded-xl text-xs hover:bg-red-100 transition-colors cursor-pointer"
                >
                  Remove
                </button>
              ) : (
                <button 
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-5 py-2.5 bg-purple-600 text-white font-bold rounded-xl text-xs hover:bg-purple-700 transition-colors cursor-pointer"
                >
                  Apply
                </button>
              )}
            </div>
            {couponError && <p role="alert" className="text-red-500 text-xs font-semibold mt-2">{couponError}</p>}
            {couponSuccess && <p role="status" className="text-green-600 dark:text-green-400 text-xs font-bold mt-2">{couponSuccess}</p>}
          </div>

          <div className="mt-6 pt-6 border-t border-gray-200/50 dark:border-gray-700/50 space-y-2">
            <div className="flex justify-between text-gray-600 dark:text-gray-300 text-sm">
              <span>Subtotal</span>
              <span>{CURRENCY_SYMBOL} {cartTotal.toLocaleString()}</span>
            </div>
            {appliedCoupon && (
              <div className="flex justify-between text-green-600 dark:text-green-400 text-sm font-semibold">
                <span>Promo Discount ({appliedCoupon.code})</span>
                <span>-{CURRENCY_SYMBOL} {discountAmount.toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between text-gray-600 dark:text-gray-300 text-sm">
              <span>Shipping (1–4 Business Days)</span>
              <span className="text-green-600 dark:text-green-400 font-semibold">Flat Rate {CURRENCY_SYMBOL} {FLAT_SHIPPING_FEE_LKR}</span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">Flat-rate {CURRENCY_SYMBOL} {FLAT_SHIPPING_FEE_LKR} Sri Lanka courier delivery is collected separately on delivery and is not included in the online items total.</p>
            <div className="flex justify-between text-2xl font-bold text-gray-900 dark:text-white pt-4 border-t border-gray-100 dark:border-zinc-800">
              <span>Items total</span>
              <span>{CURRENCY_SYMBOL} {finalTotal.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="glass-panel p-5 sm:p-8 rounded-3xl order-1 md:order-2">
          <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-6 flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10"><MapPin size={20} className="text-purple-600 dark:text-purple-400" /></span> Delivery details
          </h2>

          {(stockError || stockIssues.length > 0) && (
            <div role="alert" className="mb-6 p-4 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 space-y-2.5">
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {stockError ||
                    `Stock updated for ${stockIssues.map((i) => `${i.title} (${i.availableStock} left)`).join(', ')}.`}
                </span>
              </div>
              {priceChanged && liveProducts.length > 0 && (
                <button type="button" onClick={() => { syncCartPrices(liveProducts); setPriceChanged(false); setStockError(''); }} className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700">Update prices</button>
              )}
              {stockIssues.length > 0 && liveProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    syncCartStock(liveProducts);
                    setStockIssues([]);
                    setStockError('');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition-colors"
                >
                  Adjust Bag to Available Stock
                </button>
              )}
            </div>
          )}
          
          <form onSubmit={handleWhatsAppCheckout} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2" htmlFor="checkout-name">Full Name</label>
              <input 
                required 
                id="checkout-name"
                autoComplete="name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                type="text" 
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="John Doe"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2" htmlFor="checkout-phone">Phone Number</label>
              <input 
                required 
                id="checkout-phone"
                autoComplete="tel"
                name="phone"
                inputMode="tel"
                value={formData.phone}
                onChange={handleInputChange}
                type="tel" 
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="077 123 4567"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
               <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2" htmlFor="checkout-city">City</label>
                <input 
                  required 
                  id="checkout-city"
                autoComplete="address-level2"
                name="city"
                  value={formData.city}
                  onChange={handleInputChange}
                  type="text" 
                  className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                  placeholder="Colombo"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2" htmlFor="checkout-postalCode">Postal Code (optional)</label>
                <input 
                  id="checkout-postalCode"
                autoComplete="postal-code"
                name="postalCode"
                  value={formData.postalCode}
                  onChange={handleInputChange}
                  type="text" 
                  className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                  placeholder="10000"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2" htmlFor="checkout-address">Address</label>
              <textarea 
                required 
                id="checkout-address"
                autoComplete="street-address"
                name="address"
                value={formData.address}
                onChange={handleInputChange}
                rows={3}
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="Street address, apartment, etc."
              />
            </div>

            {/* Payment Method Selector */}
            <div className="pt-2 space-y-3">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Payment Method</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  aria-pressed={paymentMode === 'cod'}
                  onClick={() => { setPaymentMode('cod'); setPaypalError(''); }}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                    paymentMode === 'cod'
                      ? 'border-emerald-500 bg-emerald-500/10 text-gray-900 dark:text-white ring-2 ring-emerald-500/20'
                      : 'border-gray-200 dark:border-white/10 bg-white/40 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-white/20'
                  }`}
                >
                  <Banknote size={18} className="text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">Cash (COD)</p>
                    <p className="text-[10px] opacity-75">Pay on delivery</p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMode === 'lanka_qr'}
                  onClick={() => { setPaymentMode('lanka_qr'); setPaypalError(''); }}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                    paymentMode === 'lanka_qr'
                      ? 'border-cyan-500 bg-cyan-500/10 text-gray-900 dark:text-white ring-2 ring-cyan-500/20'
                      : 'border-gray-200 dark:border-white/10 bg-white/40 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-white/20'
                  }`}
                >
                  <QrCode size={18} className="text-cyan-500 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">Lanka QR</p>
                    <p className="text-[10px] opacity-75">Instant transfer</p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMode === 'paypal'}
                  onClick={() => { setPaymentMode('paypal'); setPaypalError(''); }}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                    paymentMode === 'paypal'
                      ? 'border-amber-400 bg-amber-400/10 text-gray-900 dark:text-white ring-2 ring-amber-400/25'
                      : 'border-gray-200 dark:border-white/10 bg-white/40 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-white/20'
                  }`}
                >
                  <CreditCard size={18} className="text-amber-500 dark:text-amber-300 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">
                      {allowGuestCardCheckout ? 'Card / PayPal' : "PayPal (Int'l)"}
                    </p>
                    <p className="text-[10px] opacity-75">
                      {allowGuestCardCheckout ? 'Visa · MC · Amex' : 'Global wallet'}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {paymentMode === 'cod' ? (
              <>
                <button 
                  type="submit" 
                  disabled={loading}
                  className="w-full py-4 bg-[#25D366] text-white rounded-2xl font-bold text-lg shadow-lg hover:shadow-green-500/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 disabled:opacity-70"
                >
                  {loading ? 'Processing...' : (
                    <>
                      <Send size={20} /> Order via WhatsApp (COD)
                    </>
                  )}
                </button>
                <p className="text-center text-xs text-gray-500 dark:text-gray-400 mt-4">
                  Confirm via WhatsApp concierge and pay in cash when your courier arrives.
                </p>
              </>
            ) : paymentMode === 'lanka_qr' ? (
              <div className="space-y-4 pt-2">
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-cyan-500/10 via-white/60 to-violet-500/10 dark:from-cyan-500/10 dark:via-white/[0.04] dark:to-violet-500/10 border border-cyan-500/25 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                      <QrCode size={14} /> Lanka QR &amp; Local Bank Concierge
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      0% Card Fee
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                    Place your order below to receive our official Lanka QR / Bank Transfer details directly on WhatsApp for priority dispatch of <strong>{CURRENCY_SYMBOL} {finalTotal.toLocaleString()}</strong>.
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-emerald-500 shrink-0" /> Same-day verification via WhatsApp (+94 71 933 6848)
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 bg-gradient-to-r from-cyan-600 to-teal-500 text-white rounded-2xl font-bold text-base sm:text-lg shadow-lg hover:shadow-cyan-500/30 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 disabled:opacity-70"
                >
                  {loading ? 'Processing...' : (
                    <>
                      <QrCode size={20} /> Request Lanka QR via WhatsApp
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {paypalError && (
                  <div role="alert" className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <span>{paypalError}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Paying from Sri Lanka?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMode('cod');
                          setPaypalError('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition-colors"
                      >
                        Switch to Cash (COD)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMode('lanka_qr');
                          setPaypalError('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors"
                      >
                        Switch to Lanka QR
                      </button>
                    </div>
                  </div>
                )}

                {pendingPayPalRecovery && (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 space-y-2.5">
                    <p className="font-bold">
                      Pending PayPal Order #{pendingPayPalRecovery.orderID}
                    </p>
                    <p>
                      If you already approved this payment in PayPal and the confirmation screen was interrupted, click below to safely verify &amp; complete the same order without double-charging.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={async () => {
                          setLoading(true);
                          setPaypalError('');
                          try {
                            const res = await fetch('/api/paypal/capture-order', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                orderID: pendingPayPalRecovery.orderID,
                                capability: pendingPayPalRecovery.capability,
                              }),
                            });
                            const capture = await res.json();
                            if (!res.ok || capture.status !== 'COMPLETED') {
                              if (res.status === 400 || res.status === 403) {
                                sessionStorage.removeItem('wr_pending_paypal_checkout');
                                setPendingPayPalRecovery(null);
                              }
                              throw new Error(capture.error || 'Could not recover PayPal confirmation.');
                            }
                            await finalizeOrder({
                              paymentMethod: 'paypal',
                              paymentStatus: 'paid',
                              paypalOrderId: pendingPayPalRecovery.orderID,
                              paypalCaptureId: capture.captureId,
                              amountUsd: capture.amount?.value || estimatedUsd,
                              storeOrderId: capture.storeOrderId,
                            });
                          } catch (err) {
                            setLoading(false);
                            setPaypalError(err instanceof Error ? err.message : 'Unable to recover order.');
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 disabled:opacity-50"
                      >
                        {loading ? 'Verifying...' : 'Retry Confirming Order'}
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          try {
                            sessionStorage.removeItem('wr_pending_paypal_checkout');
                          } catch {
                            // Ignore
                          }
                          setPendingPayPalRecovery(null);
                        }}
                        className="px-3 py-2 rounded-lg border border-amber-400/50 text-amber-800 dark:text-amber-200 font-semibold"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {!PAYPAL_CLIENT_ID ? (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 space-y-1.5">
                    <p className="font-bold">PayPal API credentials not configured yet.</p>
                    <p>
                      Add <code className="font-mono">VITE_PAYPAL_CLIENT_ID</code>, <code className="font-mono">PAYPAL_CLIENT_ID</code>, and <code className="font-mono">PAYPAL_CLIENT_SECRET</code> in your Vercel Project Environment Variables to activate live Card &amp; PayPal checkout.
                    </p>
                  </div>
                ) : (
                  <PayPalScriptProvider
                    options={{
                      clientId: PAYPAL_CLIENT_ID,
                      currency: 'USD',
                      intent: 'capture',
                      components: allowGuestCardCheckout ? 'buttons,card-fields' : 'buttons',
                      ...(allowGuestCardCheckout ? {} : { disableFunding: 'card' }),
                    }}
                  >
                    <LuxuryPaymentCardPanel
                      cardholderName={formData.name}
                      finalTotal={finalTotal}
                      estimatedUsd={estimatedUsd}
                      lkrPerUsd={liveLkrPerUsd}
                      fxSource={fxSource}
                      hasValidDeliveryDetails={hasValidDeliveryDetails}
                      onValidationError={setPaypalError}
                      processing={loading}
                      onCreatePayPalOrder={async () => {
                        setPaypalError('');
                        const stockOk = await verifyLiveStockBeforeCheckout();
                        if (!stockOk) {
                          const msg = 'Some items in your bag are out of stock or exceed remaining stock. Please adjust your bag first.';
                          setPaypalError(msg);
                          throw new Error(msg);
                        }
                        const snap = latestStateRef.current;
                        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
                        if (auth.currentUser) {
                          try {
                            const idToken = await auth.currentUser.getIdToken();
                            if (idToken) headers.Authorization = `Bearer ${idToken}`;
                          } catch {
                            // Continue guest/checkout flow if token lookup fails
                          }
                        }
                        const res = await fetch('/api/paypal/create-order', {
                          method: 'POST',
                          headers,
                          body: JSON.stringify({
                            totalLkr: snap.finalTotal,
                            items: snap.cart.map(item => ({ productId: item.id, quantity: item.qty, size: item.selectedSize || undefined, color: item.selectedColor || undefined, material: item.selectedMaterial || undefined })),
                            couponCode: snap.appliedCoupon?.code || undefined,
                            customer: { name: snap.formData.name.trim(), phone: snap.formData.phone.trim(), address: [snap.formData.address.trim(), snap.formData.city.trim(), snap.formData.postalCode.trim()].filter(Boolean).join(', ') },
                            description: `WR Smile & Supplies (${snap.cart.length} item${snap.cart.length === 1 ? '' : 's'})`,
                          }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data.id) {
                          const msg = data.error || `Could not initialize Card / PayPal order (HTTP ${res.status}).`;
                          setPaypalError(msg);
                          throw new Error(msg);
                        }
                        if (typeof data.capability !== 'string') throw new Error('Payment authorization unavailable.');
                        paypalCapabilityRef.current = data.capability;
                        try {
                          sessionStorage.setItem(
                            'wr_pending_paypal_checkout',
                            JSON.stringify({
                              orderID: data.id,
                              capability: data.capability,
                              approved: false,
                              createdAt: Date.now(),
                            })
                          );
                        } catch {
                          // Ignore sessionStorage unavailability
                        }
                        return data.id;
                      }}
                      onApprovePayPalOrder={async (orderID: string) => {
                        setLoading(true);
                        const cap = paypalCapabilityRef.current;
                        const recoveryRecord = { orderID, capability: cap, approved: true, createdAt: Date.now() };
                        try {
                          sessionStorage.setItem('wr_pending_paypal_checkout', JSON.stringify(recoveryRecord));
                        } catch {
                          // Ignore sessionStorage errors
                        }
                        let allowRecovery = true;
                        try {
                          const res = await fetch('/api/paypal/capture-order', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ orderID, capability: cap }),
                          });
                          const capture = await res.json();
                          if (!res.ok || capture.status !== 'COMPLETED') {
                            if (res.status >= 400 && res.status < 500) {
                              allowRecovery = false;
                              try {
                                sessionStorage.removeItem('wr_pending_paypal_checkout');
                              } catch {
                                // Ignore
                              }
                              setPendingPayPalRecovery(null);
                            }
                            throw new Error(capture.error || 'Payment capture failed.');
                          }
                          await finalizeOrder({
                            paymentMethod: 'paypal',
                            paymentStatus: 'paid',
                            paypalOrderId: orderID,
                            paypalCaptureId: capture.captureId,
                            amountUsd: capture.amount?.value || estimatedUsd,
                            storeOrderId: capture.storeOrderId,
                          });
                        } catch (err) {
                          setLoading(false);
                          if (allowRecovery) {
                            setPendingPayPalRecovery({ orderID, capability: cap, approved: true });
                          }
                          setPaypalError(err instanceof Error ? err.message : 'Payment capture failed. Please try again.');
                        }
                      }}
                      onCancelPayPalOrder={() => {
                        try {
                          sessionStorage.removeItem('wr_pending_paypal_checkout');
                        } catch {
                          // Ignore sessionStorage failures
                        }
                        setPendingPayPalRecovery(null);
                        setLoading(false);
                        setPaypalError('PayPal checkout was closed before payment was approved. No amount was charged.');
                      }}
                      onPayPalError={(err) => {
                        console.error('PayPal SDK error:', err);
                        setLoading(false);
                        setPaypalError((prev) => prev || 'PayPal checkout could not be completed. Please try again or switch to Cash on Delivery / Lanka QR.');
                      }}
                    />
                  </PayPalScriptProvider>
                )}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
