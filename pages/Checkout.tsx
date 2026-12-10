import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, MapPin, CheckCircle2, ExternalLink, CreditCard, Banknote, QrCode, ShieldCheck, AlertCircle, Tag, Copy, Check, Printer } from 'lucide-react';
import { PayPalScriptProvider } from '@paypal/react-paypal-js';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { CURRENCY_SYMBOL, WHATSAPP_NUMBER, PAYPAL_CLIENT_ID, DEFAULT_LKR_PER_USD } from '../constants';
import { storeService } from '../services/storeService';
import { StoreSettings, Coupon } from '../types';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import LuxuryPaymentCardPanel from '../components/LuxuryPaymentCardPanel';
import { fetchLiveLkrPerUsd } from '../utils/fx';
import { getCartLineKey, StockValidationIssue, validateCartStock } from '../utils/cartStock';
import {
  calculateCouponDiscount,
  calculateFinalTotalLkr,
  convertLkrToUsd,
  getDiscountedUnitPrice,
} from '../utils/pricing';

const Checkout: React.FC = () => {
  const { cart, cartTotal, clearCart, syncCartStock } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [liveProducts, setLiveProducts] = useState<import('../types').Product[]>([]);
  const [stockIssues, setStockIssues] = useState<StockValidationIssue[]>([]);
  const [stockError, setStockError] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cod' | 'lanka_qr' | 'paypal'>('cod');
  const [paypalError, setPaypalError] = useState('');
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

    storeService.getProducts()
      .then((products) => {
        setLiveProducts(products);
        const check = validateCartStock(latestStateRef.current.cart, products);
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
              {orderConfirmation.paymentMethod === 'paypal' ? 'Payment Successful & Order Confirmed' : 'Order Placed'}
            </h2>
            <div className="flex items-center justify-center gap-2 mt-2">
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
            </div>
            {orderConfirmation.paypalCaptureId && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                PayPal Transaction: <span className="font-mono">{orderConfirmation.paypalCaptureId}</span>
                {orderConfirmation.amountUsd ? ` ($${orderConfirmation.amountUsd} USD)` : ''}
              </p>
            )}
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-3">
              Total: {CURRENCY_SYMBOL} {orderConfirmation.total.toLocaleString()}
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
              ? 'Your PayPal payment is confirmed. You can optionally send a copy of your receipt to our WhatsApp team.'
              : 'Tap below to send your order details directly to our WhatsApp team to confirm delivery.'}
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
            <button
              type="button"
              onClick={() => navigate(`/track-order?id=${encodeURIComponent(orderConfirmation.orderId)}`)}
              className="py-3 px-4 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-white/10 transition-colors"
            >
              Track Order
            </button>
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
    try {
      if (!createdOrder) {
      createdOrder = await storeService.createOrder({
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
      }
    } catch (orderError) {
      console.warn("Could not save order details to database (operating in offline/resilient fallback mode):", orderError instanceof Error ? orderError.message : String(orderError));
    }

    if (createdOrder && snap.settings?.whatsappWebhookEnabled && snap.settings?.whatsappWebhookUrl) {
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
      return `• ${item.title}${variantStr} (x${item.qty}) - ${CURRENCY_SYMBOL} ${Math.round(unitPrice * item.qty).toLocaleString()}`;
    }).join('%0a');

    let couponMessagePart = '';
    if (snap.appliedCoupon) {
      couponMessagePart = `*Subtotal:* ${CURRENCY_SYMBOL} ${Math.round(snap.cartTotal).toLocaleString()}%0a` +
        `*Coupon Code:* ${snap.appliedCoupon.code} (-${CURRENCY_SYMBOL} ${Math.round(snap.discountAmount).toLocaleString()})%0a`;
    }

    const paymentLine = paymentMeta.paymentMethod === 'paypal'
      ? `*Payment:* Paid via Card / PayPal (${paymentMeta.paypalCaptureId || paymentMeta.paypalOrderId || 'COMPLETED'})%0a`
      : paymentMode === 'lanka_qr'
        ? `*Payment:* Lanka QR / Instant Bank Transfer (via WhatsApp)%0a`
        : `*Payment:* Cash on Delivery%0a`;

    const orderRefLine = createdOrder?.id ? `*Order ID:* ${createdOrder.id}%0a` : '';
    const message = `*New Order Request* 🛍️%0a%0a` +
      orderRefLine +
      paymentLine +
      `*Customer:* ${encodeURIComponent(snap.formData.name.trim())}%0a` +
      `*Phone:* ${encodeURIComponent(snap.formData.phone.trim())}%0a` +
      `*Address:* ${encodeURIComponent(fullAddress)}%0a%0a` +
      `*Items:*%0a${itemsList}%0a%0a` +
      couponMessagePart +
      `*Total:* ${CURRENCY_SYMBOL} ${snap.finalTotal.toLocaleString()}`;

    const targetWhatsapp = snap.settings?.whatsappNumber || WHATSAPP_NUMBER;
    const whatsappUrl = `https://wa.me/${targetWhatsapp}?text=${message}`;

    const receiptItems = snap.cart.map((item) => {
      const unitPrice = getDiscountedUnitPrice(item.price_retail, item.discount);
      return { title: item.title, qty: item.qty, subtotal: Math.round(unitPrice * item.qty) };
    });

    clearCart();
    setLoading(false);
    setOrderConfirmation({
      orderId: createdOrder?.id || (paymentMeta.paypalOrderId || 'WHATSAPP-ORDER'),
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

    if (paymentMeta.paymentMethod === 'cod') {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const verifyLiveStockBeforeCheckout = async (): Promise<boolean> => {
    setStockError('');
    try {
      const freshProducts = await storeService.getProducts();
      setLiveProducts(freshProducts);
      const check = validateCartStock(latestStateRef.current.cart, freshProducts);
      setStockIssues(check.issues);
      if (!check.valid) {
        const summary = check.issues
          .map((i) =>
            i.availableStock <= 0
              ? `${i.title} (out of stock)`
              : `${i.title} (only ${i.availableStock} available)`
          )
          .join(', ');
        setStockError(`Stock changed for: ${summary}. Please adjust your bag before placing the order.`);
        return false;
      }
      return true;
    } catch {
      const fallbackCheck = validateCartStock(latestStateRef.current.cart, liveProducts);
      setStockIssues(fallbackCheck.issues);
      if (!fallbackCheck.valid) {
        setStockError('One or more items in your bag exceed available stock. Please adjust quantities.');
        return false;
      }
      return true;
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
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-10 text-center">Checkout</h1>

      <div className="grid md:grid-cols-2 gap-12">
        {/* Order Summary */}
        <div className="glass-card p-8 rounded-3xl h-fit order-2 md:order-1">
          <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-6">Order Summary</h2>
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
                placeholder="e.g. WELCOME10"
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
            {couponError && <p className="text-red-500 text-xs font-semibold mt-2">{couponError}</p>}
            {couponSuccess && <p className="text-green-600 dark:text-green-400 text-xs font-bold mt-2">{couponSuccess}</p>}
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
              <span>Shipping</span>
              <span className="text-green-600 dark:text-green-400 font-medium">Calculated via WhatsApp</span>
            </div>
            <div className="flex justify-between text-2xl font-bold text-gray-900 dark:text-white pt-4 border-t border-gray-100 dark:border-zinc-800">
              <span>Total</span>
              <span>{CURRENCY_SYMBOL} {finalTotal.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="glass-panel p-8 rounded-3xl order-1 md:order-2">
          <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-6 flex items-center gap-2">
            <MapPin className="text-purple-600 dark:text-purple-400" /> Delivery Details
          </h2>

          {(stockError || stockIssues.length > 0) && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 space-y-2.5">
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {stockError ||
                    `Stock updated for ${stockIssues.map((i) => `${i.title} (${i.availableStock} left)`).join(', ')}.`}
                </span>
              </div>
              {liveProducts.length > 0 && (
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
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Full Name</label>
              <input 
                required 
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                type="text" 
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="John Doe"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Phone Number</label>
              <input 
                required 
                name="phone"
                value={formData.phone}
                onChange={handleInputChange}
                type="tel" 
                className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                placeholder="077 123 4567"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
               <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">City</label>
                <input 
                  required 
                  name="city"
                  value={formData.city}
                  onChange={handleInputChange}
                  type="text" 
                  className="w-full px-4 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                  placeholder="Colombo"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Postal Code</label>
                <input 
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
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Address</label>
              <textarea 
                required 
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
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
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
                  onClick={() => { setPaymentMode('paypal'); setPaypalError(''); }}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                    paymentMode === 'paypal'
                      ? 'border-amber-400 bg-amber-400/10 text-gray-900 dark:text-white ring-2 ring-amber-400/25'
                      : 'border-gray-200 dark:border-white/10 bg-white/40 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-white/20'
                  }`}
                >
                  <CreditCard size={18} className="text-amber-500 dark:text-amber-300 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">Card / PayPal</p>
                    <p className="text-[10px] opacity-75">Visa · MC · Amex</p>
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
                    Place your order below to receive our official **Lanka QR / Bank Transfer** details directly on WhatsApp for priority dispatch of <strong>{CURRENCY_SYMBOL} {finalTotal.toLocaleString()}</strong>.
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
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{paypalError}</span>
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
                      components: 'buttons,card-fields',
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
                        const res = await fetch('/api/paypal/create-order', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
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
                        return data.id;
                      }}
                      onApprovePayPalOrder={async (orderID: string) => {
                        setLoading(true);
                        try {
                          const res = await fetch('/api/paypal/capture-order', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ orderID, capability: paypalCapabilityRef.current }),
                          });
                          const capture = await res.json();
                          if (!res.ok || capture.status !== 'COMPLETED') {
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
                          setPaypalError(err instanceof Error ? err.message : 'Payment capture failed. Please try again.');
                        }
                      }}
                      onPayPalError={(err) => {
                        console.error('PayPal SDK error:', err);
                        setPaypalError((prev) => prev || 'Card / PayPal checkout encountered an error. Please check your details or try again.');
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
