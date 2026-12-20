export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductVariationOption {
  name?: string;
  size?: string;
  color?: string;
  sku?: string;
  price?: number;
  stock?: number;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  description: string;
  price_retail: number;
  price_wholesale?: number;
  discount?: number;
  stock: number;
  category: string;
  images: string[];
  videoUrl?: string;
  featured: boolean;
  createdAt: string;
  status?: 'published' | 'draft';
  sku?: string;
  brand?: string;
  sourceUrl?: string;
  supplierPrice?: number;
  specs?: ProductSpec[];
  rating?: number;
  reviewCount?: number;
  studioFrame?: 'minimalist' | 'velvet' | 'marble' | 'glass' | 'wood' | 'none';
  studioReflection?: boolean;
  studioShadow?: boolean;
  studioScale?: number;
  sizes?: string[];
  sizePrices?: Record<string, number>;
  outOfStockSizes?: string[];
  colors?: string[];
  materials?: string[];
}

export interface CartItem extends Product {
  qty: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedMaterial?: string;
}

export interface User {
  uid: string;
  name: string;
  email: string;
  role: 'admin' | 'customer';
}

export interface Order {
  id: string;
  userEmail?: string;
  items: CartItem[];
  total: number;
  customerName: string;
  customerPhone: string;
  shippingAddress: string; // Added address field
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered';
  createdAt: string;
  couponCode?: string;
  couponDiscount?: number;
  paymentMethod?: 'cod' | 'paypal';
  paymentStatus?: 'unpaid' | 'paid';
  paypalOrderId?: string;
  paypalCaptureId?: string;
  stockDeducted?: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minSpend?: number;
  isActive: boolean;
  createdAt: string;
}

export interface FilterState {
  category: string;
  minPrice: number;
  maxPrice: number;
  search: string;
}

export interface StoreSettings {
  whatsappNumber: string;
  whatsappWebhookEnabled: boolean;
  whatsappWebhookUrl: string;
  googleSpreadsheetUrl?: string;
  googleSheetsWebhookUrl?: string;
  googleSheetsSyncEnabled?: boolean;
}

export interface CategoryItem {
  id: string;
  name: string;
  icon: string;
  description: string;
  gradient: string;
  createdAt: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  phone: string;
  address: string;
  city: string;
  postalCode?: string;
  isDefault?: boolean;
}

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type ExtractionMethod =
  | 'json-ld'
  | 'open-graph'
  | 'schema-org'
  | 'html-selectors'
  | 'js-hydration'
  | 'browser-render';

export interface ImportedImageCandidate {
  url: string;
  suspiciousReason?: string;
  importedUrl?: string;
  bgRemovedUrl?: string;
}

export interface ExtractedProductData {
  sourceUrl: string;
  domain: string;
  title: string;
  description: string;
  images: string[];
  imageCandidates: ImportedImageCandidate[];
  videoUrl?: string;
  originalPrice: number | null;
  discountPrice: number | null;
  currency: string;
  sku: string;
  brand: string;
  category: string;
  specs: ProductSpec[];
  colors: string[];
  sizes: string[];
  variations: ProductVariationOption[];
  stock: number | null;
  stockText: string;
  rating: number | null;
  reviewCount: number | null;
  extractionMethod: ExtractionMethod;
  methodsAttempted: ExtractionMethod[];
  warnings: string[];
  requiresJsRendering?: boolean;
}

export interface ImportLog {
  id: string;
  url: string;
  domain: string;
  status: 'extracted' | 'draft' | 'published' | 'duplicate' | 'blocked' | 'failed';
  extractionMethod?: ExtractionMethod;
  productTitle?: string;
  productId?: string;
  sku?: string;
  supplierPrice?: number;
  sellingPrice?: number;
  message?: string;
  createdAt: string;
}