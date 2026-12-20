import { 
  collection, 
  getDocs, 
  doc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  writeBatch,
  getDoc,
  setDoc
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Product, Order, StoreSettings, Coupon, CategoryItem, ProductReview, ImportLog } from '../types';
import { MOCK_PRODUCTS, WHATSAPP_NUMBER, DEFAULT_CATEGORIES, GOOGLE_WORKSPACE_SHEET_URL } from '../constants';
import { getCandidateProductSlugs, getCanonicalProductSlug } from '../utils/slug';
import { buildOrderTrackingRecord, computeTrackingPhoneHash } from '../utils/orderTracking';
import { categoryKey, uniqueCategories } from '../utils/categories';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errInfo = {
    error: errorMessage,
    operationType,
    path,
    userId: auth.currentUser?.uid || null,
    email: auth.currentUser?.email || null,
  };
  
  let serialized = "";
  try {
    serialized = JSON.stringify(errInfo);
  } catch (e) {
    serialized = JSON.stringify({
      error: String(errorMessage),
      operationType: String(operationType),
      path: String(path)
    });
  }
  
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

// Helper to implement a timeout on any Firestore operation
async function runWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = 3000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Firestore timeout"));
    }, timeoutMs);

    promise
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

class StoreService {
  private inflightPublicCatalog: Promise<{ products: Product[]; source: 'live' | 'cache' | 'unavailable' }> | null = null;
  private inflightCategories: Promise<CategoryItem[]> | null = null;
  private recentEdgeCategories: { data: CategoryItem[]; fetchedAt: number } | null = null;

  private async fetchEdgeCatalogSnapshot(): Promise<{ products: Product[]; categories: CategoryItem[] } | null> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
    try {
      const res = await fetch('/api/catalog', {
        signal: AbortSignal.timeout(2000),
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) return null;

      const payload = (await res.json()) as { products?: unknown; categories?: unknown };
      if (!Array.isArray(payload.products)) return null;

      const products = (payload.products as Product[]).map((p) => this.normalizeProduct(p));
      const categories = Array.isArray(payload.categories)
        ? uniqueCategories([...(payload.categories as CategoryItem[])]).sort((a, b) => a.name.localeCompare(b.name))
        : [];

      if (products.length > 0) this.saveLocalProducts(products);
      if (categories.length > 0) {
        this.saveLocalCategories(categories);
        this.recentEdgeCategories = { data: categories, fetchedAt: Date.now() };
      }
      return { products, categories };
    } catch {
      return null;
    }
  }

  private getCachedWorkspaceSettings(): StoreSettings | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('store_settings');
      return raw ? (JSON.parse(raw) as StoreSettings) : null;
    } catch {
      return null;
    }
  }

  private triggerWorkspaceSync(payload: Record<string, unknown>, requireAdminAuth: boolean): void {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    void (async () => {
      try {
        const cached = this.getCachedWorkspaceSettings();
        if (cached && !cached.googleSheetsSyncEnabled) return;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (requireAdminAuth && auth.currentUser) {
          await auth.authStateReady();
          const token = await auth.currentUser.getIdToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        }
        await fetch('/api/workspace/sync', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
      } catch {
        // Background Google Workspace sync must never block storefront or Admin actions
      }
    })();
  }

  /** Push full catalog, categories, and orders snapshot to the configured Google Workspace Sheet. */
  async syncAllToGoogleWorkspace(params: {
    products: Product[];
    orders: Order[];
    categories: CategoryItem[];
    webhookUrl?: string;
  }): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
    await auth.authStateReady();
    const token = await auth.currentUser?.getIdToken();
    const categoryCounts = new Map<string, number>();
    params.products.forEach((p) => {
      const k = categoryKey(p.category);
      categoryCounts.set(k, (categoryCounts.get(k) || 0) + 1);
    });
    const res = await fetch('/api/workspace/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        event: 'full.sync',
        ...(params.webhookUrl?.trim() ? { webhookUrl: params.webhookUrl.trim() } : {}),
        products: params.products,
        orders: params.orders,
        categories: params.categories.map((c) => ({
          ...c,
          productCount: categoryCounts.get(categoryKey(c.name)) || 0,
        })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; skipped?: boolean; error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Sync failed (HTTP ${res.status}).`);
    }
    return { ok: Boolean(data.ok), skipped: data.skipped };
  }

  private getCacheKey(base: string): string {
    const projectId = (db as { app?: { options?: { projectId?: string } } })?.app?.options?.projectId;
    return projectId ? `${base}_${projectId}` : base;
  }

  // Products
  private getLocalProducts(): Product[] {
    try {
      const local = localStorage.getItem(this.getCacheKey('cached_products'));
      if (local) {
        return JSON.parse(local);
      }
    } catch (e) {
      console.warn("Failed to parse cached products:", e instanceof Error ? e.message : String(e));
    }
    return MOCK_PRODUCTS;
  }

  private saveLocalProducts(products: Product[]): void {
    try {
      localStorage.setItem(this.getCacheKey('cached_products'), JSON.stringify(products));
    } catch (e) {
      console.warn("Failed to serialize products to localStorage:", e instanceof Error ? e.message : String(e));
    }
  }

  private normalizeProduct(product: Product): Product {
    return {
      ...product,
      slug: getCanonicalProductSlug(product.slug),
    };
  }

  private stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
    const clean: Partial<T> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        (clean as Record<string, unknown>)[k] = v;
      }
    }
    return clean;
  }

  getCachedProductsSync(options?: { includeDrafts?: boolean }): Product[] {
    const list = this.getLocalProducts().map((p) => this.normalizeProduct(p));
    return options?.includeDrafts ? list : list.filter((p) => p.status !== 'draft');
  }

  /** Cached catalog only; do not substitute demo products. */
  getStoredProductsSync(options?: { includeDrafts?: boolean }): Product[] {
    try {
      const raw = localStorage.getItem(this.getCacheKey('cached_products'));
      if (!raw) return [];
      const data: unknown = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      const products = (data as Product[]).map((p) => this.normalizeProduct(p));
      return options?.includeDrafts ? products : products.filter((p) => p.status !== 'draft');
    } catch {
      return [];
    }
  }

  async getProducts(options?: { includeDrafts?: boolean }): Promise<Product[]> {
    const result = await this.getProductsWithStatus(options);
    return result.source === 'unavailable' ? this.getCachedProductsSync(options) : result.products;
  }

  async getProductsWithStatus(options?: { includeDrafts?: boolean }): Promise<{ products: Product[]; source: 'live' | 'cache' | 'unavailable' }> {
    const runFetch = async (): Promise<{ products: Product[]; source: 'live' | 'cache' | 'unavailable' }> => {
      const filterVisible = (items: Product[]) =>
        options?.includeDrafts ? items : items.filter((p) => p.status !== 'draft');

      const firestoreFetch = (async () => {
        const snapshot = await getDocs(collection(db, 'products'));
        const products: Product[] = [];
        snapshot.forEach((doc) => products.push(this.normalizeProduct({ id: doc.id, ...doc.data() } as Product)));
        return { products, fromCache: snapshot.metadata.fromCache };
      })();

      const timedFirestore = runWithTimeout(firestoreFetch, 2500);

      try {
        if (!options?.includeDrafts && typeof window !== 'undefined') {
          const edgePromise = this.fetchEdgeCatalogSnapshot();
          const firstWinner = await Promise.race([
            edgePromise.then((snap) => (snap ? ({ kind: 'edge' as const, snap }) : null)),
            timedFirestore.then((res) => ({ kind: 'firestore' as const, res })),
          ]);

          if (firstWinner?.kind === 'edge') {
            // Keep Firestore cache synced in background and prevent unhandled rejection if blocked
            void timedFirestore
              .then((res) => {
                if (!res.fromCache && res.products.length > 0) this.saveLocalProducts(res.products);
              })
              .catch(() => undefined);
            return { products: filterVisible(firstWinner.snap.products), source: 'live' };
          }
          if (firstWinner?.kind === 'firestore') {
            const { res } = firstWinner;
            if (!res.fromCache) this.saveLocalProducts(res.products);
            const products = filterVisible(res.products);
            if (res.fromCache && products.length === 0) {
              const stored = this.getStoredProductsSync(options);
              return { products: stored, source: stored.length ? 'cache' : 'unavailable' };
            }
            return { products, source: res.fromCache ? 'cache' : 'live' };
          }
        }

        const result = await timedFirestore;
        if (!result.fromCache) this.saveLocalProducts(result.products);
        const products = filterVisible(result.products);
        if (result.fromCache && products.length === 0) {
          const stored = this.getStoredProductsSync(options);
          return { products: stored, source: stored.length ? 'cache' : 'unavailable' };
        }
        return { products, source: result.fromCache ? 'cache' : 'live' };
      } catch (error) {
        console.warn('Firestore: catalog unavailable.', error instanceof Error ? error.message : String(error));
        const products = this.getStoredProductsSync(options);
        return { products, source: products.length ? 'cache' : 'unavailable' };
      }
    };

    if (!options?.includeDrafts && typeof window !== 'undefined') {
      if (!this.inflightPublicCatalog) {
        this.inflightPublicCatalog = runFetch().finally(() => {
          this.inflightPublicCatalog = null;
        });
      }
      return this.inflightPublicCatalog;
    }

    return runFetch();
  }

  async getProductBySlug(slug: string): Promise<Product | undefined> {
    const candidates = getCandidateProductSlugs(slug);
    const canonicalSlug = getCanonicalProductSlug(slug);
    const findInList = (list: Product[]) =>
      list.find(p => p.status !== 'draft' && (p.slug === canonicalSlug || candidates.includes(p.slug)));
    const findStored = () => findInList(this.getStoredProductsSync());
    try {
      const fetchPromise = (async () => {
        const q = candidates.length === 1
          ? query(collection(db, 'products'), where('slug', '==', candidates[0]))
          : query(collection(db, 'products'), where('slug', 'in', candidates));
        const snapshot = await getDocs(q);
        const doc = snapshot.docs[0];
        const product = doc ? this.normalizeProduct({ id: doc.id, ...doc.data() } as Product) : undefined;
        return { product: product?.status === 'draft' ? undefined : product, fromCache: snapshot.metadata.fromCache };
      })();

      const timedFirestore = runWithTimeout(fetchPromise, 2500);
      if (typeof window !== 'undefined') {
        const edgePromise = this.fetchEdgeCatalogSnapshot();
        const firstWinner = await Promise.race([
          edgePromise.then((snap) => (snap ? ({ kind: 'edge' as const, snap }) : null)),
          timedFirestore.then((res) => ({ kind: 'firestore' as const, res })),
        ]);

        if (firstWinner?.kind === 'edge') {
          void timedFirestore.catch(() => undefined);
          return findInList(firstWinner.snap.products);
        }
        if (firstWinner?.kind === 'firestore') {
          const { res } = firstWinner;
          if (res.product) return res.product;
          if (!res.fromCache) return undefined;
          const cached = findStored();
          if (cached) return cached;
          throw new Error('Product unavailable offline');
        }
      }

      const result = await timedFirestore;
      if (result.product) return result.product;
      if (!result.fromCache) return undefined;
      const cached = findStored();
      if (cached) return cached;
      throw new Error('Product unavailable offline');
    } catch (error) {
      console.warn('Firestore: product details unavailable.', error instanceof Error ? error.message : String(error));
      const cached = findStored();
      if (cached) return cached;
      throw new Error('Unable to load this product right now. Please check your connection and try again.');
    }
  }

  async addProduct(product: Omit<Product, 'id' | 'createdAt'>): Promise<Product> {
    const localId = 'local_' + Math.random().toString(36).substring(2, 9);
    const createdAt = new Date().toISOString();
    const cleanPayload = this.stripUndefined({
      ...product,
      createdAt,
    }) as Omit<Product, 'id'>;

    const mockProduct: Product = {
      id: localId,
      ...cleanPayload,
    } as Product;

    try {
      const addPromise = (async () => {
        const docRef = await addDoc(collection(db, 'products'), cleanPayload);
        return { id: docRef.id, ...cleanPayload } as Product;
      })();

      const added = await runWithTimeout(addPromise, 3000);
      const current = this.getLocalProducts().filter(p => p.id !== localId);
      current.unshift(added);
      this.saveLocalProducts(current);
      this.triggerWorkspaceSync({ event: 'product.upsert', product: added }, true);
      return added;
    } catch (error) {
      console.warn("Firestore: addProduct failed/timed out. Falling back to local localStorage update.", error instanceof Error ? error.message : String(error));
      const current = this.getLocalProducts();
      current.unshift(mockProduct);
      this.saveLocalProducts(current);
      return mockProduct;
    }
  }

  async updateProduct(product: Product): Promise<void> {
    const cleanProduct = this.stripUndefined(product as unknown as Record<string, unknown>) as unknown as Product;
    const current = this.getLocalProducts();
    const updatedList = current.map(p => p.id === cleanProduct.id ? cleanProduct : p);
    this.saveLocalProducts(updatedList);

    try {
      const updatePromise = (async () => {
        const productRef = doc(db, 'products', cleanProduct.id);
        const { id, ...data } = cleanProduct;
        await updateDoc(productRef, data);
      })();
      await runWithTimeout(updatePromise, 3000);
      this.triggerWorkspaceSync({ event: 'product.upsert', product: cleanProduct }, true);
    } catch (error) {
      console.warn(`Firestore: updateProduct failed/timed out for ${product.id}. Change persists in local storage.`, error instanceof Error ? error.message : String(error));
    }
  }

  async deleteProduct(id: string): Promise<void> {
    const current = this.getLocalProducts();
    const updatedList = current.filter(p => p.id !== id);
    this.saveLocalProducts(updatedList);

    try {
      const deletePromise = deleteDoc(doc(db, 'products', id));
      await runWithTimeout(deletePromise, 3000);
      this.triggerWorkspaceSync({ event: 'product.delete', productId: id }, true);
    } catch (error) {
      console.warn(`Firestore: deleteProduct failed/timed out for product ${id}. Local cache remains updated.`, error instanceof Error ? error.message : String(error));
    }
  }

  // Orders
  private getLocalOrders(email?: string): Order[] {
    try {
      const local = localStorage.getItem('cached_orders');
      if (local) {
        const allOrders: Order[] = JSON.parse(local);
        if (email) {
          return allOrders.filter(o => o.userEmail === email);
        }
        return allOrders;
      }
    } catch (e) {
      console.warn("Failed to parse cached orders:", e instanceof Error ? e.message : String(e));
    }
    return [];
  }

  private saveLocalOrders(orders: Order[]): void {
    try {
      const existing = this.getLocalOrders();
      const orderMap = new Map<string, Order>();
      
      existing.forEach(o => orderMap.set(o.id, o));
      orders.forEach(o => orderMap.set(o.id, o));
      
      const combined = Array.from(orderMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      
      localStorage.setItem('cached_orders', JSON.stringify(combined));
    } catch (e) {
      console.warn("Failed to serialize orders to localStorage:", e instanceof Error ? e.message : String(e));
    }
  }

  async syncOrderTrackingRecord(order: Order): Promise<void> {
    if (!order.id || !order.customerPhone) return;
    try {
      const phoneHash = await computeTrackingPhoneHash(order.id, order.customerPhone);
      if (!phoneHash) return;
      const trackingPayload = buildOrderTrackingRecord(order, phoneHash);
      await runWithTimeout(
        setDoc(doc(db, 'orderTracking', order.id), trackingPayload),
        2000
      );
    } catch (error) {
      console.warn(
        `Firestore: syncOrderTrackingRecord skipped for ${order.id}:`,
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  async createOrder(order: Omit<Order, 'id' | 'createdAt'>): Promise<Order & { persisted: boolean }> {
    const cleanOrder: Omit<Order, 'id' | 'createdAt'> = {
      items: order.items,
      total: Math.round(order.total),
      customerName: order.customerName.trim(),
      customerPhone: order.customerPhone.trim(),
      shippingAddress: order.shippingAddress.trim(),
      status: order.status,
      ...(order.userEmail ? { userEmail: order.userEmail } : {}),
      ...(order.couponCode ? { couponCode: order.couponCode } : {}),
      ...(typeof order.couponDiscount === 'number' && order.couponDiscount > 0
        ? { couponDiscount: Math.round(order.couponDiscount) }
        : {}),
      ...(order.paymentMethod ? { paymentMethod: order.paymentMethod } : {}),
      ...(order.paymentStatus ? { paymentStatus: order.paymentStatus } : {}),
      ...(order.paypalOrderId ? { paypalOrderId: order.paypalOrderId } : {}),
      ...(order.paypalCaptureId ? { paypalCaptureId: order.paypalCaptureId } : {}),
    };

    const localId = 'order_' + Math.random().toString(36).substring(2, 9).toUpperCase();
    const mockOrder: Order = {
      id: localId,
      ...cleanOrder,
      createdAt: new Date().toISOString()
    };

    try {
      const addPromise = (async () => {
        const newOrderData = {
          ...cleanOrder,
          createdAt: new Date().toISOString()
        };
        const docRef = await addDoc(collection(db, 'orders'), newOrderData);
        const createdOrder = { id: docRef.id, ...newOrderData } as Order;
        await this.syncOrderTrackingRecord(createdOrder);
        return createdOrder;
      })();

      const created = await runWithTimeout(addPromise, 2500);
      this.saveLocalOrders([created]);
      this.triggerWorkspaceSync({ event: 'order.upsert', order: created }, false);
      return { ...created, persisted: true };
    } catch (error) {
      console.warn("Firestore: createOrder failed or timed out. Operates in elegant offline checkout mode.", error instanceof Error ? error.message : String(error));
      this.saveLocalOrders([mockOrder]);
      return { ...mockOrder, persisted: false };
    }
  }

  async getOrders(): Promise<Order[]> {
    try {
      const fetchPromise = (async () => {
        const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        const orders: Order[] = [];
        querySnapshot.forEach((doc) => {
          orders.push({ id: doc.id, ...doc.data() } as Order);
        });
        return orders;
      })();

      const orders = await runWithTimeout(fetchPromise, 1500);
      this.saveLocalOrders(orders);
      return orders;
    } catch (error) {
      console.warn("Firestore: getOrders failed or timed out. Falling back to local offline cache.", error instanceof Error ? error.message : String(error));
      return this.getLocalOrders();
    }
  }

  async getUserOrders(email: string): Promise<Order[]> {
    return (await this.getUserOrdersWithStatus(email)).orders;
  }

  async getUserOrdersWithStatus(email: string): Promise<{ orders: Order[]; source: 'live' | 'cache' | 'unavailable' }> {
    try {
      const fetchPromise = (async () => {
        const q = query(collection(db, 'orders'), where('userEmail', '==', email));
        const snapshot = await getDocs(q);
        const orders: Order[] = [];
        snapshot.forEach((doc) => orders.push({ id: doc.id, ...doc.data() } as Order));
        orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return { orders, fromCache: snapshot.metadata.fromCache };
      })();
      const result = await runWithTimeout(fetchPromise, 1500);
      if (!result.fromCache) this.saveLocalOrders(result.orders);
      if (result.fromCache && result.orders.length === 0) {
        const stored = this.getLocalOrders(email);
        return { orders: stored, source: stored.length ? 'cache' : 'unavailable' };
      }
      return { orders: result.orders, source: result.fromCache ? 'cache' : 'live' };
    } catch (error) {
      console.warn('Firestore: order history unavailable.', error instanceof Error ? error.message : String(error));
      const orders = this.getLocalOrders(email);
      return { orders, source: orders.length ? 'cache' : 'unavailable' };
    }
  }

  async updateOrderStatus(
    orderId: string,
    status: Order['status'],
    extraFields?: Partial<Pick<Order, 'stockDeducted'>>,
    orderSnapshot?: Order
  ): Promise<void> {
    const patch = { status, ...(extraFields || {}) };
    const allLocal = this.getLocalOrders();
    const updated = allLocal.map(o => o.id === orderId ? { ...o, ...patch } : o);
    this.saveLocalOrders(updated);

    try {
      const updatePromise = (async () => {
        const orderRef = doc(db, 'orders', orderId);
        await updateDoc(orderRef, patch);
        if (orderSnapshot) {
          await this.syncOrderTrackingRecord({ ...orderSnapshot, ...patch });
        } else {
          await updateDoc(doc(db, 'orderTracking', orderId), {
            status,
            updatedAt: new Date().toISOString(),
          }).catch(() => {
            // Tracking doc may not exist for legacy orders updated without snapshot
          });
        }
      })();
      await runWithTimeout(updatePromise, 2500);
      if (orderSnapshot) {
        this.triggerWorkspaceSync({ event: 'order.upsert', order: { ...orderSnapshot, ...patch } }, true);
      }
    } catch (error) {
      console.warn(`Firestore: updateOrderStatus failed or timed out for order ${orderId}. Changes persistent in local cache.`, error instanceof Error ? error.message : String(error));
    }
  }

  // Helper to seed initial data
  private async seedProducts(): Promise<Product[]> {
    const fetchPromise = (async () => {
      const batch = writeBatch(db);
      const productsCollection = collection(db, 'products');
      const createdProducts: Product[] = [];

      MOCK_PRODUCTS.forEach(product => {
        const docRef = doc(productsCollection);
        const { id, ...data } = product;
        const pData = { ...data, createdAt: new Date().toISOString() };
        batch.set(docRef, pData);
        createdProducts.push({ id: docRef.id, ...pData } as Product);
      });

      await batch.commit();
      return createdProducts;
    })();

    try {
      return await runWithTimeout(fetchPromise, 2500);
    } catch (error) {
      console.warn("Firestore seeding skipped or timed out. Falling back to local mock products:", error instanceof Error ? error.message : String(error));
      return MOCK_PRODUCTS;
    }
  }

  // Store & Webhook Settings
  async getSettings(): Promise<StoreSettings> {
    const defaultSettings: StoreSettings = {
      whatsappNumber: WHATSAPP_NUMBER,
      whatsappWebhookEnabled: false,
      whatsappWebhookUrl: "",
      googleSpreadsheetUrl: GOOGLE_WORKSPACE_SHEET_URL,
      googleSheetsWebhookUrl: "",
      googleSheetsSyncEnabled: false,
    };

    try {
      const fetchPromise = (async () => {
        const docRef = doc(db, 'settings', 'whatsapp');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          return {
            whatsappNumber: data.whatsappNumber || WHATSAPP_NUMBER,
            whatsappWebhookEnabled: data.whatsappWebhookEnabled ?? false,
            whatsappWebhookUrl: data.whatsappWebhookUrl || "",
            googleSpreadsheetUrl: data.googleSpreadsheetUrl || GOOGLE_WORKSPACE_SHEET_URL,
            googleSheetsWebhookUrl: data.googleSheetsWebhookUrl || "",
            googleSheetsSyncEnabled: data.googleSheetsSyncEnabled ?? false,
          };
        }
        return defaultSettings;
      })();

      const settings = await runWithTimeout(fetchPromise, 1500);
      localStorage.setItem('store_settings', JSON.stringify(settings));
      return settings;
    } catch (error) {
      console.warn("Firestore: getSettings failed or timed out. Falling back to local settings.", error instanceof Error ? error.message : String(error));
      try {
        const local = localStorage.getItem('store_settings');
        if (local) {
          return JSON.parse(local);
        }
      } catch (e) {}
      return defaultSettings;
    }
  }

  async saveSettings(settings: StoreSettings): Promise<void> {
    try {
      localStorage.setItem('store_settings', JSON.stringify(settings));
    } catch (e) {}

    try {
      const savePromise = (async () => {
        const docRef = doc(db, 'settings', 'whatsapp');
        await setDoc(docRef, settings, { merge: true });
      })();
      await runWithTimeout(savePromise, 1500);
    } catch (error) {
      console.warn("Firestore: saveSettings failed or timed out. Changes saved in local storage fallback.", error instanceof Error ? error.message : String(error));
    }
  }

  // Coupons
  private getLocalCoupons(): Coupon[] {
    try {
      const local = localStorage.getItem('cached_coupons');
      if (local) {
        return JSON.parse(local);
      }
    } catch (e) {
      console.warn("Failed to parse cached coupons:", e instanceof Error ? e.message : String(e));
    }
    return [
      { id: 'cp_welcome', code: 'WELCOME10', type: 'percent', value: 10, minSpend: 0, isActive: true, createdAt: new Date().toISOString() },
      { id: 'cp_smile', code: 'SMILE15', type: 'fixed', value: 15, minSpend: 50, isActive: true, createdAt: new Date().toISOString() }
    ];
  }

  private saveLocalCoupons(coupons: Coupon[]): void {
    try {
      localStorage.setItem('cached_coupons', JSON.stringify(coupons));
    } catch (e) {
      console.warn("Failed to serialize coupons to localStorage:", e instanceof Error ? e.message : String(e));
    }
  }

  async getCoupons(): Promise<Coupon[]> {
    try {
      const fetchPromise = (async () => {
        const q = query(collection(db, 'coupons'), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        const coupons: Coupon[] = [];
        querySnapshot.forEach((doc) => {
          coupons.push({ id: doc.id, ...doc.data() } as Coupon);
        });
        return coupons;
      })();

      const coupons = await runWithTimeout(fetchPromise, 1500);
      this.saveLocalCoupons(coupons);
      return coupons;
    } catch (error) {
      console.warn("Firestore: getCoupons failed or timed out. Falling back to local coupons cache.", error instanceof Error ? error.message : String(error));
      return this.getLocalCoupons();
    }
  }

  async getCouponByCode(code: string): Promise<Coupon | undefined> {
    try {
      const fetchPromise = (async () => {
        const q = query(collection(db, 'coupons'), where("code", "==", code.toUpperCase().trim()));
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
          const doc = querySnapshot.docs[0];
          return { id: doc.id, ...doc.data() } as Coupon;
        }
        return undefined;
      })();

      const coupon = await runWithTimeout(fetchPromise, 1500);
      return coupon;
    } catch (error) {
      console.warn(`Firestore: getCouponByCode failed/timed out for code: ${code}. Using local coupons cache.`, error instanceof Error ? error.message : String(error));
      const localCoupons = this.getLocalCoupons();
      return localCoupons.find(c => c.code === code.toUpperCase().trim() && c.isActive);
    }
  }

  async addCoupon(coupon: Omit<Coupon, 'id' | 'createdAt'>): Promise<Coupon> {
    const localId = 'cp_' + Math.random().toString(36).substring(2, 9);
    const mockCoupon: Coupon = {
      id: localId,
      code: coupon.code.toUpperCase().trim(),
      type: coupon.type,
      value: coupon.value,
      minSpend: coupon.minSpend,
      isActive: coupon.isActive,
      createdAt: new Date().toISOString()
    };

    try {
      const addPromise = (async () => {
        const finalCoupon = {
          ...coupon,
          code: coupon.code.toUpperCase().trim(),
          createdAt: new Date().toISOString()
        };
        const docRef = await addDoc(collection(db, 'coupons'), finalCoupon);
        return { id: docRef.id, ...finalCoupon } as Coupon;
      })();

      const added = await runWithTimeout(addPromise, 1500);
      const current = this.getLocalCoupons().filter(c => c.id !== localId);
      current.unshift(added);
      this.saveLocalCoupons(current);
      return added;
    } catch (error) {
      console.warn("Firestore: addCoupon failed/timed out. Changes saved in local storage backup.", error instanceof Error ? error.message : String(error));
      const current = this.getLocalCoupons();
      current.unshift(mockCoupon);
      this.saveLocalCoupons(current);
      return mockCoupon;
    }
  }

  async updateCoupon(coupon: Coupon): Promise<void> {
    const current = this.getLocalCoupons();
    const updatedList = current.map(c => c.id === coupon.id ? coupon : c);
    this.saveLocalCoupons(updatedList);

    try {
      const updatePromise = (async () => {
        const couponRef = doc(db, 'coupons', coupon.id);
        const { id, ...data } = coupon;
        data.code = data.code.toUpperCase().trim();
        await updateDoc(couponRef, data);
      })();
      await runWithTimeout(updatePromise, 1500);
    } catch (error) {
      console.warn(`Firestore: updateCoupon failed or timed out for coupon ${coupon.id}. Changes saved locally.`, error instanceof Error ? error.message : String(error));
    }
  }

  async deleteCoupon(id: string): Promise<void> {
    const current = this.getLocalCoupons();
    const updatedList = current.filter(c => c.id !== id);
    this.saveLocalCoupons(updatedList);

    try {
      const deletePromise = deleteDoc(doc(db, 'coupons', id));
      await runWithTimeout(deletePromise, 1500);
    } catch (error) {
      console.warn(`Firestore: deleteCoupon failed or timed out for coupon ${id}. Deleted locally.`, error instanceof Error ? error.message : String(error));
    }
  }

  // Categories
  private getLocalCategories(): CategoryItem[] {
    try {
      const local = localStorage.getItem(this.getCacheKey('cached_categories'));
      if (local) {
        const parsed: CategoryItem[] = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return uniqueCategories(parsed);
        }
      }
    } catch (e) {
      console.warn("Failed to parse cached categories:", e instanceof Error ? e.message : String(e));
    }
    return DEFAULT_CATEGORIES;
  }

  private saveLocalCategories(categories: CategoryItem[]): void {
    try {
      localStorage.setItem(this.getCacheKey('cached_categories'), JSON.stringify(uniqueCategories(categories)));
    } catch (e) {
      console.warn("Failed to serialize categories to localStorage:", e instanceof Error ? e.message : String(e));
    }
  }

  private async seedCategories(): Promise<CategoryItem[]> {
    const seedPromise = (async () => {
      const batch = writeBatch(db);
      const col = collection(db, 'categories');
      const created: CategoryItem[] = [];
      DEFAULT_CATEGORIES.forEach((cat) => {
        const docRef = doc(col, cat.id);
        const { id, ...data } = cat;
        const payload = { ...data, createdAt: new Date().toISOString() };
        batch.set(docRef, payload);
        created.push({ id: docRef.id, ...payload });
      });
      await batch.commit();
      return created;
    })();

    try {
      return await runWithTimeout(seedPromise, 2500);
    } catch (error) {
      console.warn("Firestore: category seeding skipped/timed out, using default categories.", error instanceof Error ? error.message : String(error));
      return DEFAULT_CATEGORIES;
    }
  }

  getCachedCategoriesSync(): CategoryItem[] {
    return uniqueCategories(this.getLocalCategories());
  }

  async getCategories(): Promise<CategoryItem[]> {
    if (this.recentEdgeCategories && Date.now() - this.recentEdgeCategories.fetchedAt < 10_000) {
      return uniqueCategories(this.recentEdgeCategories.data);
    }
    if (this.inflightCategories) return this.inflightCategories;

    const task = (async () => {
      try {
        const fetchPromise = (async () => {
          const querySnapshot = await getDocs(collection(db, 'categories'));
          const list: CategoryItem[] = [];
          querySnapshot.forEach((d) => {
            list.push({ id: d.id, ...d.data() } as CategoryItem);
          });
          if (list.length === 0) {
            return auth.currentUser ? await this.seedCategories() : DEFAULT_CATEGORIES;
          }
          return uniqueCategories(list).sort((a, b) => a.name.localeCompare(b.name));
        })();

        const categories = await runWithTimeout(fetchPromise, 1500);
        this.saveLocalCategories(categories);
        return categories;
      } catch (error) {
        console.warn("Firestore: getCategories failed/timed out. Using cached/default categories.", error instanceof Error ? error.message : String(error));
        return this.getLocalCategories();
      } finally {
        this.inflightCategories = null;
      }
    })();

    this.inflightCategories = task;
    return task;
  }

  /** Remove duplicate category documents from Firestore while preserving one canonical entry per name. */
  async cleanupDuplicateCategories(): Promise<{ removed: number; kept: number }> {
    const snapshot = await getDocs(collection(db, 'categories'));
    const seen = new Set<string>();
    const duplicateIds: string[] = [];

    snapshot.forEach((d) => {
      const name = String(d.data()?.name || '');
      const key = categoryKey(name);
      if (!key || seen.has(key)) {
        duplicateIds.push(d.id);
      } else {
        seen.add(key);
      }
    });

    for (let i = 0; i < duplicateIds.length; i += 400) {
      const batch = writeBatch(db);
      duplicateIds.slice(i, i + 400).forEach((id) => batch.delete(doc(db, 'categories', id)));
      await batch.commit();
    }

    this.recentEdgeCategories = null;
    return { removed: duplicateIds.length, kept: seen.size };
  }

  async addCategory(category: Omit<CategoryItem, 'id' | 'createdAt'>): Promise<CategoryItem> {
    const cleanPayload = {
      name: category.name.trim(),
      icon: category.icon.trim() || '📦',
      description: category.description.trim() || 'Curated collection',
      gradient: category.gradient || 'from-violet-500/25 to-cyan-500/25',
      createdAt: new Date().toISOString(),
    };
    const localItem: CategoryItem = {
      id: 'cat_' + Math.random().toString(36).substring(2, 9),
      ...cleanPayload,
    };

    try {
      const addPromise = (async () => {
        const docRef = await addDoc(collection(db, 'categories'), cleanPayload);
        return { id: docRef.id, ...cleanPayload } as CategoryItem;
      })();
      const added = await runWithTimeout(addPromise, 1500);
      const current = this.getLocalCategories().filter(c => c.name.toLowerCase() !== added.name.toLowerCase());
      current.push(added);
      this.saveLocalCategories(current);
      return added;
    } catch (error) {
      console.warn("Firestore: addCategory failed/timed out. Saved locally.", error instanceof Error ? error.message : String(error));
      const current = this.getLocalCategories().filter(c => c.name.toLowerCase() !== localItem.name.toLowerCase());
      current.push(localItem);
      this.saveLocalCategories(current);
      return localItem;
    }
  }

  async updateCategory(category: CategoryItem): Promise<void> {
    const updated: CategoryItem = {
      ...category,
      name: category.name.trim(),
      icon: category.icon.trim() || '📦',
      description: category.description.trim() || 'Curated collection',
    };
    const current = this.getLocalCategories().map(c => c.id === updated.id ? updated : c);
    this.saveLocalCategories(current);

    try {
      const updatePromise = (async () => {
        const ref = doc(db, 'categories', updated.id);
        const { id, ...data } = updated;
        await updateDoc(ref, data);
      })();
      await runWithTimeout(updatePromise, 1500);
    } catch (error) {
      console.warn(`Firestore: updateCategory failed/timed out for ${category.id}. Saved locally.`, error instanceof Error ? error.message : String(error));
    }
  }

  async deleteCategory(id: string): Promise<void> {
    const current = this.getLocalCategories().filter(c => c.id !== id);
    this.saveLocalCategories(current);

    try {
      await runWithTimeout(deleteDoc(doc(db, 'categories', id)), 1500);
    } catch (error) {
      console.warn(`Firestore: deleteCategory failed/timed out for ${id}. Deleted locally.`, error instanceof Error ? error.message : String(error));
    }
  }

  // Product Reviews
  private getLocalReviews(productId: string): ProductReview[] {
    try {
      const raw = localStorage.getItem(`wr_reviews_${productId}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private saveLocalReviews(productId: string, reviews: ProductReview[]): void {
    try {
      localStorage.setItem(`wr_reviews_${productId}`, JSON.stringify(reviews));
    } catch {
      // Ignore quota errors
    }
  }

  async getReviews(productId: string): Promise<ProductReview[]> {
    const local = this.getLocalReviews(productId);
    try {
      const fetchPromise = (async () => {
        const q = query(collection(db, 'reviews'), where('productId', '==', productId));
        const snap = await getDocs(q);
        const list: ProductReview[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as ProductReview));
        return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      })();
      const remote = await runWithTimeout(fetchPromise, 2000);
      this.saveLocalReviews(productId, remote);
      return remote;
    } catch {
      return local.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
  }

  async addReview(review: Omit<ProductReview, 'id' | 'createdAt'>): Promise<ProductReview> {
    const cleanPayload = {
      productId: review.productId,
      userId: review.userId,
      userName: review.userName.trim().slice(0, 100) || 'Customer',
      rating: Math.min(5, Math.max(1, Math.round(review.rating))),
      comment: review.comment.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    const localItem: ProductReview = { id: `rev_${Date.now()}`, ...cleanPayload };
    try {
      const created = await runWithTimeout(
        (async () => {
          const ref = await addDoc(collection(db, 'reviews'), cleanPayload);
          return { id: ref.id, ...cleanPayload } as ProductReview;
        })(),
        2500
      );
      const next = [created, ...this.getLocalReviews(review.productId).filter((r) => r.id !== created.id)];
      this.saveLocalReviews(review.productId, next);
      return created;
    } catch {
      const next = [localItem, ...this.getLocalReviews(review.productId)];
      this.saveLocalReviews(review.productId, next);
      return localItem;
    }
  }

  async deleteReview(reviewId: string, productId: string): Promise<void> {
    const filtered = this.getLocalReviews(productId).filter((r) => r.id !== reviewId);
    this.saveLocalReviews(productId, filtered);
    try {
      await runWithTimeout(deleteDoc(doc(db, 'reviews', reviewId)), 2000);
    } catch {
      // Ignore offline/local delete
    }
  }

  // Universal Product Importer History & Logs
  private getLocalImportLogs(): ImportLog[] {
    try {
      const raw = localStorage.getItem('cached_import_logs');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private saveLocalImportLogs(logs: ImportLog[]): void {
    try {
      localStorage.setItem('cached_import_logs', JSON.stringify(logs.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }

  async getImportLogs(): Promise<ImportLog[]> {
    try {
      const fetchPromise = (async () => {
        const q = query(collection(db, 'importLogs'), orderBy('createdAt', 'desc'));
        const snap = await getDocs(q);
        const logs: ImportLog[] = [];
        snap.forEach((d) => logs.push({ id: d.id, ...d.data() } as ImportLog));
        return logs;
      })();
      const remote = await runWithTimeout(fetchPromise, 2000);
      this.saveLocalImportLogs(remote);
      return remote;
    } catch {
      return this.getLocalImportLogs();
    }
  }

  async addImportLog(entry: Omit<ImportLog, 'id' | 'createdAt'>): Promise<ImportLog> {
    const createdAt = new Date().toISOString();
    const cleanPayload = this.stripUndefined({ ...entry, createdAt }) as Omit<ImportLog, 'id'>;
    const localLog: ImportLog = {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...cleanPayload,
    } as ImportLog;

    try {
      const saved = await runWithTimeout(
        (async () => {
          const ref = await addDoc(collection(db, 'importLogs'), cleanPayload);
          return { id: ref.id, ...cleanPayload } as ImportLog;
        })(),
        2000
      );
      const next = [saved, ...this.getLocalImportLogs().filter((l) => l.id !== saved.id)].slice(0, 100);
      this.saveLocalImportLogs(next);
      return saved;
    } catch {
      const next = [localLog, ...this.getLocalImportLogs()].slice(0, 100);
      this.saveLocalImportLogs(next);
      return localLog;
    }
  }
}

export const storeService = new StoreService();
