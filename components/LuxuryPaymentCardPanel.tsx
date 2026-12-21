import React, { useEffect, useState } from 'react';
import {
  PayPalButtons,
  PayPalCardFieldsProvider,
  PayPalCVVField,
  PayPalExpiryField,
  PayPalNameField,
  PayPalNumberField,
  FUNDING,
  usePayPalCardFields,
  usePayPalScriptReducer,
} from '@paypal/react-paypal-js';
import type { PayPalCardFieldsStateObject } from '@paypal/paypal-js';
import { Lock, RotateCw, ShieldCheck, Sparkles, Wifi, CreditCard } from 'lucide-react';
import { CURRENCY_SYMBOL } from '../constants';

interface LuxuryPaymentCardPanelProps {
  cardholderName: string;
  finalTotal: number;
  estimatedUsd: string;
  lkrPerUsd: number;
  fxSource?: 'live' | 'fallback';
  hasValidDeliveryDetails: () => boolean;
  onValidationError: (msg: string) => void;
  onCreatePayPalOrder: () => Promise<string>;
  onApprovePayPalOrder: (orderID: string) => Promise<void>;
  onCancelPayPalOrder?: () => void;
  onPayPalError: (err: unknown) => void;
  processing: boolean;
}

type CardNetwork = 'VISA' | 'MASTERCARD' | 'AMEX';

function mapNiceTypeToNetwork(niceType?: string): CardNetwork {
  const lower = (niceType || '').toLowerCase();
  if (lower.includes('master')) return 'MASTERCARD';
  if (lower.includes('american') || lower.includes('amex')) return 'AMEX';
  return 'VISA';
}

const HostedCardSubmitButton: React.FC<{
  finalTotal: number;
  estimatedUsd: string;
  processing: boolean;
  hasValidDeliveryDetails: () => boolean;
  onValidationError: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({
  finalTotal,
  estimatedUsd,
  processing,
  hasValidDeliveryDetails,
  onValidationError,
  onError,
}) => {
  const { cardFieldsForm } = usePayPalCardFields();
  const [submitting, setSubmitting] = useState(false);

  const handleCardPay = async () => {
    if (!hasValidDeliveryDetails()) {
      onValidationError('Please fill in your Full Name, Phone Number, City, and Address above before paying by card.');
      return;
    }
    if (!cardFieldsForm) {
      onError('Card fields are still initializing. Please try again.');
      return;
    }

    setSubmitting(true);
    try {
      const state = await cardFieldsForm.getState();
      if (!state.isFormValid) {
        onError('Please enter valid Card Number, Expiry Date, and Security Code.');
        setSubmitting(false);
        return;
      }
      await cardFieldsForm.submit();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to process card payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCardPay}
      disabled={processing || submitting}
      className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-slate-950 font-extrabold text-sm sm:text-base shadow-xl shadow-amber-500/20 hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
    >
      <Lock size={16} />
      <span>
        {submitting || processing
          ? 'Authorizing Card...'
          : `Pay ${CURRENCY_SYMBOL} ${finalTotal.toLocaleString()} ($${estimatedUsd} USD)`}
      </span>
    </button>
  );
};

const LuxuryCardVisual: React.FC<{
  cardholderName: string;
  network: CardNetwork;
  isFlipped: boolean;
  onToggleFlip: () => void;
  onSelectNetwork: (net: CardNetwork) => void;
  showNetworkSwitcher: boolean;
}> = ({
  cardholderName,
  network,
  isFlipped,
  onToggleFlip,
  onSelectNetwork,
  showNetworkSwitcher,
}) => {
  const displayHolder = (cardholderName.trim() || 'VALUED CLIENT').toUpperCase().slice(0, 26);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
        <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
          <Sparkles size={12} /> Private Black Card Checkout
        </span>
        <div className="flex items-center gap-2">
          {showNetworkSwitcher && (
            <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-white/10 p-0.5 border border-slate-200/80 dark:border-white/10">
              {(['VISA', 'MASTERCARD', 'AMEX'] as CardNetwork[]).map((net) => (
                <button
                  key={net}
                  type="button"
                  onClick={() => onSelectNetwork(net)}
                  className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider transition-colors ${
                    network === net
                      ? 'bg-slate-900 text-amber-300 dark:bg-white dark:text-slate-950'
                      : 'text-slate-500 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {net === 'MASTERCARD' ? 'MC' : net}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onToggleFlip}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-[10px] font-semibold text-slate-700 dark:text-gray-200 transition-colors"
            title="Flip card preview"
          >
            <RotateCw size={10} /> {isFlipped ? 'Front' : 'Back'}
          </button>
        </div>
      </div>

      <div className="perspective-1000 w-full">
        <div
          className={`relative w-full h-48 sm:h-52 transition-transform duration-700 preserve-3d ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Card Front */}
          <div className="absolute inset-0 backface-hidden rounded-3xl p-5 sm:p-6 overflow-hidden bg-gradient-to-br from-slate-950 via-zinc-900 to-slate-900 text-white border border-amber-200/25 shadow-2xl flex flex-col justify-between">
            {/* Metallic Foil & Ambient Highlights */}
            <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-gradient-to-br from-amber-300/20 via-violet-500/15 to-transparent blur-2xl pointer-events-none" />
            <div className="absolute -bottom-20 -left-12 w-52 h-52 rounded-full bg-gradient-to-tr from-cyan-400/15 via-transparent to-transparent blur-2xl pointer-events-none" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(255,255,255,0.09),transparent_50%)] pointer-events-none" />

            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {/* Brushed Gold EMV Chip */}
                <div className="w-10 h-7 rounded-md bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-500 p-[1px] shadow-inner">
                  <div className="w-full h-full rounded-[5px] bg-gradient-to-br from-amber-100/90 via-amber-300/80 to-yellow-500/90 grid grid-cols-3 gap-[1px] p-1 opacity-90">
                    <span className="border border-amber-700/35 rounded-[1px]" />
                    <span className="border border-amber-700/35 rounded-[1px]" />
                    <span className="border border-amber-700/35 rounded-[1px]" />
                  </div>
                </div>
                <Wifi size={17} className="rotate-90 text-white/60" />
              </div>

              <div className="text-right">
                <span className="text-[10px] uppercase tracking-[0.22em] text-amber-200/80 font-semibold block">
                  WR Concierge Pay
                </span>
                <span className="text-sm font-black tracking-widest text-white">
                  {network === 'MASTERCARD' ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex -space-x-1.5">
                        <span className="w-3.5 h-3.5 rounded-full bg-red-500/90 inline-block" />
                        <span className="w-3.5 h-3.5 rounded-full bg-amber-400/90 inline-block" />
                      </span>
                      MASTERCARD
                    </span>
                  ) : (
                    network
                  )}
                </span>
              </div>
            </div>

            <div className="relative z-10 space-y-1">
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/45">Encrypted Card Number</p>
              <p className="font-mono text-base sm:text-lg tracking-[0.22em] text-white/95">
                {network === 'AMEX' ? '••••  ••••••  •••••' : '••••  ••••  ••••  ••••'}
              </p>
            </div>

            <div className="relative z-10 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-[0.2em] text-white/45">Cardholder</p>
                <p className="text-xs sm:text-sm font-bold tracking-wider text-amber-100 truncate">
                  {displayHolder}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9px] uppercase tracking-[0.2em] text-white/45">Valid Thru</p>
                <p className="font-mono text-xs sm:text-sm font-semibold text-white/90">MM / YY</p>
              </div>
            </div>
          </div>

          {/* Card Back */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl overflow-hidden bg-gradient-to-br from-zinc-900 via-slate-950 to-black text-white border border-amber-200/25 shadow-2xl flex flex-col justify-between py-5">
            <div className="h-10 w-full bg-black/90 border-y border-white/10" />
            <div className="px-5 sm:px-6 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 h-9 rounded-lg bg-gradient-to-r from-slate-200 via-slate-100 to-slate-300 flex items-center px-3">
                  <span className="text-[11px] font-serif italic text-slate-600 truncate">
                    {displayHolder}
                  </span>
                </div>
                <div className="w-16 h-9 rounded-lg bg-white text-slate-950 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">CVV</span>
                  <span className="font-mono text-xs font-black tracking-widest">•••</span>
                </div>
              </div>
              <p className="text-[10px] text-white/55 flex items-center gap-1.5 pt-1">
                <ShieldCheck size={12} className="text-emerald-400 shrink-0" />
                Zero raw card data touches WR Smile &amp; Supplies servers.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const LuxuryPaymentCardPanel: React.FC<LuxuryPaymentCardPanelProps> = ({
  cardholderName,
  finalTotal,
  estimatedUsd,
  lkrPerUsd,
  fxSource = 'live',
  hasValidDeliveryDetails,
  onValidationError,
  onCreatePayPalOrder,
  onApprovePayPalOrder,
  onCancelPayPalOrder,
  onPayPalError,
  processing,
}) => {
  const [{ isResolved, isRejected }] = usePayPalScriptReducer();
  const allowGuestCardCheckout =
    import.meta.env.VITE_PAYPAL_CARD_ENABLED === 'true' ||
    import.meta.env.VITE_FIREBASE_TARGET === 'test';
  const [cardFieldsEligible, setCardFieldsEligible] = useState(false);
  const [detectedNetwork, setDetectedNetwork] = useState<CardNetwork>('VISA');
  const [manualNetwork, setManualNetwork] = useState<CardNetwork>('VISA');
  const [isFlipped, setIsFlipped] = useState(false);
  const [hostedFieldError, setHostedFieldError] = useState('');

  useEffect(() => {
    if (!isResolved) return;
    try {
      const w = window as unknown as { paypal?: { CardFields?: () => { isEligible?: () => boolean } } };
      const eligible = Boolean(w.paypal?.CardFields && w.paypal.CardFields().isEligible?.());
      setCardFieldsEligible(eligible);
    } catch {
      setCardFieldsEligible(false);
    }
  }, [isResolved]);

  const activeNetwork = cardFieldsEligible ? detectedNetwork : manualNetwork;

  const handleCardFieldEvent = (state: PayPalCardFieldsStateObject) => {
    if (state.cards && state.cards.length > 0) {
      setDetectedNetwork(mapNiceTypeToNetwork(state.cards[0].niceType));
    }
    if (state.emittedBy === 'cvv') {
      setIsFlipped(state.fields.cardCvvField?.isFocused ?? false);
    } else if (state.emittedBy) {
      setIsFlipped(false);
    }
  };

  const hostedStyle = {
    input: {
      'font-size': '14px',
      'font-family': 'Inter, system-ui, sans-serif',
      color: '#f8fafc',
      padding: '12px 14px',
      background: 'rgba(15, 23, 42, 0.72)',
      border: '1px solid rgba(255, 255, 255, 0.14)',
      borderRadius: '12px',
    },
    '.invalid': {
      color: '#fda4af',
      border: '1px solid rgba(244, 63, 94, 0.65)',
    },
    ':focus': {
      border: '1px solid rgba(251, 191, 36, 0.75)',
      outline: 'none',
    },
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-900/90 via-indigo-950/80 to-slate-900/90 dark:from-white/[0.06] dark:via-violet-950/30 dark:to-white/[0.06] border border-amber-300/20 text-xs text-slate-200 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <CreditCard size={15} className="text-amber-300 shrink-0" />
          <span>
            Live USD Total: <strong className="text-white">${estimatedUsd} USD</strong>
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-white/75 shrink-0">
          {fxSource === 'live' && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
          )}
          1 USD = {lkrPerUsd.toFixed(2)} LKR
        </span>
      </div>

      {allowGuestCardCheckout && (
        <>
          <LuxuryCardVisual
            cardholderName={cardholderName}
            network={activeNetwork}
            isFlipped={isFlipped}
            onToggleFlip={() => setIsFlipped((prev) => !prev)}
            onSelectNetwork={setManualNetwork}
            showNetworkSwitcher={!cardFieldsEligible}
          />

          {hostedFieldError && (
            <p className="text-xs font-semibold text-rose-500 dark:text-rose-400">{hostedFieldError}</p>
          )}
        </>
      )}

      {isRejected && (
        <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
          Unable to load encrypted PayPal checkout script. Please disable any ad-blocker or use Cash / Lanka QR.
        </p>
      )}

      {!allowGuestCardCheckout ? (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-slate-700 dark:text-slate-200 space-y-1">
          <p className="font-bold text-amber-700 dark:text-amber-300">
            International PayPal Wallet Checkout (USD)
          </p>
          <p className="leading-relaxed opacity-90">
            Accepts verified non-Sri Lanka PayPal accounts. For Sri Lankan cards, bank apps, or zero-fee transfers, select <strong>Lanka QR</strong> or <strong>Cash (COD)</strong> above.
          </p>
        </div>
      ) : cardFieldsEligible ? (
        <PayPalCardFieldsProvider
          createOrder={onCreatePayPalOrder}
          onApprove={(data) => onApprovePayPalOrder(data.orderID)}
          onError={(err) => {
            setHostedFieldError('Please verify your card details and try again.');
            onPayPalError(err);
          }}
          style={hostedStyle}
          inputEvents={{
            onChange: handleCardFieldEvent,
            onFocus: handleCardFieldEvent,
            onBlur: handleCardFieldEvent,
          }}
        >
          <div className="p-4 rounded-2xl bg-slate-950/90 border border-white/10 space-y-3 shadow-inner">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-amber-200/80 mb-1">
                Name on Card
              </label>
              <PayPalNameField placeholder="Cardholder Full Name" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-amber-200/80 mb-1">
                Card Number
              </label>
              <PayPalNumberField placeholder="1234 5678 9012 3456" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-amber-200/80 mb-1">
                  Expiry Date
                </label>
                <PayPalExpiryField placeholder="MM / YY" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-amber-200/80 mb-1">
                  Security Code
                </label>
                <PayPalCVVField placeholder="CVV" />
              </div>
            </div>

            <HostedCardSubmitButton
              finalTotal={finalTotal}
              estimatedUsd={estimatedUsd}
              processing={processing}
              hasValidDeliveryDetails={hasValidDeliveryDetails}
              onValidationError={onValidationError}
              onError={setHostedFieldError}
            />
          </div>
        </PayPalCardFieldsProvider>
      ) : (
        <div className="p-4 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock size={12} className="text-emerald-500" />
              No PayPal account needed — enter Visa / Mastercard / Amex securely below:
            </span>
          </div>

          <PayPalButtons
            fundingSource={FUNDING.CARD}
            style={{ layout: 'vertical', color: 'black', shape: 'pill', label: 'pay', height: 48 }}
            forceReRender={[finalTotal, estimatedUsd]}
            onClick={(_data, actions) => {
              if (!hasValidDeliveryDetails()) {
                onValidationError('Please fill in your Full Name, Phone Number, City, and Address above before paying by card.');
                return actions.reject();
              }
              onValidationError('');
              return actions.resolve();
            }}
            createOrder={onCreatePayPalOrder}
            onApprove={async (data) => onApprovePayPalOrder(data.orderID)}
            onCancel={() => onCancelPayPalOrder?.()}
            onError={onPayPalError}
          />
        </div>
      )}

      {allowGuestCardCheckout && (
        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-gray-200/60 dark:border-white/10" />
          <span className="px-3 text-[10px] font-bold uppercase tracking-widest text-gray-400">
            Or Express Wallet
          </span>
          <div className="flex-grow border-t border-gray-200/60 dark:border-white/10" />
        </div>
      )}

      <PayPalButtons
        fundingSource={FUNDING.PAYPAL}
        style={{ layout: 'vertical', color: 'gold', shape: 'pill', height: 46 }}
        forceReRender={[finalTotal, estimatedUsd]}
        onClick={(_data, actions) => {
          if (!hasValidDeliveryDetails()) {
            onValidationError('Please fill in your Full Name, Phone Number, City, and Address above before paying with PayPal.');
            return actions.reject();
          }
          onValidationError('');
          return actions.resolve();
        }}
        createOrder={onCreatePayPalOrder}
        onApprove={async (data) => onApprovePayPalOrder(data.orderID)}
        onCancel={() => onCancelPayPalOrder?.()}
        onError={onPayPalError}
      />

      <p className="text-center text-[11px] text-gray-500 dark:text-gray-400 flex items-center justify-center gap-1.5">
        <ShieldCheck size={13} className="text-emerald-500" /> 256-Bit Encrypted · Instant Order Confirmation
      </p>
    </div>
  );
};

export default LuxuryPaymentCardPanel;
