import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { CartItem, Product } from '../types';
import { calculateCartTotal, getVariantBasePrice, updateCartPrices } from '../utils/pricing';
import {
  clampCartItemsToLiveStock,
  getCartLineKey,
  getMaxAllowedQtyForLine,
} from '../utils/cartStock';

interface CartContextType {
  cart: CartItem[];
  addToCart: (
    product: Product, 
    qty: number, 
    selectedSize?: string, 
    selectedColor?: string, 
    selectedMaterial?: string
  ) => void;
  removeFromCart: (productId: string, selectedSize?: string, selectedColor?: string, selectedMaterial?: string) => void;
  updateQty: (productId: string, qty: number, selectedSize?: string, selectedColor?: string, selectedMaterial?: string) => void;
  syncCartStock: (liveProducts: Product[]) => boolean;
  syncCartPrices: (liveProducts: Product[]) => void;
  clearCart: () => void;
  cartTotal: number;
  cartCount: number;
  isCartOpen: boolean;
  toggleCart: (isOpen?: boolean) => void;
  stockNotice: string | null;
  clearStockNotice: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

interface CartProviderProps {
  children: ReactNode;
}

export const CartProvider: React.FC<CartProviderProps> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('wr_cart');
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is CartItem =>
        item !== null && typeof item === 'object' &&
        typeof item.id === 'string' && typeof item.title === 'string' &&
        Array.isArray(item.images) && typeof item.price_retail === 'number' &&
        Number.isFinite(item.price_retail) && typeof item.stock === 'number' &&
        Number.isFinite(item.stock) && Number.isInteger(item.qty) && item.qty > 0
      );
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [stockNotice, setStockNotice] = useState<string | null>(null);

  // Keep the bag usable for this session even if browser storage is unavailable.
  useEffect(() => {
    try {
      localStorage.setItem('wr_cart', JSON.stringify(cart));
    } catch {
      console.warn('Unable to save the shopping bag in this browser.');
    }
  }, [cart]);

  useEffect(() => {
    if (!stockNotice) return;
    const timer = setTimeout(() => setStockNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [stockNotice]);

  const clearStockNotice = useCallback(() => setStockNotice(null), []);

  const addToCart = (
    product: Product, 
    qty: number, 
    selectedSize?: string, 
    selectedColor?: string, 
    selectedMaterial?: string
  ) => {
    const safeAddQty = Math.max(1, Math.floor(qty || 1));
    const variantPrice = getVariantBasePrice(product, selectedSize);
    const targetKey = getCartLineKey({
      id: product.id,
      selectedSize,
      selectedColor,
      selectedMaterial,
    });

    let noticeToShow: string | null = null;
    setCart(prev => {
      const maxAllowed = getMaxAllowedQtyForLine(
        prev,
        product,
        selectedSize,
        selectedColor,
        selectedMaterial
      );
      if (maxAllowed <= 0) {
        noticeToShow =
          product.stock <= 0 || (selectedSize && product.outOfStockSizes?.includes(selectedSize))
            ? `${product.title} is currently out of stock.`
            : `All ${product.stock} available unit${product.stock === 1 ? '' : 's'} of ${product.title} are already in your bag.`;
        return prev;
      }

      const existingIndex = prev.findIndex(item => getCartLineKey(item) === targetKey);
      if (existingIndex > -1) {
        const currentQty = prev[existingIndex].qty;
        const clampedQty = Math.min(maxAllowed, currentQty + safeAddQty);
        if (clampedQty === currentQty) {
          noticeToShow = `Maximum stock reached (${maxAllowed}) for ${product.title}.`;
          return prev;
        }
        if (clampedQty < currentQty + safeAddQty) {
          noticeToShow = `Adjusted ${product.title} to maximum available stock (${maxAllowed}).`;
        }
        return prev.map((item, idx) => 
          idx === existingIndex
            ? {
                ...item,
                stock: product.stock,
                outOfStockSizes: product.outOfStockSizes,
                price_retail: variantPrice,
                qty: clampedQty,
              }
            : item
        );
      }

      const initialQty = Math.min(maxAllowed, safeAddQty);
      if (initialQty < safeAddQty) {
        noticeToShow = `Only ${maxAllowed} unit${maxAllowed === 1 ? '' : 's'} of ${product.title} available — added ${initialQty}.`;
      }
      return [...prev, { 
        ...product,
        price_retail: variantPrice,
        qty: initialQty, 
        selectedSize, 
        selectedColor, 
        selectedMaterial 
      }];
    });

    queueMicrotask(() => {
      if (noticeToShow) setStockNotice(noticeToShow);
    });
    setIsCartOpen(true);
  };

  const removeFromCart = (
    productId: string, 
    selectedSize?: string, 
    selectedColor?: string, 
    selectedMaterial?: string
  ) => {
    const targetKey = getCartLineKey({ id: productId, selectedSize, selectedColor, selectedMaterial });
    setCart(prev => prev.filter(item => getCartLineKey(item) !== targetKey));
  };

  const updateQty = (
    productId: string, 
    qty: number, 
    selectedSize?: string, 
    selectedColor?: string, 
    selectedMaterial?: string
  ) => {
    if (qty < 1) {
      removeFromCart(productId, selectedSize, selectedColor, selectedMaterial);
      return;
    }
    const targetKey = getCartLineKey({ id: productId, selectedSize, selectedColor, selectedMaterial });
    let noticeToShow: string | null = null;
    setCart(prev => prev.map(item => {
      if (getCartLineKey(item) !== targetKey) return item;
      const maxAllowed = getMaxAllowedQtyForLine(
        prev,
        item,
        selectedSize,
        selectedColor,
        selectedMaterial
      );
      if (maxAllowed <= 0) {
        noticeToShow = `${item.title} is out of stock.`;
        return item;
      }
      const nextQty = Math.min(maxAllowed, Math.floor(qty));
      if (qty > maxAllowed) {
        noticeToShow = `Only ${maxAllowed} unit${maxAllowed === 1 ? '' : 's'} left in stock for ${item.title}.`;
      }
      return { ...item, qty: nextQty };
    }));
    queueMicrotask(() => {
      if (noticeToShow) setStockNotice(noticeToShow);
    });
  };

  const syncCartStock = useCallback((liveProducts: Product[]): boolean => {
    let didAdjust = false;
    setCart(prev => {
      const { items, adjusted } = clampCartItemsToLiveStock(prev, liveProducts);
      didAdjust = adjusted;
      return items;
    });
    return didAdjust;
  }, []);

  const syncCartPrices = useCallback((liveProducts: Product[]) => {
    setCart(previous => updateCartPrices(previous, liveProducts));
  }, []);

  const clearCart = () => {
    setCart([]);
    setStockNotice(null);
  };

  const toggleCart = (isOpen?: boolean) => {
    setIsCartOpen(prev => isOpen ?? !prev);
  };

  const cartTotal = calculateCartTotal(cart);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  return (
    <CartContext.Provider value={{ 
      cart, addToCart, removeFromCart, updateQty, syncCartStock, syncCartPrices, clearCart,
      cartTotal, cartCount, isCartOpen, toggleCart, stockNotice, clearStockNotice
    }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider");
  return context;
};