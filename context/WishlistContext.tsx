import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

const WISHLIST_STORAGE_KEY = 'wr_wishlist';
const RECENT_STORAGE_KEY = 'wr_recently_viewed';
const MAX_RECENT_ITEMS = 8;

interface WishlistContextType {
  wishlistIds: string[];
  recentlyViewedIds: string[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => void;
  removeFromWishlist: (productId: string) => void;
  clearWishlist: () => void;
  recordProductView: (productId: string) => void;
  wishlistCount: number;
  isWishlistOpen: boolean;
  toggleWishlistDrawer: (isOpen?: boolean) => void;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Provides persisted wishlist favorites and recently viewed product tracking. */
export const WishlistProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readStringArray(WISHLIST_STORAGE_KEY));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => readStringArray(RECENT_STORAGE_KEY));
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentlyViewedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentlyViewedIds]);

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback((productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev]
    );
  }, []);

  const removeFromWishlist = useCallback((productId: string) => {
    setWishlistIds((prev) => prev.filter((id) => id !== productId));
  }, []);

  const clearWishlist = useCallback(() => {
    setWishlistIds([]);
  }, []);

  const recordProductView = useCallback((productId: string) => {
    if (!productId) return;
    setRecentlyViewedIds((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, MAX_RECENT_ITEMS));
  }, []);

  const toggleWishlistDrawer = useCallback((isOpen?: boolean) => {
    setIsWishlistOpen((prev) => isOpen ?? !prev);
  }, []);

  return (
    <WishlistContext.Provider
      value={{
        wishlistIds,
        recentlyViewedIds,
        isWishlisted,
        toggleWishlist,
        removeFromWishlist,
        clearWishlist,
        recordProductView,
        wishlistCount: wishlistIds.length,
        isWishlistOpen,
        toggleWishlistDrawer,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = (): WishlistContextType => {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
};
