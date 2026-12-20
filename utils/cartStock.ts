import { CartItem, Order, Product } from '../types';

export interface StockValidationIssue {
  lineKey: string;
  productId: string;
  title: string;
  requestedQty: number;
  availableStock: number;
  reason: 'out_of_stock' | 'size_out_of_stock' | 'insufficient_stock';
}

export interface StockValidationResult {
  valid: boolean;
  issues: StockValidationIssue[];
}

/** Build a stable key distinguishing cart lines by product ID and variant options. */
export function getCartLineKey(
  item: Pick<CartItem, 'id' | 'selectedSize' | 'selectedColor' | 'selectedMaterial'>
): string {
  return `${item.id}-${item.selectedSize || ''}-${item.selectedColor || ''}-${item.selectedMaterial || ''}`;
}

/** Determine available stock for a product and optional size selection. */
export function getAvailableProductStock(
  product: Pick<Product, 'stock' | 'outOfStockSizes'>,
  selectedSize?: string
): number {
  const numericStock = Number.isFinite(product.stock) ? Math.floor(product.stock) : 0;
  if (numericStock <= 0) return 0;
  if (selectedSize && product.outOfStockSizes?.includes(selectedSize)) {
    return 0;
  }
  return numericStock;
}

/** Sum quantities already in cart for other variant lines of the same product. */
export function getOtherVariantsQtyInCart(
  cart: CartItem[],
  productId: string,
  excludeLineKey: string
): number {
  return cart.reduce((sum, item) => {
    if (item.id !== productId) return sum;
    if (getCartLineKey(item) === excludeLineKey) return sum;
    return sum + Math.max(0, Math.floor(item.qty || 0));
  }, 0);
}

/** Compute the maximum quantity allowed on a single cart line given shared product stock. */
export function getMaxAllowedQtyForLine(
  cart: CartItem[],
  product: Pick<Product, 'id' | 'stock' | 'outOfStockSizes'>,
  selectedSize?: string,
  selectedColor?: string,
  selectedMaterial?: string
): number {
  const variantStock = getAvailableProductStock(product, selectedSize);
  if (variantStock <= 0) return 0;
  const lineKey = getCartLineKey({
    id: product.id,
    selectedSize,
    selectedColor,
    selectedMaterial,
  });
  const otherQty = getOtherVariantsQtyInCart(cart, product.id, lineKey);
  return Math.max(0, variantStock - otherQty);
}

/** Validate all cart lines against fresh product stock from Firestore. */
export function validateCartStock(
  cart: CartItem[],
  products: Product[]
): StockValidationResult {
  if (cart.length === 0) {
    return { valid: true, issues: [] };
  }

  const productMap = new Map<string, Product>();
  for (const p of products) {
    productMap.set(p.id, p);
  }

  // Track cumulative requested units per product across multiple size/color lines
  const requestedByProduct = new Map<string, number>();
  for (const item of cart) {
    const qty = Math.max(0, Math.floor(item.qty || 0));
    requestedByProduct.set(item.id, (requestedByProduct.get(item.id) || 0) + qty);
  }

  const issues: StockValidationIssue[] = [];
  const reportedProductIds = new Set<string>();

  for (const item of cart) {
    const liveProduct = productMap.get(item.id) || item;
    const lineKey = getCartLineKey(item);
    const liveStock = Math.max(0, Math.floor(liveProduct.stock || 0));
    const isSizeSoldOut = Boolean(
      item.selectedSize && liveProduct.outOfStockSizes?.includes(item.selectedSize)
    );

    if (liveStock <= 0) {
      if (!reportedProductIds.has(item.id)) {
        reportedProductIds.add(item.id);
        issues.push({
          lineKey,
          productId: item.id,
          title: liveProduct.title,
          requestedQty: requestedByProduct.get(item.id) || item.qty,
          availableStock: 0,
          reason: 'out_of_stock',
        });
      }
      continue;
    }

    if (isSizeSoldOut) {
      issues.push({
        lineKey,
        productId: item.id,
        title: `${liveProduct.title} (${item.selectedSize})`,
        requestedQty: item.qty,
        availableStock: 0,
        reason: 'size_out_of_stock',
      });
      continue;
    }

    const totalRequested = requestedByProduct.get(item.id) || item.qty;
    if (totalRequested > liveStock && !reportedProductIds.has(item.id)) {
      reportedProductIds.add(item.id);
      issues.push({
        lineKey,
        productId: item.id,
        title: liveProduct.title,
        requestedQty: totalRequested,
        availableStock: liveStock,
        reason: 'insufficient_stock',
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/** Detect selections that no longer exist, or newly required choices missing from a bag line. */
export function findInvalidCartOptions(cart: CartItem[], products: Product[]): CartItem[] {
  const byId = new Map(products.map(product => [product.id, product]));
  return cart.filter(item => {
    const product = byId.get(item.id);
    if (!product) return false;
    return ([
      [item.selectedSize, product.sizes],
      [item.selectedColor, product.colors],
      [item.selectedMaterial, product.materials],
    ] as Array<[string | undefined, string[] | undefined]>).some(([selection, options]) => {
      const valid = (options || []).filter(value => value.trim());
      return selection ? !valid.includes(selection) : valid.length > 0;
    });
  });
}

/** Clamp cart quantities cleanly against fresh product stock, removing 0-stock items. */
export function clampCartItemsToLiveStock(
  cart: CartItem[],
  products: Product[]
): { items: CartItem[]; adjusted: boolean } {
  const productMap = new Map<string, Product>();
  for (const p of products) {
    productMap.set(p.id, p);
  }

  const remainingByProduct = new Map<string, number>();
  let adjusted = false;
  const nextItems: CartItem[] = [];

  for (const item of cart) {
    const liveProduct = productMap.get(item.id) || item;
    const isSizeSoldOut = Boolean(
      item.selectedSize && liveProduct.outOfStockSizes?.includes(item.selectedSize)
    );
    const liveStock = isSizeSoldOut ? 0 : Math.max(0, Math.floor(liveProduct.stock || 0));

    if (!remainingByProduct.has(item.id)) {
      remainingByProduct.set(item.id, liveStock);
    }

    const availableRemaining = isSizeSoldOut ? 0 : (remainingByProduct.get(item.id) || 0);
    const desiredQty = Math.max(0, Math.floor(item.qty || 0));
    const allowedQty = Math.min(desiredQty, availableRemaining);

    if (allowedQty !== desiredQty || liveProduct.stock !== item.stock) {
      adjusted = adjusted || allowedQty !== desiredQty;
    }

    if (allowedQty <= 0) {
      adjusted = true;
      continue;
    }

    remainingByProduct.set(item.id, Math.max(0, availableRemaining - allowedQty));
    nextItems.push({
      ...item,
      stock: Math.max(0, Math.floor(liveProduct.stock || 0)),
      outOfStockSizes: liveProduct.outOfStockSizes,
      qty: allowedQty,
    });
  }

  return { items: nextItems, adjusted };
}

/** Compute net product stock updates for an order's line items without mutating inputs. */
export function computeProductStockDeductions(
  orderItems: Order['items'],
  products: Product[]
): Product[] {
  const qtyByProductId = new Map<string, number>();

  for (const item of orderItems) {
    const qty = Math.max(0, Math.floor(item.qty || 0));
    if (qty <= 0) continue;
    const matched = products.find((p) => p.id === item.id || (Boolean(item.slug) && p.slug === item.slug));
    if (!matched) continue;
    qtyByProductId.set(matched.id, (qtyByProductId.get(matched.id) || 0) + qty);
  }

  const updates: Product[] = [];
  for (const product of products) {
    const orderedQty = qtyByProductId.get(product.id) || 0;
    if (orderedQty <= 0) continue;
    const nextStock = Math.max(0, Math.floor(product.stock || 0) - orderedQty);
    if (nextStock !== product.stock) {
      updates.push({ ...product, stock: nextStock });
    }
  }
  return updates;
}
