import { APP_NAME } from '../constants';
import { Product, ProductReview } from '../types';

export const SITE_ORIGIN = 'https://smileandsupplies.vercel.app';

export interface RouteSeoEntry {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  canonicalPath: string;
}

export const ROUTE_SEO: Record<string, RouteSeoEntry> = {
  '/': {
    title: `${APP_NAME} — Sri Lanka's Premium Smart Marketplace`,
    description:
      'Shop pro-grade power tools, electronics, handbags, beauty serums, kitchenware, fashion & baby essentials with island-wide Sri Lanka delivery.',
    robots: 'index, follow',
    canonicalPath: '/',
  },
  '/shop': {
    title: `Shop Catalog — ${APP_NAME}`,
    description:
      'Browse all in-stock products at WR Smile & Supplies Sri Lanka across power tools, tech gadgets, kitchenware, home living, and family essentials.',
    robots: 'index, follow',
    canonicalPath: '/shop',
  },
  '/track-order': {
    title: `Track Order — ${APP_NAME}`,
    description:
      'Track your WR Smile & Supplies delivery status in real time across Sri Lanka with your order ID.',
    robots: 'index, follow',
    canonicalPath: '/track-order',
  },
  '/shipping-returns': {
    title: `Shipping & Returns — ${APP_NAME}`,
    description:
      'Flat-rate LKR 450 Sri Lanka delivery (1–4 business days), 7-day returns/exchanges on new unused items with zero restocking fee, COD, Lanka QR & Card/PayPal.',
    robots: 'index, follow',
    canonicalPath: '/shipping-returns',
  },
  '/contact': {
    title: `Contact Us — ${APP_NAME}`,
    description:
      'Reach WR Smile & Supplies in Kanthale, Sri Lanka via WhatsApp (+94 71 933 6848) or email (smileandsupplies@outlook.com).',
    robots: 'index, follow',
    canonicalPath: '/contact',
  },
  '/privacy': {
    title: `Privacy Policy — ${APP_NAME}`,
    description:
      'Learn how WR Smile & Supplies protects customer privacy, orders, and payment security.',
    robots: 'index, follow',
    canonicalPath: '/privacy',
  },
  '/checkout': {
    title: `Checkout — ${APP_NAME}`,
    description: 'Secure checkout at WR Smile & Supplies.',
    robots: 'noindex, nofollow',
    canonicalPath: '/checkout',
  },
  '/login': {
    title: `Sign In — ${APP_NAME}`,
    description: 'Sign in to your WR Smile & Supplies account.',
    robots: 'noindex, nofollow',
    canonicalPath: '/login',
  },
  '/profile': {
    title: `My Account — ${APP_NAME}`,
    description: 'Manage your WR Smile & Supplies orders and profile.',
    robots: 'noindex, nofollow',
    canonicalPath: '/profile',
  },
  '/admin': {
    title: `Admin Console — ${APP_NAME}`,
    description: 'Store administration console.',
    robots: 'noindex, nofollow',
    canonicalPath: '/admin',
  },
  '/admin-dashboard': {
    title: `Admin Dashboard — ${APP_NAME}`,
    description: 'Store administration dashboard.',
    robots: 'noindex, nofollow',
    canonicalPath: '/admin',
  },
};

function upsertMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function setDocumentMeta({
  title,
  description,
  canonicalUrl,
  robots = 'index, follow',
}: {
  title: string;
  description: string;
  canonicalUrl: string;
  robots?: 'index, follow' | 'noindex, nofollow';
}): void {
  if (typeof document === 'undefined') return;
  document.title = title;
  const cleanDescription = description.replace(/\s+/g, ' ').trim().slice(0, 160);
  upsertMetaTag('meta[name="description"]', 'name', 'description', cleanDescription);
  upsertMetaTag('meta[name="robots"]', 'name', 'robots', robots);
  upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  upsertMetaTag('meta[property="og:description"]', 'property', 'og:description', cleanDescription);
  upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);
}

export function buildMerchantOfferPolicies() {
  return {
    priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingRate: {
        '@type': 'MonetaryAmount',
        value: 450,
        currency: 'LKR',
      },
      shippingDestination: {
        '@type': 'DefinedRegion',
        addressCountry: 'LK',
      },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: {
          '@type': 'QuantitativeValue',
          minValue: 0,
          maxValue: 0,
          unitCode: 'DAY',
        },
        transitTime: {
          '@type': 'QuantitativeValue',
          minValue: 1,
          maxValue: 4,
          unitCode: 'DAY',
        },
      },
    },
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'LK',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7,
      itemCondition: 'https://schema.org/NewCondition',
      returnMethod: 'https://schema.org/ReturnInStore',
      returnFees: 'https://schema.org/FreeReturn',
    },
  };
}

export function buildProductJsonLd(
  product: Product,
  canonicalUrl: string,
  reviews: ProductReview[] = []
): Record<string, unknown> {
  const finalPrice = product.discount
    ? Math.round(product.price_retail * (1 - product.discount / 100))
    : product.price_retail;
  const avg =
    reviews.length > 0
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
      : undefined;

  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    image: product.images,
    description: product.description,
    sku: product.id,
    category: product.category,
    url: canonicalUrl,
    brand: { '@type': 'Brand', name: APP_NAME },
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'LKR',
      price: finalPrice,
      itemCondition: 'https://schema.org/NewCondition',
      availability:
        product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: APP_NAME },
      ...buildMerchantOfferPolicies(),
    },
  };

  if (avg && reviews.length > 0) {
    ld.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: avg,
      reviewCount: reviews.length,
    };
  }

  if (product.videoUrl && product.videoUrl.startsWith('https://')) {
    ld.subjectOf = {
      '@type': 'VideoObject',
      name: `${product.title} — Product Video`,
      description: product.description.slice(0, 160) || product.title,
      contentUrl: product.videoUrl,
      thumbnailUrl: product.images?.[0],
    };
  }

  return ld;
}
