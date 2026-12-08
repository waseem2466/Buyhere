<div align="center">
  <img src="https://res.cloudinary.com/wrsmile/image/upload/e_trim,f_auto,q_auto,w_400/v1775821064/WR_s_1_1_vvwqdl.png" alt="WR Smile & Supplies Logo" width="140" />
  <h1>WR Smile &amp; Supplies</h1>
  <p><strong>Sri Lanka&apos;s Modern Luxury Smart Marketplace</strong></p>
  <p>
    <a href="https://smileandsupplies.vercel.app/">Live Storefront</a> •
    <a href="https://smileandsupplies.vercel.app/shop">Shop Catalog</a> •
    <a href="https://smileandsupplies.vercel.app/track-order">Track Order</a> •
    <a href="https://smileandsupplies.vercel.app/sitemap.xml">Dynamic Sitemap</a>
  </p>
</div>

---

## Overview

**WR Smile & Supplies** is a full-stack e-commerce web application built for Sri Lankan shoppers and curated retail/wholesale operations. It pairs a liquid-glass dark/light storefront with instant product search, Cloudinary media optimization, WhatsApp COD & Lanka QR ordering, PayPal USD checkout, Cloud Firestore persistence, and an integrated Admin Console.

- **Storefront URL:** `https://smileandsupplies.vercel.app/`
- **Business Location:** 411/7 Kandy Road, Mollipothana, Kanthale, Sri Lanka
- **Contact:** `smileandsupplies@outlook.com` | `+94 71 933 6848` / `+94 77 933 6848`

---

## Key Features

### Storefront Experience
- **Modern Luxury Hero & Live Spotlight:** Full-bleed crossfading spotlight gallery for featured products with instant quick-add and slide controls (`pages/Home.tsx`).
- **Command Spotlight Search (`⌘K` / `Ctrl+K`):** Keyboard-accessible search modal across products and categories (`components/CommandSearchModal.tsx`).
- **Rich Catalog & Filtering:** Category filtering, live search, price slider, Special Offers & In-Stock toggles, and sorting (`pages/Shop.tsx`).
- **Product Details & Variants:** Image gallery with optional studio framing, size/color/material pickers, out-of-stock size indicators, low-stock badges, breadcrumbs, clickable savings badges, sticky mobile buy bar, and Firestore-backed verified customer reviews (`pages/ProductDetails.tsx`).
- **Persistent Shopping Bag & Wishlist:** Slide-over cart drawer with deal savings and quantity controls (`components/CartSidebar.tsx`), persistent wishlist drawer (`components/WishlistSidebar.tsx`), and recently viewed tracking.
- **Sri Lanka Delivery Estimator & Order Tracking:** Interactive Colombo/Kandy/Galle/Island-Wide delivery ETA selector plus order lookup by Reference ID or phone number (`pages/TrackOrder.tsx`).

### Checkout & Payments
- **Cash on Delivery / Lanka QR via WhatsApp:** Validates shipping details, applies promo coupons, saves order records to Firestore, optionally triggers a configured WhatsApp webhook, and opens a pre-formatted WhatsApp confirmation receipt.
- **PayPal / Card Checkout:** Server-signed LKR-to-USD PayPal order creation and capture via `@paypal/react-paypal-js` and Vercel serverless handlers (`api/paypal/`).
- **Printable Receipts:** Clean confirmation view with Order ID copy button and print-friendly layout (`pages/Checkout.tsx`).

### Admin Console & SEO
- **Product & Media Management (`/admin`):** Add/edit/delete products, configure URL slugs (`utils/slug.ts`), toggle featured status and studio frames, and upload images directly to Cloudinary via signed upload requests (`api/cloudinary/sign.ts`).
- **Inventory, Categories, Coupons & Orders:** Dedicated category & promo coupon managers, CSV order export, and automatic stock deduction when orders are confirmed, shipped, or delivered.
- **Analytics & SEO:** Dynamic `/sitemap.xml` generated from live Firestore products (`api/sitemap.ts` + `vercel.json`), Schema.org JSON-LD (`OnlineStore` & `Product`), PWA manifest (`public/manifest.webmanifest`), and Vercel Analytics + Speed Insights.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS, Motion (`motion/react`), Lucide Icons, Recharts, React Router (`BrowserRouter`)
- **Backend & Storage:** Firebase Auth & Cloud Firestore (`wr-web-fec66`), Cloudinary Image CDN
- **Serverless API & Hosting:** Vercel Functions (`api/`), `@vercel/analytics`, `@vercel/speed-insights`, `@vercel/functions`
- **Testing:** Vitest (`tests/`)

---

## Project Structure

```text
Buyhere/
├── api/
│   ├── cloudinary/sign.ts        # Signed Cloudinary upload parameters
│   ├── paypal/
│   │   ├── _client.ts            # PayPal OAuth & environment helpers
│   │   ├── create-order.ts       # Create PayPal USD order from LKR total
│   │   └── capture-order.ts      # Capture approved PayPal order
│   └── sitemap.ts                # Dynamic XML sitemap from Firestore /products
├── components/                   # Navbar, ProductCard, CartSidebar, WishlistSidebar, QuickViewModal, etc.
├── context/                      # AuthContext, CartContext, WishlistContext, ThemeContext
├── pages/                        # Home, Shop, ProductDetails, Checkout, TrackOrder, Admin, Profile, Login, etc.
├── services/storeService.ts      # Firestore CRUD with offline/localStorage resilient caching
├── tests/                        # Vitest suites (pricing, slugs, cloudinary, API handlers)
├── utils/                        # cloudinary.ts, pricing.ts, slug.ts
├── firestore.rules               # Cloud Firestore security & validation rules
├── firebase.json                 # Firebase CLI Firestore config
└── vercel.json                   # Vercel SPA + /sitemap.xml rewrites
```

---

## Getting Started

### 1. Install Dependencies
```powershell
npm install
```

### 2. Configure Environment Variables
Add your environment variables locally in `.env.local` and in **Vercel Project Settings -> Environment Variables** for production:

| Variable | Required For | Notes |
| --- | --- | --- |
| `VITE_PAYPAL_CLIENT_ID` | Client PayPal SDK | Public PayPal Client ID |
| `PAYPAL_CLIENT_ID` | `/api/paypal/*` | Server PayPal Client ID |
| `PAYPAL_CLIENT_SECRET` | `/api/paypal/*` | Server PayPal Secret |
| `PAYPAL_ENVIRONMENT` | `/api/paypal/*` | `sandbox` or `live` |
| `LKR_PER_USD` / `VITE_LKR_PER_USD` | PayPal conversion | Optional (defaults to `300`) |
| `CLOUDINARY_CLOUD_NAME` | `/api/cloudinary/sign` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | `/api/cloudinary/sign` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | `/api/cloudinary/sign` | Cloudinary API secret |

Firebase client configuration is stored in `firebase-applet-config.json` (project `wr-web-fec66`).

### 3. Available Scripts

```powershell
# Start local development server (port 3000)
npm run dev

# Run Vitest unit & API test suite
npm test

# Watch mode for tests
npm run test:watch

# Typecheck and build production bundle to dist/
npm run build

# Preview built production bundle locally
npm run preview
```

### 4. Deployment

```powershell
# Deploy frontend and /api serverless functions to Vercel production
vercel --prod

# Deploy Firestore security rules to Firebase (wr-web-fec66)
firebase deploy --only firestore:rules
```
