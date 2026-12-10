import { Product } from '../types';
import { slugifyProductTitle } from './slug';

export type ProfitMode = 'fixed' | 'percent' | 'manual';

export interface ImportPricingInput {
  supplierPrice: number;
  profitMode: ProfitMode;
  fixedProfit: number;
  percentMargin: number;
  manualSellingPrice: number;
  discountPercent: number;
}

export interface ImportPricingResult {
  supplierPrice: number;
  sellingPrice: number;
  discountPercent: number;
  customerPayPrice: number;
  netProfitLkr: number;
  effectiveMarginPercent: number;
}

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  matchType?: 'sourceUrl' | 'sku' | 'slug' | 'title';
  existingProduct?: Product;
}

const SUSPICIOUS_IMAGE_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /watermark|watermarked/i, reason: 'Possible watermarked asset' },
  { regex: /shutterstock|gettyimages|alamy|istockphoto|dreamstime|123rf|depositphotos/i, reason: 'Stock agency watermark risk' },
  { regex: /(?:^|[\/_-])(logo|favicon|sprite|badge|watermark|placeholder)(?:[\/_.-]|$)/i, reason: 'Possible third-party store logo or UI badge' },
  { regex: /trust[-_]?badge|payment[-_]?icon|verified[-_]?seal/i, reason: 'Store badge graphic' },
  { regex: /[?&](w|width)=(1\d|2\d|3\d|4\d)(?:&|$)/i, reason: 'Low-resolution thumbnail' },
];

/** Check if an extracted image URL likely belongs to a watermark, logo, or tiny icon. */
export function detectSuspiciousImageUrl(url: string): string | undefined {
  const clean = url.trim();
  if (!clean) return 'Empty URL';
  for (const rule of SUSPICIOUS_IMAGE_PATTERNS) {
    if (rule.regex.test(clean)) {
      return rule.reason;
    }
  }
  return undefined;
}

/** Calculate retail selling price, discount %, customer pay price, and profit margin in LKR. */
export function calculateImportedPricing(input: ImportPricingInput): ImportPricingResult {
  const supplier = Number.isFinite(input.supplierPrice)
    ? Math.max(0, Math.round(input.supplierPrice))
    : 0;

  let selling = supplier;
  if (input.profitMode === 'fixed') {
    const add = Number.isFinite(input.fixedProfit) ? Math.max(0, Math.round(input.fixedProfit)) : 0;
    selling = supplier + add;
  } else if (input.profitMode === 'percent') {
    const pct = Number.isFinite(input.percentMargin) ? Math.max(0, input.percentMargin) : 0;
    selling = Math.round(supplier * (1 + pct / 100));
  } else {
    selling = Number.isFinite(input.manualSellingPrice)
      ? Math.max(0, Math.round(input.manualSellingPrice))
      : supplier;
  }

  const discountPercent = Number.isFinite(input.discountPercent)
    ? Math.min(95, Math.max(0, Math.round(input.discountPercent)))
    : 0;

  const customerPayPrice =
    discountPercent > 0
      ? Math.max(0, Math.round(selling * (1 - discountPercent / 100)))
      : selling;

  const netProfitLkr = customerPayPrice - supplier;
  const effectiveMarginPercent =
    supplier > 0 ? Math.round((netProfitLkr / supplier) * 1000) / 10 : 0;

  return {
    supplierPrice: supplier,
    sellingPrice: selling,
    discountPercent,
    customerPayPrice,
    netProfitLkr,
    effectiveMarginPercent,
  };
}

/** Convert a target discounted selling price (LKR) into the closest integer discount percentage. */
export function computeDiscountPercentFromSalePrice(
  sellingPrice: number,
  targetDiscountPrice: number
): number {
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) return 0;
  if (!Number.isFinite(targetDiscountPrice) || targetDiscountPrice >= sellingPrice || targetDiscountPrice < 0) {
    return 0;
  }
  return Math.min(95, Math.max(0, Math.round(((sellingPrice - targetDiscountPrice) / sellingPrice) * 100)));
}

/** Normalize an external product URL for reliable duplicate detection. */
export function normalizeSourceUrlForMatch(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref'];
    for (const p of dropParams) {
      parsed.searchParams.delete(p);
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    const search = parsed.searchParams.toString();
    return `${parsed.origin.toLowerCase()}${cleanPath.toLowerCase()}${search ? `?${search}` : ''}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function tokenizeTitle(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

/** Detect duplicate products against the existing WR Smile & Supplies catalog. */
export function findDuplicateProduct(
  candidate: {
    sourceUrl?: string;
    sku?: string;
    slug?: string;
    title?: string;
  },
  existingProducts: Product[]
): DuplicateMatchResult {
  const normUrl = normalizeSourceUrlForMatch(candidate.sourceUrl);
  const normSku = candidate.sku?.trim().toLowerCase() || '';
  const normSlug = slugifyProductTitle(candidate.slug || candidate.title || '');
  const normTitle = candidate.title?.trim().toLowerCase() || '';

  for (const prod of existingProducts) {
    if (normUrl && prod.sourceUrl && normalizeSourceUrlForMatch(prod.sourceUrl) === normUrl) {
      return { isDuplicate: true, matchType: 'sourceUrl', existingProduct: prod };
    }
  }

  if (normSku) {
    for (const prod of existingProducts) {
      if (prod.sku && prod.sku.trim().toLowerCase() === normSku) {
        return { isDuplicate: true, matchType: 'sku', existingProduct: prod };
      }
    }
  }

  if (normSlug) {
    for (const prod of existingProducts) {
      if (prod.slug && prod.slug.trim().toLowerCase() === normSlug) {
        return { isDuplicate: true, matchType: 'slug', existingProduct: prod };
      }
    }
  }

  if (normTitle.length >= 6) {
    const candidateTokens = tokenizeTitle(normTitle);
    for (const prod of existingProducts) {
      const existingTitle = prod.title.trim().toLowerCase();
      if (existingTitle === normTitle) {
        return { isDuplicate: true, matchType: 'title', existingProduct: prod };
      }
      if (candidateTokens.size >= 3) {
        const prodTokens = tokenizeTitle(existingTitle);
        if (prodTokens.size >= 3) {
          let shared = 0;
          for (const t of candidateTokens) {
            if (prodTokens.has(t)) shared++;
          }
          const similarity = (2 * shared) / (candidateTokens.size + prodTokens.size);
          if (similarity >= 0.88) {
            return { isDuplicate: true, matchType: 'title', existingProduct: prod };
          }
        }
      }
    }
  }

  return { isDuplicate: false };
}

/** Default heuristic conversion multipliers when supplier currency is non-LKR. */
export function convertSupplierCurrencyToLkr(
  amount: number | null | undefined,
  currency: string,
  lkrPerUsd: number = 300
): number {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  const code = (currency || 'LKR').trim().toUpperCase();
  const safeUsdRate = Number.isFinite(lkrPerUsd) && lkrPerUsd > 0 ? lkrPerUsd : 300;
  const relativeToUsd: Record<string, number> = {
    LKR: 1 / safeUsdRate,
    RS: 1 / safeUsdRate,
    USD: 1,
    EUR: 1.08,
    GBP: 1.27,
    AUD: 0.65,
    CAD: 0.73,
    SGD: 0.74,
    AED: 0.272,
    INR: 0.0119,
    CNY: 0.138,
    RMB: 0.138,
    JPY: 0.0066,
  };

  if (code === 'LKR' || code === 'RS') {
    return Math.round(amount);
  }

  const usdFactor = relativeToUsd[code];
  if (usdFactor) {
    return Math.max(1, Math.round(amount * usdFactor * safeUsdRate));
  }
  return Math.round(amount);
}

/** Map an arbitrary external category string cleanly onto existing store category names. */
export function mapToStoreCategory(
  rawCategory: string,
  availableCategories: string[],
  fallbackTitle: string = ''
): string {
  const haystack = `${rawCategory} ${fallbackTitle}`.toLowerCase();
  const existingExact = availableCategories.find(
    (c) => c.toLowerCase() === rawCategory.trim().toLowerCase()
  );
  if (existingExact) return existingExact;

  const keywordRules: Array<{ keywords: string[]; preferred: string[] }> = [
    { keywords: ['wallet', 'wallets', 'purse'], preferred: ['Wallets', 'Hand Bags', 'Bags'] },
    { keywords: ['handbag', 'handbags', 'hand bag', 'hand bags', 'backpack', 'tote', 'bag', 'bags'], preferred: ['Hand Bags', 'Handbags & Bags', 'Bags'] },
    { keywords: ['baby', 'diaper', 'stroller', 'infant'], preferred: ['Baby Items', 'Baby & Kids'] },
    { keywords: ['drill', 'grinder', 'sander', 'power tool'], preferred: ['Power Tools', 'Hardware & DIY'] },
    { keywords: ['wrench', 'hammer', 'screwdriver', 'hand tool', 'hardware'], preferred: ['Hardware & DIY', 'Power Tools'] },
    { keywords: ['cooker', 'blender', 'kitchen', 'cookware', 'pot', 'pan'], preferred: ['Kitchen', 'Home & Garden'] },
    { keywords: ['switch', 'socket', 'extension cord', 'electrical'], preferred: ['Electrical'] },
    { keywords: ['phone', 'phones', 'laptop', 'laptops', 'watch', 'earbud', 'earbuds', 'headphone', 'headphones', 'charger', 'chargers', 'camera', 'cameras', 'speaker', 'speakers', 'usb', 'electronic', 'electronics', 'gadget', 'gadgets'], preferred: ['Tech & Gadgets', 'Electronics', 'Electrical'] },
    { keywords: ['shirt', 'dress', 'jacket', 'jeans', 'hoodie', 'clothing', 'apparel', 'fashion'], preferred: ['Fashion'] },
    { keywords: ['shoe', 'shoes', 'sneaker', 'sneakers', 'boot', 'boots', 'sandal', 'sandals', 'heel', 'heels', 'footwear'], preferred: ['Footwear'] },
    { keywords: ['serum', 'cream', 'skincare', 'makeup', 'perfume', 'beauty', 'cosmetic'], preferred: ['Beauty & Care', 'Beauty'] },
    { keywords: ['toy', 'lego', 'puzzle', 'doll', 'game'], preferred: ['Toys'] },
    { keywords: ['christmas', 'tree', 'lamp', 'decor', 'home', 'garden'], preferred: ['Home & Garden'] },
    { keywords: ['car', 'bike', 'auto', 'helmet', 'tire'], preferred: ['Automotive'] },
  ];

  for (const rule of keywordRules) {
    if (rule.keywords.some((kw) => new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'i').test(haystack))) {
      for (const pref of rule.preferred) {
        const match = availableCategories.find((c) => c.toLowerCase() === pref.toLowerCase());
        if (match) return match;
      }
    }
  }

  return availableCategories[0] || 'Electronics';
}
