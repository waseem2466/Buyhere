import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { 
  Package, Plus, Trash, Search, X, Save, Upload, Edit, 
  ChevronDown, ChevronUp, ShoppingBag, Sparkles, Sliders, 
  TrendingUp, Users, DollarSign, BarChart3, PieChart, Settings, Tag, Layers,
  Flame, ShoppingCart, AlertTriangle, Lightbulb, CheckCircle2, Wand2, Maximize2, Download, RefreshCw, Share2, Check, Globe, Video, Copy, ExternalLink, FileSpreadsheet
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, 
  ResponsiveContainer, BarChart, Bar, Legend, Cell, 
  PieChart as ReChartsPieChart, Pie
} from 'recharts';
import { storeService } from '../services/storeService';
import { auth } from '../firebase';
import { Product, Order, StoreSettings, Coupon, CategoryItem } from '../types';
import { CURRENCY_SYMBOL, DEFAULT_CATEGORIES, DEFAULT_LKR_PER_USD, GOOGLE_WORKSPACE_SHEET_URL } from '../constants';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import StudioFrame from '../components/StudioFrame';
import CategoryIcon, { CATEGORY_ICON_OPTIONS } from '../components/CategoryIcon';
import {
  isCloudinaryUrl,
  optimizeCloudinaryUrl,
  toggleCloudinaryPreset,
  hasCloudinaryPreset,
} from '../utils/cloudinary';
import { slugifyProductTitle } from '../utils/slug';
import {
  calculateRetailPriceForTargetNet,
  estimatePayPalBreakdown,
  getDiscountedUnitPrice,
} from '../utils/pricing';
import { fetchLiveLkrPerUsd } from '../utils/fx';
import { buildProductSocialCaption } from '../utils/share';
import { computeProductStockDeductions } from '../utils/cartStock';
import UniversalProductImporter from '../components/UniversalProductImporter';
import ProductVideoPlayer from '../components/ProductVideoPlayer';
import { uploadProductVideoToCloudinary } from '../utils/cloudinaryVideoUpload';
import { isPlayableProductVideoUrl } from '../utils/video';
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from '../utils/googleAppsScriptTemplate';
import { categoryKey } from '../utils/categories';

const CATEGORY_GRADIENT_PRESETS = [
  { label: 'Amber / Orange', value: 'from-amber-500/25 to-orange-500/25' },
  { label: 'Violet / Cyan', value: 'from-violet-500/25 to-cyan-500/25' },
  { label: 'Purple / Fuchsia', value: 'from-purple-500/25 to-fuchsia-500/25' },
  { label: 'Emerald / Teal', value: 'from-emerald-500/25 to-teal-500/25' },
  { label: 'Sky / Blue', value: 'from-sky-500/25 to-blue-600/25' },
  { label: 'Pink / Rose', value: 'from-pink-500/25 to-rose-500/25' },
];

const Admin: React.FC = () => {
  const { isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'products' | 'importer' | 'categories' | 'orders' | 'coupons' | 'settings'>('dashboard');
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [refreshingData, setRefreshingData] = useState(false);

  const downloadCsv = (filename: string, rows: (string | number | undefined)[][]) => {
    const csv = rows
      .map((row) =>
        row
          .map((cell) => {
            const str = cell === undefined || cell === null ? '' : String(cell);
            return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
          })
          .join(',')
      )
      .join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportProductsCsv = () => {
    const header = ['ID', 'Product Title', 'Category', 'Retail Price (LKR)', 'Discount (%)', 'Final Price (LKR)', 'Stock Qty', 'Featured'];
    const rows = products.map((p) => {
      const finalPrice = p.discount ? Math.round(p.price_retail * (1 - p.discount / 100)) : p.price_retail;
      return [p.id, p.title, p.category, p.price_retail, p.discount || 0, finalPrice, p.stock, p.featured ? 'Yes' : 'No'];
    });
    downloadCsv(`wr-smile-products-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  };

  const handleExportOrdersCsv = () => {
    const header = ['Order ID', 'Date', 'Customer Name', 'Phone', 'Shipping Address', 'Items Summary', 'Payment Method', 'Payment Status', 'Order Status', 'Coupon Code', 'Total (LKR)'];
    const rows = orders.map((o) => [
      o.id,
      o.createdAt.slice(0, 10),
      o.customerName,
      o.customerPhone,
      o.shippingAddress,
      o.items.map((it) => `${it.title} (x${it.qty})`).join('; '),
      (o.paymentMethod || 'cod').toUpperCase(),
      o.paymentStatus || 'unpaid',
      o.status,
      o.couponCode || '',
      o.total,
    ]);
    downloadCsv(`wr-smile-orders-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  };

  // Category Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [categoryForm, setCategoryForm] = useState<Omit<CategoryItem, 'id' | 'createdAt'>>({
    name: '',
    icon: 'wrench',
    description: '',
    gradient: 'from-amber-500/25 to-orange-500/25',
  });

  // Custom WhatsApp and Webhook states
  const [settingsForm, setSettingsForm] = useState<StoreSettings>({
    whatsappNumber: '',
    whatsappWebhookEnabled: false,
    whatsappWebhookUrl: '',
    googleSpreadsheetUrl: GOOGLE_WORKSPACE_SHEET_URL,
    googleSheetsWebhookUrl: '',
    googleSheetsSyncEnabled: false,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);
  const [syncingWorkspace, setSyncingWorkspace] = useState(false);
  const [workspaceSyncBanner, setWorkspaceSyncBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedAppsScript, setCopiedAppsScript] = useState(false);
  const [showAppsScriptCode, setShowAppsScriptCode] = useState(false);
  
  // Coupon Modal State
  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [couponForm, setCouponForm] = useState<Omit<Coupon, 'id' | 'createdAt'>>({
    code: '',
    type: 'percent',
    value: 0,
    minSpend: 0,
    isActive: true
  });

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState<Partial<Product>>({
    title: '',
    category: 'Electrical',
    price_retail: 0,
    discount: 0,
    stock: 0,
    description: '',
    images: [''],
    videoUrl: '',
    featured: false,
    studioFrame: 'none',
    studioReflection: true,
    studioShadow: true,
    studioScale: 100
  });

  const [outOfStockSizes, setOutOfStockSizes] = useState<string[]>([]);
  const [sizePricesInput, setSizePricesInput] = useState<Record<string, string>>({});
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);

  // Variant Inputs States (string represent comma separated input)
  const [variantInputs, setVariantInputs] = useState({
    sizes: '',
    colors: '',
    materials: ''
  });

  useEffect(() => {
    // Redirect if not admin
    if (!authLoading && !isAdmin) {
      navigate('/login');
    }
  }, [isAdmin, authLoading, navigate]);

  const [liveLkrPerUsd, setLiveLkrPerUsd] = useState<number>(DEFAULT_LKR_PER_USD);
  const [fxSource, setFxSource] = useState<'live' | 'fallback'>('fallback');

  useEffect(() => {
    if (isAdmin) {
      loadData();
      fetchLiveLkrPerUsd(DEFAULT_LKR_PER_USD)
        .then((fx) => {
          setLiveLkrPerUsd(fx.rate);
          setFxSource(fx.source);
        })
        .catch(() => {
          // Keep default fallback rate
        });
    }
  }, [isAdmin]);

  const loadData = async () => {
    setRefreshingData(true);
    try {
      const [loadedProducts, loadedOrders, loadedSettings, loadedCoupons, loadedCategories] = await Promise.all([
        storeService.getProducts({ includeDrafts: true }).catch(err => {
          console.error("Admin: failed to load products:", err instanceof Error ? err.message : String(err));
          return [] as Product[];
        }),
        storeService.getOrders().catch(err => {
          console.error("Admin: failed to load orders:", err instanceof Error ? err.message : String(err));
          return [] as Order[];
        }),
        storeService.getSettings().catch(err => {
          console.error("Admin: failed to load settings:", err instanceof Error ? err.message : String(err));
          return null;
        }),
        storeService.getCoupons().catch(err => {
          console.error("Admin: failed to load coupons:", err instanceof Error ? err.message : String(err));
          return [] as Coupon[];
        }),
        storeService.getCategories().catch(err => {
          console.error("Admin: failed to load categories:", err instanceof Error ? err.message : String(err));
          return [] as CategoryItem[];
        }),
      ]);

      // Auto-reconcile stock for paid/confirmed orders not yet deducted (e.g. instant PayPal orders)
      let reconciledProducts = loadedProducts;
      let reconciledOrders = loadedOrders;
      const pendingDeductionOrders = loadedOrders.filter(
        (o) =>
          !o.stockDeducted &&
          (o.paymentStatus === 'paid' || o.status === 'confirmed' || o.status === 'shipped' || o.status === 'delivered')
      );

      if (pendingDeductionOrders.length > 0 && loadedProducts.length > 0) {
        let workingProducts = [...loadedProducts];
        for (const order of pendingDeductionOrders) {
          const updates = computeProductStockDeductions(order.items, workingProducts);
          if (updates.length > 0) {
            await Promise.all(updates.map((p) => storeService.updateProduct(p)));
            const updateMap = new Map(updates.map((u) => [u.id, u]));
            workingProducts = workingProducts.map((p) => updateMap.get(p.id) || p);
          }
          await storeService.updateOrderStatus(order.id, order.status, { stockDeducted: true }, order);
        }
        reconciledProducts = workingProducts;
        const deductedIds = new Set(pendingDeductionOrders.map((o) => o.id));
        reconciledOrders = loadedOrders.map((o) =>
          deductedIds.has(o.id) ? { ...o, stockDeducted: true } : o
        );
      }

      setProducts(reconciledProducts);
      setOrders(reconciledOrders);
      if (loadedSettings) setSettingsForm(loadedSettings);
      setCoupons(loadedCoupons);
      setCategories(loadedCategories);
    } finally {
      setRefreshingData(false);
    }
  };

  const openCategoryAddModal = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: '',
      icon: 'wrench',
      description: '',
      gradient: 'from-amber-500/25 to-orange-500/25',
    });
    setIsCategoryModalOpen(true);
  };

  const openCategoryEditModal = (cat: CategoryItem) => {
    setEditingCategory(cat);
    setCategoryForm({
      name: cat.name,
      icon: cat.icon,
      description: cat.description,
      gradient: cat.gradient,
    });
    setIsCategoryModalOpen(true);
  };

  const handleCategorySave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;
    if (categories.some(category => category.id !== editingCategory?.id && categoryKey(category.name) === categoryKey(categoryForm.name))) {
      window.alert('A category with this name already exists. Please use the existing category or choose a different name.');
      return;
    }
    try {
      if (editingCategory) {
        const updated: CategoryItem = {
          ...editingCategory,
          ...categoryForm,
          name: categoryForm.name.trim(),
        };
        await storeService.updateCategory(updated);
      } else {
        const added = await storeService.addCategory(categoryForm);
        if (isModalOpen) {
          setProductForm((prev) => ({ ...prev, category: added.name }));
        }
      }
      setIsCategoryModalOpen(false);
      const latest = await storeService.getCategories();
      setCategories(latest);
    } catch (error) {
      console.error("Failed to save category:", error instanceof Error ? error.message : String(error));
    }
  };

  const handleCategoryDelete = async (cat: CategoryItem) => {
    if (window.confirm(`Delete category "${cat.name}"? Existing products in this category will remain.`)) {
      try {
        await storeService.deleteCategory(cat.id);
        const latest = await storeService.getCategories();
        setCategories(latest);
      } catch (error) {
        console.error("Failed to delete category:", error instanceof Error ? error.message : String(error));
      }
    }
  };

  const openCouponAddModal = () => {
    setEditingCoupon(null);
    setCouponForm({
      code: '',
      type: 'percent',
      value: 0,
      minSpend: 0,
      isActive: true
    });
    setIsCouponModalOpen(true);
  };

  const openCouponEditModal = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setCouponForm({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minSpend: coupon.minSpend || 0,
      isActive: coupon.isActive
    });
    setIsCouponModalOpen(true);
  };

  const handleCouponSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCoupon) {
        const updatedCoupon: Coupon = {
          ...editingCoupon,
          ...couponForm,
          code: couponForm.code.toUpperCase().trim()
        };
        await storeService.updateCoupon(updatedCoupon);
      } else {
        await storeService.addCoupon(couponForm);
      }
      setIsCouponModalOpen(false);
      const coupons = await storeService.getCoupons();
      setCoupons(coupons);
    } catch (error) {
      console.error("Failed to save coupon:", error instanceof Error ? error.message : String(error));
    }
  };

  const handleCouponDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this coupon?")) {
      try {
        await storeService.deleteCoupon(id);
        const coupons = await storeService.getCoupons();
        setCoupons(coupons);
      } catch (error) {
        console.error("Failed to delete coupon:", error instanceof Error ? error.message : String(error));
      }
    }
  };

  const handleCouponToggleActive = async (coupon: Coupon) => {
    try {
      const updated = { ...coupon, isActive: !coupon.isActive };
      await storeService.updateCoupon(updated);
      const coupons = await storeService.getCoupons();
      setCoupons(coupons);
    } catch (error) {
      console.error("Failed to toggle coupon active state:", error instanceof Error ? error.message : String(error));
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setProductForm({
      title: '',
      slug: '',
      category: categories[0]?.name || 'Power Tools',
      price_retail: 0,
      discount: 0,
      stock: 0,
      description: '',
      images: [''],
      videoUrl: '',
      featured: false,
      studioFrame: 'none',
      studioReflection: true,
      studioShadow: true,
      studioScale: 100
    });
    setVariantInputs({
      sizes: '',
      colors: '',
      materials: ''
    });
    setOutOfStockSizes([]);
    setSizePricesInput({});
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setProductForm({ 
      ...product,
      studioFrame: product.studioFrame || 'none',
      studioReflection: product.studioReflection !== false,
      studioShadow: product.studioShadow !== false,
      studioScale: product.studioScale || 90
    });
    setVariantInputs({
      sizes: product.sizes ? product.sizes.join(', ') : '',
      colors: product.colors ? product.colors.join(', ') : '',
      materials: product.materials ? product.materials.join(', ') : ''
    });
    setOutOfStockSizes(product.outOfStockSizes || []);
    const mappedPrices: Record<string, string> = {};
    if (product.sizePrices) {
      Object.entries(product.sizePrices).forEach(([k, v]) => {
        if (Number.isFinite(v) && v > 0) mappedPrices[k] = String(Math.round(v));
      });
    }
    setSizePricesInput(mappedPrices);
    setUploadError('');
    setUploadSuccess('');
    setIsModalOpen(true);
  };

  const handleCloudinaryUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setUploadError('Please select valid image files (JPG, PNG, WEBP).');
      return;
    }

    setUploadingImages(true);
    setUploadError('');
    setUploadSuccess('');

    try {
      await auth.authStateReady();
      const idToken = await auth.currentUser?.getIdToken();
      const signRes = await fetch('/api/cloudinary/sign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ folder: 'products', resourceType: 'image' }),
      });
      const sig = await signRes.json().catch(() => ({}));
      if (!signRes.ok || !sig.signature || !sig.cloudName || !sig.apiKey) {
        throw new Error(sig.error || 'Cloudinary upload signature failed.');
      }

      const uploadedUrls: string[] = [];
      for (const file of files) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 10 MB Cloudinary Free Plan file limit.`);
        }
        const form = new FormData();
        form.append('file', file);
        form.append('api_key', sig.apiKey);
        form.append('timestamp', String(sig.timestamp));
        form.append('signature', sig.signature);
        form.append('folder', sig.folder);
        form.append('transformation', sig.transformation);

        const upRes = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
          method: 'POST',
          body: form,
        });
        const upData = await upRes.json();
        if (!upRes.ok || !upData.secure_url) {
          throw new Error(upData.error?.message || `Failed to upload "${file.name}".`);
        }
        uploadedUrls.push(optimizeCloudinaryUrl(upData.secure_url));
      }

      setProductForm((prev) => {
        const existing = (prev.images || []).filter((u) => u.trim() !== '');
        return { ...prev, images: [...existing, ...uploadedUrls] };
      });
      setUploadSuccess(`Uploaded ${uploadedUrls.length} image${uploadedUrls.length > 1 ? 's' : ''} to Cloudinary CDN (auto-optimized WebP/AVIF).`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Cloudinary upload failed.');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleCloudinaryVideoUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploadingVideo(true);
    setUploadError('');
    setUploadSuccess('');
    try {
      const url = await uploadProductVideoToCloudinary(file, async (): Promise<Record<string, string>> => {
        await auth.authStateReady();
        const token = await auth.currentUser?.getIdToken();
        return token ? { Authorization: `Bearer ${token}` } : {};
      });
      setProductForm((prev) => ({ ...prev, videoUrl: url }));
      setUploadSuccess('Uploaded product demo video to Cloudinary CDN.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setProductForm(prev => ({ ...prev, [name]: checked }));
    } else if (type === 'number') {
      setProductForm(prev => ({ ...prev, [name]: Number(value) }));
    } else {
      setProductForm(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleImageChange = (value: string) => {
    setProductForm(prev => ({ ...prev, images: [value] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.title || !productForm.price_retail) return;

    // Parse Variants comma text
    const sizesArr = variantInputs.sizes.split(',').map(s => s.trim()).filter(s => s !== '');
    const colorsArr = variantInputs.colors.split(',').map(s => s.trim()).filter(s => s !== '');
    const materialsArr = variantInputs.materials.split(',').map(s => s.trim()).filter(s => s !== '');

    const cleanedSizePrices: Record<string, number> = {};
    sizesArr.forEach((sz) => {
      const val = Math.round(Number(sizePricesInput[sz] || 0));
      if (Number.isFinite(val) && val > 0) {
        cleanedSizePrices[sz] = val;
      }
    });

    const finalProductData = {
      ...productForm,
      videoUrl: productForm.videoUrl?.trim() ? productForm.videoUrl.trim().slice(0, 1000) : undefined,
      price_retail: Math.max(0, Math.round(Number(productForm.price_retail) || 0)),
      stock: Math.max(0, Math.round(Number(productForm.stock) || 0)),
      sizes: sizesArr,
      sizePrices: cleanedSizePrices,
      colors: colorsArr,
      materials: materialsArr,
      outOfStockSizes: outOfStockSizes.filter(s => sizesArr.includes(s)),
      discount: Math.min(100, Math.max(0, Math.round(Number(productForm.discount) || 0)))
    };

    if (editingProduct) {
      // Update existing
      const nextSlug = productForm.slug?.trim()
        ? slugifyProductTitle(productForm.slug)
        : editingProduct.slug || slugifyProductTitle(productForm.title);
      await storeService.updateProduct({
        ...editingProduct,
        ...(finalProductData as any),
        title: productForm.title.trim(),
        slug: nextSlug,
      });
    } else {
      // Create new
      const slug = slugifyProductTitle(productForm.slug?.trim() || productForm.title);
      await storeService.addProduct({
        ...(finalProductData as any),
        title: productForm.title.trim(),
        slug,
      });
    }
    
    setIsModalOpen(false);
    loadData();
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this product?')) {
      await storeService.deleteProduct(id);
      loadData();
    }
  };

  const handleStatusChange = async (orderId: string, newStatus: Order['status']) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const shouldDeductStock =
      Boolean(targetOrder) &&
      !targetOrder?.stockDeducted &&
      (newStatus === 'confirmed' || newStatus === 'shipped' || newStatus === 'delivered');

    if (shouldDeductStock && targetOrder) {
      const updates = computeProductStockDeductions(targetOrder.items, products);
      await Promise.all(updates.map((p) => storeService.updateProduct(p)));
    }

    await storeService.updateOrderStatus(
      orderId,
      newStatus,
      shouldDeductStock ? { stockDeducted: true } : undefined,
      targetOrder
    );
    loadData();
  };

  const toggleOrderExpand = (id: string) => {
    setExpandedOrder(expandedOrder === id ? null : id);
  };

  if (!isAdmin) return null;

  // --- Dashboard Analytics Calculations ---
  const totalOrdersCount = orders.length;
  const totalRevenue = orders.reduce((sum, order) => sum + order.total, 0);
  const uniqueCustomers = new Set(orders.map(o => o.customerPhone?.trim() || o.customerName?.trim()));
  const totalCustomersCount = uniqueCustomers.size;
  const totalInventoryUnits = products.reduce((sum, p) => sum + p.stock, 0);
  
  // Best selling products aggregation
  const productQuantityMap: { [key: string]: { title: string, qty: number, revenue: number, category: string, image: string } } = {};
  orders.forEach(order => {
    order.items.forEach(item => {
      const slug = item.slug;
      if (!productQuantityMap[slug]) {
        productQuantityMap[slug] = {
          title: item.title,
          qty: 0,
          revenue: 0,
          category: item.category,
          image: item.images?.[0] || ''
        };
      }
      const finalItemPrice = item.discount 
        ? item.price_retail * (1 - item.discount / 100) 
        : item.price_retail;
      productQuantityMap[slug].qty += item.qty;
      productQuantityMap[slug].revenue += finalItemPrice * item.qty;
    });
  });

  const bestSellers = Object.values(productQuantityMap)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  // Revenue Day-on-Day group aggregation
  const revenueByDayMap: { [key: string]: number } = {};
  orders.forEach(o => {
    const day = o.createdAt ? o.createdAt.split('T')[0] : 'N/A';
    revenueByDayMap[day] = (revenueByDayMap[day] || 0) + o.total;
  });

  const chartData = Object.keys(revenueByDayMap)
    .sort()
    .map(day => ({
      date: day,
      Revenue: revenueByDayMap[day]
    }))
    .slice(-7);

  const finalChartData = chartData.length > 0 ? chartData : [
    { date: '05-15', Revenue: 45000 },
    { date: '05-16', Revenue: 85000 },
    { date: '05-17', Revenue: 120000 },
    { date: '05-18', Revenue: 95000 },
    { date: '05-19', Revenue: 165000 },
    { date: '05-20', Revenue: 210000 },
    { date: '05-21', Revenue: 185000 },
  ];

  // Category distribution aggregation
  const categorySalesMap: { [key: string]: number } = {};
  orders.forEach(o => {
    o.items.forEach(item => {
      categorySalesMap[item.category] = (categorySalesMap[item.category] || 0) + (item.price_retail * (1 - (item.discount || 0)/100) * item.qty);
    });
  });

  const categoryChartData = Object.keys(categorySalesMap).map(category => ({
    name: category,
    value: categorySalesMap[category]
  }));

  const finalCategoryChartData = categoryChartData.length > 0 ? categoryChartData : [
    { name: 'Electrical', value: 120000 },
    { name: 'Cosmetics', value: 65000 },
    { name: 'Sarees', value: 95000 },
    { name: 'Handbags', value: 80000 },
  ];

  const COLORS = ['#8B5CF6', '#EC4899', '#3B82F6', '#10B981', '#F59E0B', '#EF4444'];

  return (
    <div className="pt-4 sm:pt-8 pb-20 px-3 sm:px-6 max-w-7xl mx-auto min-h-screen">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-4 sm:mb-6 font-sans">Admin Control Center</h1>
        
        {/* Glass Pill Tabs */}
        <div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap gap-1.5 p-1.5 bg-white/60 dark:bg-white/5 rounded-2xl w-full sm:w-fit border border-slate-200/80 dark:border-white/10 backdrop-blur-xl shadow-sm">
            {([
              { id: 'dashboard', label: 'Analytics Info', Icon: BarChart3 },
              { id: 'products', label: `Products (${products.length})`, Icon: Package },
              { id: 'importer', label: 'Universal Product Importer', Icon: Globe },
              { id: 'categories', label: `Categories (${categories.length})`, Icon: Layers },
              { id: 'orders', label: `Orders (${orders.length})`, Icon: ShoppingBag },
              { id: 'coupons', label: `Promo Coupons (${coupons.length})`, Icon: Tag },
              { id: 'settings', label: 'Workspace & Alerts', Icon: Settings },
            ] as const).map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`relative px-3 sm:px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors flex items-center justify-center sm:justify-start gap-2 cursor-pointer ${id === 'settings' ? 'col-span-2 sm:col-span-1' : ''} ${
                    isActive
                      ? 'text-white'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/5'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="admin-tab-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 shadow-md shadow-violet-500/20"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2 min-w-0">
                    <Icon size={15} className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden min-h-[500px]">
        {activeTab === 'dashboard' && (
          <div className="p-4 sm:p-8 space-y-6 sm:space-y-8 animate-fade-in-up">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Sparkles size={18} className="text-purple-600 dark:text-purple-400" />
                  Live Marketplace Insights
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">Real-time performance analytics of WR Smile & Supplies seller network</p>
              </div>
              <div className="text-xs text-purple-600 dark:text-purple-400 font-mono bg-purple-50 dark:bg-purple-950/30 px-3 py-1.5 rounded-lg border border-purple-100 dark:border-purple-900/30">
                Data refreshed just now • Auto Sync active
              </div>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Revenue */}
              <div className="p-6 bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/10 dark:to-indigo-950/10 border border-purple-100/50 dark:border-purple-900/20 rounded-2xl shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
                  <DollarSign size={80} className="text-purple-600 dark:text-purple-400" />
                </div>
                <div className="flex items-center gap-3 text-purple-600 dark:text-purple-400 mb-2">
                  <span className="p-2 bg-purple-100 dark:bg-purple-900/50 rounded-xl">
                    <TrendingUp size={20} />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Total Revenue</span>
                </div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                  {CURRENCY_SYMBOL} {totalRevenue.toLocaleString()}
                </h3>
                <p className="text-[10px] text-green-600 dark:text-green-400 font-bold mt-1">▲ 14.2% Growth than last month</p>
              </div>

              {/* Orders */}
              <div className="p-6 bg-gradient-to-br from-pink-50 to-rose-50 dark:from-pink-950/10 dark:to-rose-950/10 border border-pink-100/50 dark:border-pink-900/20 rounded-2xl shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
                  <ShoppingBag size={80} className="text-pink-600 dark:text-pink-400" />
                </div>
                <div className="flex items-center gap-3 text-pink-600 dark:text-pink-400 mb-2">
                  <span className="p-2 bg-pink-100 dark:bg-pink-900/50 rounded-xl">
                    <ShoppingBag size={20} />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Total Purchase Orders</span>
                </div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                  {totalOrdersCount}
                </h3>
                <p className="text-[10px] text-gray-500 mt-1">Overall conversion: 4.8% CTR</p>
              </div>

              {/* Customers */}
              <div className="p-6 bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/10 dark:to-sky-950/10 border border-blue-100/50 dark:border-blue-900/20 rounded-2xl shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
                  <Users size={80} className="text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex items-center gap-3 text-blue-600 dark:text-blue-400 mb-2">
                  <span className="p-2 bg-blue-100 dark:bg-blue-900/50 rounded-xl">
                    <Users size={20} />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Registered Patrons</span>
                </div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                  {totalCustomersCount}
                </h3>
                <p className="text-[10px] text-blue-600 dark:text-green-400 font-bold mt-1">▲ 8% New customer registration</p>
              </div>

              {/* Active Stock */}
              <div className="p-6 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/10 dark:to-teal-950/10 border border-emerald-100/50 dark:border-emerald-900/20 rounded-2xl shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
                  <Package size={80} className="text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400 mb-2">
                  <span className="p-2 bg-emerald-100 dark:bg-emerald-900/50 rounded-xl">
                    <Package size={20} />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Total Stock Qty</span>
                </div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                  {totalInventoryUnits} <span className="text-xs text-gray-400 font-medium">units</span>
                </h3>
                <p className="text-[10px] text-gray-500 mt-1">Products across {categories.length} categories</p>
              </div>
            </div>

            {/* Charts Panel */}
            <div className="grid md:grid-cols-5 gap-6">
              {/* Sales area chart */}
              <div className="md:col-span-3 p-6 bg-white dark:bg-black/10 rounded-2xl border border-gray-100 dark:border-gray-800">
                <div className="mb-4">
                  <h3 className="text-sm font-bold text-gray-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <TrendingUp size={16} className="text-purple-500" />
                    Revenue Timeline Trend
                  </h3>
                  <span className="text-[11px] text-gray-400">Daily transaction volumes recorded in local currency</span>
                </div>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height={256} initialDimension={{ width: 480, height: 256 }}>
                    <AreaChart data={finalChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="purpleGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" className="dark:opacity-10" />
                      <XAxis dataKey="date" stroke="#9CA3AF" fontSize={11} tickLine={false} />
                      <YAxis stroke="#9CA3AF" fontSize={11} tickFormatter={(val) => `Rs.${val/1000}k`} tickLine={false} />
                      <Tooltip 
                        formatter={(val: any) => [`Rs. ${val.toLocaleString()}`, 'Revenue']} 
                        contentStyle={{ backgroundColor: '#1F2937', borderRadius: '8px', color: '#fff', border: 'none', fontSize: 12 }}
                      />
                      <Area type="monotone" dataKey="Revenue" stroke="#8B5CF6" strokeWidth={2.5} fillOpacity={1} fill="url(#purpleGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category Breakdown Bar chart */}
              <div className="md:col-span-2 p-6 bg-white dark:bg-black/10 rounded-2xl border border-gray-100 dark:border-gray-800">
                <div className="mb-4">
                  <h3 className="text-sm font-bold text-gray-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <BarChart3 size={16} className="text-purple-500" />
                    Category Distribution
                  </h3>
                  <span className="text-[11px] text-gray-400">Revenue contribution weighted across departments</span>
                </div>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height={256} initialDimension={{ width: 480, height: 256 }}>
                    <BarChart data={finalCategoryChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" className="dark:opacity-10" />
                      <XAxis dataKey="name" stroke="#9CA3AF" fontSize={10} tickLine={false} />
                      <YAxis stroke="#9CA3AF" fontSize={11} tickFormatter={(val) => `Rs.${val/1000}k`} tickLine={false} />
                      <Tooltip 
                        formatter={(val: any) => [`Rs. ${val.toLocaleString()}`, 'Sales']}
                        contentStyle={{ backgroundColor: '#1F2937', borderRadius: '8px', color: '#fff', border: 'none', fontSize: 12 }}
                      />
                      <Bar dataKey="value" fill="#EC4899" radius={[6, 6, 0, 0]}>
                        {finalCategoryChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Best Sellers Board */}
            <div className="p-6 bg-white dark:bg-black/10 rounded-2xl border border-gray-100 dark:border-gray-800">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-sm font-bold text-gray-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Flame size={16} className="text-orange-500" />
                    Hot Sellers Leaderboard
                  </h3>
                  <p className="text-[11px] text-gray-400">Our best performing list of items according to global checkouts done on WR Smile & Supplies</p>
                </div>
              </div>

              {bestSellers.length === 0 ? (
                <div className="text-center text-gray-400 dark:text-gray-500 py-12 text-sm leading-relaxed flex flex-col items-center gap-2">
                  <ShoppingCart size={28} className="text-gray-400/70" />
                  <p>
                    No checkout transactions recorded yet.<br/>We&apos;ve shown sample charts above. When buyers start placing WhatsApp orders, this leaderboard updates instantly!
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left bg-gray-50/50 dark:bg-white/5 text-gray-450 dark:text-gray-400 text-[10px] uppercase font-extrabold tracking-widest border-b border-gray-100 dark:border-gray-800">
                        <th className="p-3">Rank / Product</th>
                        <th className="p-3">Category</th>
                        <th className="p-3 text-center">Quantities Sold</th>
                        <th className="p-3 text-right">Sum Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-850">
                      {bestSellers.map((item, index) => (
                        <tr key={index} className="hover:bg-gray-50/55 dark:hover:bg-white/5 transition-colors">
                          <td className="p-3 flex items-center gap-3">
                            <span className="w-6 h-6 flex items-center justify-center font-bold text-xs ring-2 ring-purple-600/10 text-purple-600 bg-purple-50 dark:bg-purple-950/40 rounded-full">
                              {index + 1}
                            </span>
                            <div className="w-10 h-10 rounded-lg overflow-hidden border border-gray-150 dark:border-gray-800 flex-shrink-0">
                              <img src={item.image} alt="" className="w-full h-full object-cover" />
                            </div>
                            <span className="font-bold text-gray-850 dark:text-gray-200 text-sm line-clamp-1">{item.title}</span>
                          </td>
                          <td className="p-3">
                            <span className="bg-purple-100/50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 px-2 py-0.5 rounded-full text-[10px] font-bold">
                              {item.category}
                            </span>
                          </td>
                          <td className="p-3 text-center font-bold text-gray-700 dark:text-gray-300 text-sm">
                            {item.qty} units
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-purple-600 dark:text-purple-400 text-sm">
                            {CURRENCY_SYMBOL} {item.revenue.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'products' && (
          <div className="p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row justify-between mb-6 gap-4">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products by title or category..."
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500 dark:text-white text-sm"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:hover:text-white"
                    aria-label="Clear product search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={loadData}
                  disabled={refreshingData}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-white/15 bg-white/60 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 transition-colors text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={14} className={refreshingData ? 'animate-spin' : ''} /> Sync
                </button>
                <button
                  type="button"
                  onClick={handleExportProductsCsv}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/15 bg-white/60 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 transition-colors text-xs font-bold cursor-pointer"
                >
                  <Download size={15} /> Export CSV
                </button>
                <button 
                  onClick={openAddModal}
                  className="flex items-center gap-2 bg-purple-600 text-white px-5 py-2.5 rounded-xl hover:bg-purple-700 transition-colors shadow-lg shadow-purple-500/30 text-sm font-bold"
                >
                  <Plus size={18} /> Add Product
                </button>
              </div>
            </div>
            {/* Mobile Cards for Products */}
            <div className="md:hidden space-y-3">
              {products
                .filter((p) => {
                  const q = productSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    p.title.toLowerCase().includes(q) ||
                    p.category.toLowerCase().includes(q) ||
                    p.slug.toLowerCase().includes(q)
                  );
                })
                .map((p) => (
                  <div key={p.id} className="p-3.5 rounded-2xl bg-white/80 dark:bg-white/5 border border-gray-200/80 dark:border-white/10 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden border border-gray-200 dark:border-gray-700 shrink-0">
                        <img src={optimizeCloudinaryUrl(p.images[0], { width: 120 })} alt={p.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-gray-900 dark:text-white line-clamp-2">{p.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-xs text-gray-500 dark:text-gray-400">{p.category}</span>
                          {p.status === 'draft' && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-700 dark:text-amber-300">
                              DRAFT
                            </span>
                          )}
                          {p.discount ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300">
                              <Tag size={10} /> {p.discount}% OFF
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-white/10">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          {CURRENCY_SYMBOL} {p.price_retail.toLocaleString()}
                        </span>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${p.stock < 10 ? 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300' : 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300'}`}>
                          {p.stock} units
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {p.status === 'draft' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await storeService.updateProduct({ ...p, status: 'published' });
                              loadData();
                            }}
                            className="px-2.5 py-1 text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 rounded-lg cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(buildProductSocialCaption(p));
                              setCopiedShareId(p.id);
                              setTimeout(() => setCopiedShareId((prev) => (prev === p.id ? null : prev)), 1800);
                            } catch {}
                          }}
                          aria-label={`Share ${p.title}`}
                          className="p-2 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-900/30 rounded-lg"
                        >
                          {copiedShareId === p.id ? <Check size={16} className="text-emerald-500" /> : <Share2 size={16} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          aria-label={`Edit ${p.title}`}
                          className="p-2 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/30 rounded-lg"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          aria-label={`Delete ${p.title}`}
                          className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg"
                        >
                          <Trash size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="text-left bg-gray-50/50 dark:bg-white/5 text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="p-4 rounded-tl-xl font-semibold">Product</th>
                    <th className="p-4 font-semibold">Price</th>
                    <th className="p-4 font-semibold">Stock</th>
                    <th className="p-4 rounded-tr-xl font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/50">
                  {products
                    .filter((p) => {
                      const q = productSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        p.title.toLowerCase().includes(q) ||
                        p.category.toLowerCase().includes(q) ||
                        p.slug.toLowerCase().includes(q)
                      );
                    })
                    .map(p => (
                    <tr key={p.id} className="group hover:bg-gray-50/80 dark:hover:bg-white/5 transition-colors">
                      <td className="p-4 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-gray-100 dark:bg-gray-800 overflow-hidden border border-gray-200 dark:border-gray-700 shrink-0">
                           <img src={optimizeCloudinaryUrl(p.images[0], { width: 120 })} alt={p.title} className="w-full h-full object-cover" />
                        </div>
                        <div>
                           <p className="font-semibold text-gray-900 dark:text-white text-sm">{p.title}</p>
                           <div className="flex flex-wrap items-center gap-1.5 mt-1">
                             <span className="text-xs text-gray-400 dark:text-gray-500">{p.category}</span>
                             {p.status === 'draft' && (
                               <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                 DRAFT
                               </span>
                             )}
                             {p.sku && (
                               <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-gray-300">
                                 {p.sku}
                               </span>
                             )}
                             {p.discount ? (
                               <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300">
                                 <Tag size={10} /> {p.discount}% OFF
                               </span>
                             ) : null}
                             {p.outOfStockSizes && p.outOfStockSizes.length > 0 ? (
                               <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400">
                                 <AlertTriangle size={10} /> Sold out: {p.outOfStockSizes.join(', ')}
                               </span>
                             ) : null}
                           </div>
                        </div>
                      </td>
                      <td className="p-4 text-gray-700 dark:text-gray-300 font-medium text-sm">
                         {CURRENCY_SYMBOL} {p.price_retail.toLocaleString()}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${p.stock < 10 ? 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300' : 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300'}`}>
                          {p.stock} units
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex justify-end gap-2 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                          {p.status === 'draft' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await storeService.updateProduct({ ...p, status: 'published' });
                                loadData();
                              }}
                              title="Publish draft product to store"
                              className="px-2.5 py-1 text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 rounded-lg transition-colors cursor-pointer"
                            >
                              Publish
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(buildProductSocialCaption(p));
                                setCopiedShareId(p.id);
                                setTimeout(() => setCopiedShareId((prev) => (prev === p.id ? null : prev)), 1800);
                              } catch {
                                // Ignore clipboard failures
                              }
                            }}
                            title="Copy social media promo caption & link"
                            aria-label={`Share ${p.title}`}
                            className="p-2 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-900/30 rounded-lg transition-colors"
                          >
                            {copiedShareId === p.id ? <Check size={16} className="text-emerald-500" /> : <Share2 size={16} />}
                          </button>
                          <button 
                            onClick={() => openEditModal(p)}
                            className="p-2 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/30 rounded-lg transition-colors"
                          >
                            <Edit size={16} />
                          </button>
                          <button 
                            onClick={() => handleDelete(p.id)}
                            className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                          >
                            <Trash size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'importer' && (
          <UniversalProductImporter
            categories={categories}
            existingProducts={products}
            onCatalogUpdated={loadData}
          />
        )}

        {activeTab === 'orders' && (
           <div className="p-4 sm:p-6">
             <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
               <h2 className="text-lg font-bold text-gray-900 dark:text-white">Recent Orders ({orders.length})</h2>
               <div className="flex flex-wrap items-center gap-2.5">
                 <div className="relative w-full sm:w-64">
                   <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                   <input
                     type="text"
                     value={orderSearch}
                     onChange={(e) => setOrderSearch(e.target.value)}
                     placeholder="Search order ID, name, phone..."
                     className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-700 text-xs dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
                   />
                 </div>
                 <button
                   type="button"
                   onClick={handleExportOrdersCsv}
                   className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-white/15 bg-white/60 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 text-xs font-bold cursor-pointer"
                 >
                   <Download size={14} /> Export Orders CSV
                 </button>
               </div>
             </div>
             {orders.length === 0 ? (
               <div className="text-center text-gray-500 dark:text-gray-400 py-20 flex flex-col items-center">
                  <ShoppingBag size={48} className="mb-4 opacity-20" />
                  <p>No orders found yet</p>
               </div>
             ) : (
               <div className="space-y-4">
                 {orders
                   .filter((o) => {
                     const q = orderSearch.trim().toLowerCase();
                     if (!q) return true;
                     return (
                       o.id.toLowerCase().includes(q) ||
                       o.customerName.toLowerCase().includes(q) ||
                       o.customerPhone.toLowerCase().includes(q)
                     );
                   })
                   .map(order => (
                   <div key={order.id} className="bg-white dark:bg-white/5 border border-gray-100 dark:border-gray-700/50 rounded-xl overflow-hidden transition-all hover:shadow-md">
                     <div 
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:flex-wrap sm:justify-between sm:items-center gap-3 cursor-pointer"
                        onClick={() => toggleOrderExpand(order.id)}
                      >
                       <div className="flex gap-4 items-center">
                         <div className={`p-2 rounded-full transition-colors ${expandedOrder === order.id ? 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' : 'bg-gray-100 text-gray-400 dark:bg-gray-800'}`}>
                            {expandedOrder === order.id ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                         </div>
                         <div>
                           <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-gray-900 dark:text-white">Order #{order.id}</span>
                              <span className="text-xs text-gray-400">{new Date(order.createdAt).toLocaleDateString()}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                order.paymentMethod === 'paypal' && order.paymentStatus === 'paid'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-gray-300'
                              }`}>
                                {order.paymentMethod === 'paypal' ? `PayPal ${order.paymentStatus === 'paid' ? 'PAID' : 'PENDING'}` : 'COD'}
                              </span>
                              {order.stockDeducted && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-violet-500/15 text-violet-600 dark:text-violet-300">
                                  Stock Deducted
                                </span>
                              )}
                           </div>
                           <p className="text-sm text-gray-600 dark:text-gray-400">{order.customerName}</p>
                         </div>
                       </div>
                       
                       <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6">
                         <div className="text-right">
                           <p className="font-bold text-gray-900 dark:text-white">{CURRENCY_SYMBOL} {order.total.toLocaleString()}</p>
                           <p className="text-xs text-gray-500">{order.items.length} items</p>
                         </div>
                         <div onClick={(e) => e.stopPropagation()}>
                           <select 
                            value={order.status}
                            onChange={(e) => handleStatusChange(order.id, e.target.value as Order['status'])}
                            className={`appearance-none pl-3 pr-8 py-1.5 rounded-lg text-xs font-bold uppercase border-none focus:ring-2 focus:ring-purple-500 cursor-pointer ${
                              order.status === 'delivered' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' :
                              order.status === 'shipped' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
                              'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                            }`}
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                          </select>
                         </div>
                       </div>
                     </div>

                     {/* Expanded Details */}
                     {expandedOrder === order.id && (
                       <div className="px-5 pb-5 pt-0 border-t border-gray-100 dark:border-gray-800 mt-2 pt-4">
                         <div className="grid md:grid-cols-2 gap-8">
                            <div className="bg-gray-50 dark:bg-white/5 rounded-xl p-4">
                              <h4 className="text-xs uppercase text-gray-500 dark:text-gray-400 font-bold mb-3 tracking-wider">Delivery Details</h4>
                              <div className="space-y-2 text-sm">
                                <p className="flex justify-between"><span className="text-gray-500">Phone:</span> <span className="font-medium text-gray-900 dark:text-white">{order.customerPhone}</span></p>
                                <p className="flex justify-between gap-3"><span className="text-gray-500 shrink-0">Address:</span> <span className="font-medium text-gray-900 dark:text-white text-right break-words">{order.shippingAddress || 'N/A'}</span></p>
                                {order.userEmail && <p className="flex justify-between"><span className="text-gray-500">User Email:</span> <span className="font-medium text-gray-900 dark:text-white">{order.userEmail}</span></p>}
                                {order.couponCode && (
                                  <p className="flex justify-between text-green-600 dark:text-green-400 font-bold"><span className="text-gray-500">Promo Code:</span> <span>{order.couponCode} (-{CURRENCY_SYMBOL} {(order.couponDiscount || 0).toLocaleString()})</span></p>
                                )}
                              </div>
                            </div>
                            <div>
                              <h4 className="text-xs uppercase text-gray-500 dark:text-gray-400 font-bold mb-3 tracking-wider">Items Ordered</h4>
                              <ul className="space-y-3">
                                {order.items.map((item, idx) => (
                                  <li key={idx} className="flex justify-between items-center text-sm p-2 hover:bg-gray-50 dark:hover:bg-white/5 rounded-lg transition-colors">
                                    <div className="flex items-center gap-3">
                                       <img src={item.images[0]} alt="" className="w-8 h-8 rounded object-cover bg-gray-200 shrink-0" />
                                       <span className="text-gray-700 dark:text-gray-200">{item.title} <span className="text-gray-400 text-xs">x{item.qty}</span></span>
                                    </div>
                                    <span className="font-medium text-gray-900 dark:text-white">{CURRENCY_SYMBOL} {(item.price_retail * item.qty).toLocaleString()}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                         </div>
                       </div>
                     )}
                   </div>
                 ))}
               </div>
             )}
           </div>
        )}
      </div>

        {activeTab === 'settings' && (
          <div className="p-4 sm:p-8 space-y-6 sm:space-y-8 animate-fade-in-up">
            <div className="border-b border-gray-200 dark:border-gray-800 pb-5">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Settings className="text-purple-600 dark:text-purple-400" size={22} />
                WhatsApp Agent & Automation Settings
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Configure your custom customer-facing WhatsApp destination or dispatch webhook transactions to your automatic AI bot agents.
              </p>
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              setSavingSettings(true);
              setSettingsSuccess(false);
              await storeService.saveSettings(settingsForm);
              setSavingSettings(false);
              setSettingsSuccess(true);
              setTimeout(() => setSettingsSuccess(false), 4000);
            }} className="max-w-2xl space-y-6">
              
              {/* WhatsApp Number Section */}
              <div className="bg-purple-50/40 dark:bg-purple-950/10 border border-purple-100/50 dark:border-purple-900/20 rounded-2xl p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center text-purple-600">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-purple-900 dark:text-purple-300">WhatsApp Destination Agent</h3>
                    <p className="text-xs text-gray-500">Number where customers' self-checkout order is directed</p>
                  </div>
                </div>
                
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
                    Agent Phone Number
                  </label>
                  <input 
                    type="text" 
                    required
                    value={settingsForm.whatsappNumber}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value.replace(/[^0-9]/g, '') })}
                    placeholder="94719336848"
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 focus:ring-2 focus:ring-purple-500 outline-none text-sm dark:text-white"
                  />
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5">
                    Provide the destination phone number in fully formatted international syntax with no plus signs, dashes or spacing (e.g., <code>94719336848</code>).
                  </p>
                </div>
              </div>

              {/* Automatic Webhook Agent Integration Section */}
              <div className="bg-indigo-50/40 dark:bg-indigo-950/10 border border-indigo-100/50 dark:border-indigo-900/20 rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-indigo-600">
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></svg>
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-indigo-900 dark:text-indigo-300">Automated Webhook Integration</h3>
                      <p className="text-xs text-gray-500">Post transactions instantly to your custom WhatsApp bot</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      className="sr-only peer"
                      checked={settingsForm.whatsappWebhookEnabled}
                      onChange={(e) => setSettingsForm({ ...settingsForm, whatsappWebhookEnabled: e.target.checked })}
                    />
                    <div className="w-11 h-6 bg-zinc-200 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                  </label>
                </div>

                {settingsForm.whatsappWebhookEnabled && (
                  <div className="space-y-4 animate-fade-in-up">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
                        Automatic Endpoint URL (HTTP POST)
                      </label>
                      <input 
                        type="url" 
                        required
                        value={settingsForm.whatsappWebhookUrl}
                        onChange={(e) => setSettingsForm({ ...settingsForm, whatsappWebhookUrl: e.target.value })}
                        placeholder="https://your-custom-automatic-agent.com/api/order-webhook"
                        className="w-full px-4 py-3 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 focus:ring-2 focus:ring-purple-500 outline-none text-sm dark:text-white"
                      />
                      <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5 align-middle">
                        Whenever an order is checked out, our shop system will transmit an asynchronous <code>POST</code> request containing the order document. Secure your web server or custom agent server to parse this request body automatically.
                      </p>
                    </div>

                    <div className="bg-white/50 dark:bg-black/10 border border-zinc-200/50 dark:border-zinc-800 rounded-xl p-4">
                      <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Example Bot JSON Body payload:</span>
                      <pre className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 overflow-x-auto mt-2 max-h-44 p-2 bg-zinc-50 dark:bg-black/30 rounded-lg">
{`{
  "event": "order.created",
  "order": {
    "id": "A7z9Xp4Q10Ld",
    "customerName": "Waseem Khan",
    "customerPhone": "0771234567",
    "shippingAddress": "123 Market Street, Kandy",
    "total": 13750,
    "items": [
      {
        "id": "prod_1",
        "title": "Smart Watch",
        "qty": 1,
        "price_retail": 8500
      }
    ]
  }
}`}
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              {/* Google Workspace (Google Sheets) Live Sync Section */}
              <div className="bg-emerald-50/45 dark:bg-emerald-950/10 border border-emerald-200/70 dark:border-emerald-900/30 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                      <FileSpreadsheet size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-emerald-950 dark:text-emerald-300">Google Workspace (Google Sheets) Live Sync</h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Automatically send product, stock, and order updates to your Google Sheet</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Enable live Google Sheets sync"
                      className="sr-only peer"
                      checked={Boolean(settingsForm.googleSheetsSyncEnabled)}
                      onChange={(e) => setSettingsForm({ ...settingsForm, googleSheetsSyncEnabled: e.target.checked })}
                    />
                    <div className="w-11 h-6 bg-zinc-200 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Linked Google Sheet
                      </label>
                      {(settingsForm.googleSpreadsheetUrl || GOOGLE_WORKSPACE_SHEET_URL) && (
                        <a
                          href={settingsForm.googleSpreadsheetUrl || GOOGLE_WORKSPACE_SHEET_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          Open Google Sheet <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                    <input
                      type="url"
                      value={settingsForm.googleSpreadsheetUrl ?? GOOGLE_WORKSPACE_SHEET_URL}
                      onChange={(e) => setSettingsForm({ ...settingsForm, googleSpreadsheetUrl: e.target.value })}
                      placeholder={GOOGLE_WORKSPACE_SHEET_URL}
                      className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 focus:ring-2 focus:ring-emerald-500 outline-none text-xs dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5">
                      Google Apps Script Web App URL (HTTPS)
                    </label>
                    <input
                      type="url"
                      value={settingsForm.googleSheetsWebhookUrl || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, googleSheetsWebhookUrl: e.target.value })}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 focus:ring-2 focus:ring-emerald-500 outline-none text-xs dark:text-white"
                    />
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5">
                      In your Google Sheet, open <strong>Extensions → Apps Script</strong>, paste the sync script, click <strong>Deploy → Web app (Anyone)</strong>, and paste the <code>script.google.com</code> URL above.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
                          setCopiedAppsScript(true);
                          setTimeout(() => setCopiedAppsScript(false), 2000);
                        } catch {
                          setShowAppsScriptCode(true);
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700/50 bg-white dark:bg-white/5 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedAppsScript ? <Check size={14} /> : <Copy size={14} />}
                      {copiedAppsScript ? 'Apps Script Copied!' : 'Copy Apps Script Code'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAppsScriptCode((v) => !v)}
                      className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-700 dark:text-gray-200 cursor-pointer"
                    >
                      {showAppsScriptCode ? 'Hide Script' : 'View Script'}
                    </button>

                    <button
                      type="button"
                      disabled={syncingWorkspace || !settingsForm.googleSheetsWebhookUrl?.trim()}
                      onClick={async () => {
                        setSyncingWorkspace(true);
                        setWorkspaceSyncBanner(null);
                        try {
                          await storeService.saveSettings(settingsForm);
                          await storeService.syncAllToGoogleWorkspace({
                            products,
                            orders,
                            categories,
                            webhookUrl: settingsForm.googleSheetsWebhookUrl,
                          });
                          setWorkspaceSyncBanner({
                            type: 'success',
                            text: `Synced ${products.length} products, ${categories.length} categories, and ${orders.length} orders to Google Workspace!`,
                          });
                        } catch (err) {
                          setWorkspaceSyncBanner({
                            type: 'error',
                            text: err instanceof Error ? err.message : 'Google Workspace sync failed.',
                          });
                        } finally {
                          setSyncingWorkspace(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw size={13} className={syncingWorkspace ? 'animate-spin' : ''} />
                      {syncingWorkspace ? 'Syncing Sheet...' : 'Sync Store to Google Sheet Now'}
                    </button>
                  </div>

                  {workspaceSyncBanner && (
                    <div
                      className={`p-3 rounded-xl text-xs font-semibold border ${
                        workspaceSyncBanner.type === 'success'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
                      }`}
                    >
                      {workspaceSyncBanner.text}
                    </div>
                  )}

                  {showAppsScriptCode && (
                    <pre className="text-[10px] font-mono bg-slate-950 text-emerald-300 p-3 rounded-xl overflow-x-auto max-h-60 border border-white/10">
                      {GOOGLE_APPS_SCRIPT_TEMPLATE}
                    </pre>
                  )}
                </div>
              </div>

              {/* Action Rows */}
              <div className="flex items-center gap-4 pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-3 bg-purple-600 text-white rounded-xl font-bold text-sm shadow-md hover:bg-purple-700 hover:shadow-lg hover:shadow-purple-500/20 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <Save size={16} />
                  {savingSettings ? 'Saving Integrated Changes...' : 'Save Settings'}
                </button>

                {settingsSuccess && (
                  <span className="text-xs font-semibold text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/20 px-3 py-2 rounded-lg border border-green-100 dark:border-green-900/30 animate-fade-in flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> Integration configurations updated successfully!
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="p-4 sm:p-8 space-y-6 sm:space-y-8 animate-fade-in-up">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Layers className="text-purple-600 dark:text-purple-400" size={22} />
                  Storefront Categories
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Create, customize, or remove categories shown on the Home page, Shop filters, and Product form.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await storeService.cleanupDuplicateCategories();
                      await loadData();
                      window.alert(res.removed > 0 ? `Cleaned up ${res.removed} duplicate category records (${res.kept} unique remaining).` : `All ${res.kept} categories are already unique.`);
                    } catch (err) {
                      window.alert(err instanceof Error ? err.message : 'Unable to clean duplicate categories.');
                    }
                  }}
                  className="px-3.5 py-2.5 border border-gray-200 dark:border-white/15 bg-white/70 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 rounded-xl font-bold text-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={14} /> Clean Duplicates
                </button>
                <button 
                  onClick={openCategoryAddModal}
                  className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs shadow-md transition-all flex items-center gap-2 w-fit cursor-pointer"
                >
                  <Plus size={16} /> Create Category
                </button>
              </div>
            </div>

            {categories.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-white/5">
                <Layers size={40} className="mx-auto text-gray-400/50 mb-3" />
                <p className="font-bold text-sm text-gray-900 dark:text-white">No categories yet</p>
                <p className="text-xs text-gray-400 mt-1 mb-4">Add your first storefront category such as Power Tools or Hardware.</p>
                <button 
                  onClick={openCategoryAddModal}
                  className="px-4 py-2 bg-purple-600 text-white font-bold rounded-lg text-xs cursor-pointer"
                >
                  Create Category
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {categories.map((cat) => {
                  const itemCount = products.filter((p) => categoryKey(p.category) === categoryKey(cat.name)).length;
                  return (
                    <div
                      key={cat.id}
                      className="relative overflow-hidden rounded-2xl border border-gray-200 dark:border-white/10 bg-white/60 dark:bg-white/5 p-5 flex flex-col justify-between gap-4 hover:border-purple-500/40 transition-all"
                    >
                      <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-br ${cat.gradient || 'from-violet-500/20 to-cyan-500/20'} blur-xl rounded-full opacity-60 pointer-events-none`} />
                      <div className="relative flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white flex items-center justify-center shadow-md shrink-0">
                          <CategoryIcon icon={cat.icon} name={cat.name} size={22} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-bold text-gray-900 dark:text-white truncate">{cat.name}</h3>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 shrink-0">
                              {itemCount} {itemCount === 1 ? 'item' : 'items'}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                            {cat.description || 'Curated collection'}
                          </p>
                        </div>
                      </div>
                      <div className="relative flex items-center justify-end gap-2 pt-2 border-t border-gray-200/60 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => openCategoryEditModal(cat)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30 transition-colors flex items-center gap-1"
                        >
                          <Edit size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCategoryDelete(cat)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors flex items-center gap-1"
                        >
                          <Trash size={13} /> Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'coupons' && (
          <div className="p-4 sm:p-8 space-y-6 sm:space-y-8 animate-fade-in-up">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Tag className="text-purple-600 dark:text-purple-400" size={22} />
                  Promo Coupon Codes
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Manage active discount and promotional codes for customer checkout on your store.
                </p>
              </div>
              <button 
                onClick={openCouponAddModal}
                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs shadow-md transition-all flex items-center gap-2 w-fit cursor-pointer"
              >
                <Plus size={16} /> Create Coupon
              </button>
            </div>

            {coupons.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-white/5">
                <Tag size={40} className="mx-auto text-gray-400/50 mb-3" />
                <p className="font-bold text-sm text-gray-900 dark:text-white">No promo codes yet</p>
                <p className="text-xs text-gray-400 mt-1 mb-4">Create your first promo code to incentivize checkout transactions.</p>
                <button 
                  onClick={openCouponAddModal}
                  className="px-4 py-2 bg-purple-600 text-white font-bold rounded-lg text-xs cursor-pointer"
                >
                  Create Promo Code
                </button>
              </div>
            ) : (
              <>
              {/* Mobile Cards for Promo Coupons */}
              <div className="md:hidden space-y-3">
                {coupons.map((coupon) => (
                  <div key={coupon.id} className="p-4 rounded-2xl bg-white/80 dark:bg-white/5 border border-gray-200/80 dark:border-white/10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-gray-900 dark:text-white bg-purple-50 dark:bg-purple-950/20 px-2.5 py-1 rounded-md text-xs font-mono tracking-wider border border-purple-100 dark:border-purple-900/10">
                        {coupon.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCouponToggleActive(coupon)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer capitalize ${coupon.isActive ? 'bg-green-100/60 dark:bg-green-950/20 text-green-700 dark:text-green-400 border-green-200/50 dark:border-green-900/25' : 'bg-gray-100/60 dark:bg-zinc-800 text-gray-500 border-gray-200 dark:border-zinc-700'}`}
                      >
                        {coupon.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
                      <span>Discount: <strong className="text-gray-900 dark:text-white">{coupon.type === 'percent' ? `${coupon.value}%` : `${CURRENCY_SYMBOL} ${coupon.value.toLocaleString()}`}</strong></span>
                      <span>Min Spend: <strong className="text-gray-900 dark:text-white">{coupon.minSpend ? `${CURRENCY_SYMBOL} ${coupon.minSpend.toLocaleString()}` : 'None'}</strong></span>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200/60 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => openCouponEditModal(coupon)}
                        className="px-3 py-1.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCouponDelete(coupon.id)}
                        className="px-3 py-1.5 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm text-gray-600 dark:text-gray-300">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-800 text-xs font-bold text-gray-400 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Coupon Code</th>
                      <th className="py-3.5 px-4">Type</th>
                      <th className="py-3.5 px-4">Value</th>
                      <th className="py-3.5 px-4">Min Spend</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coupons.map((coupon) => (
                      <tr key={coupon.id} className="border-b border-gray-100 dark:border-zinc-800 hover:bg-gray-50/50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-4 px-4">
                          <span className="font-bold text-gray-900 dark:text-white bg-purple-50 dark:bg-purple-950/20 px-2.5 py-1 rounded-md text-xs font-mono tracking-wider border border-purple-100 dark:border-purple-900/10">
                            {coupon.code}
                          </span>
                        </td>
                        <td className="py-4 px-4 capitalize font-semibold">{coupon.type}</td>
                        <td className="py-4 px-4 font-bold text-gray-900 dark:text-white">
                          {coupon.type === 'percent' ? `${coupon.value}%` : `${CURRENCY_SYMBOL} ${coupon.value.toLocaleString()}`}
                        </td>
                        <td className="py-4 px-4 font-medium text-gray-500 dark:text-gray-400">
                          {coupon.minSpend ? `${CURRENCY_SYMBOL} ${coupon.minSpend.toLocaleString()}` : 'None'}
                        </td>
                        <td className="py-4 px-4">
                          <button
                            onClick={() => handleCouponToggleActive(coupon)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer capitalize ${
                              coupon.isActive 
                                ? 'bg-green-100/60 dark:bg-green-950/20 text-green-700 dark:text-green-400 border-green-200/50 dark:border-green-900/25' 
                                : 'bg-gray-100/60 dark:bg-zinc-800 text-gray-500 border-gray-200 dark:border-zinc-700'
                            }`}
                          >
                            {coupon.isActive ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="py-4 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button 
                              onClick={() => openCouponEditModal(coupon)}
                              className="p-1 px-2.5 hover:bg-gray-100 dark:hover:bg-zinc-800 text-purple-600 dark:text-purple-400 rounded-lg text-xs font-bold transition-all cursor-pointer"
                            >
                              Edit
                            </button>
                            <button 
                              onClick={() => handleCouponDelete(coupon.id)}
                              className="p-1 px-2.5 hover:bg-red-50 dark:hover:bg-red-950/10 text-red-500 rounded-lg text-xs font-bold transition-all cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}

      {/* Add/Edit Coupon Modal */}
      {isCouponModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm transition-opacity" onClick={() => setIsCouponModalOpen(false)}></div>
          <div className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up border border-gray-200 dark:border-gray-800">
            <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-white/5">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                {editingCoupon ? 'Edit Promo Coupon' : 'Create Promo Coupon'}
              </h2>
              <button onClick={() => setIsCouponModalOpen(false)} className="p-1.5 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors text-gray-500 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCouponSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5 font-sans">Coupon Code</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g. SAVE10"
                  value={couponForm.code}
                  onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase().trim() })}
                  className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white uppercase font-bold font-mono tracking-wider text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5 font-sans">Discount Type</label>
                  <select 
                    value={couponForm.type}
                    onChange={(e) => setCouponForm({ ...couponForm, type: e.target.value as 'percent' | 'fixed' })}
                    className="w-full px-3 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500 text-sm font-semibold"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed LKR Amount</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5 font-sans">Deduction Value</label>
                  <input 
                    type="number" 
                    required
                    min="1"
                    value={couponForm.value || ''}
                    onChange={(e) => setCouponForm({ ...couponForm, value: parseFloat(e.target.value) || 0 })}
                    placeholder={couponForm.type === 'percent' ? '15' : '500'}
                    className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5 font-sans">Minimum Spend ({CURRENCY_SYMBOL}, optional)</label>
                <input 
                  type="number" 
                  min="0"
                  value={couponForm.minSpend || ''}
                  onChange={(e) => setCouponForm({ ...couponForm, minSpend: parseFloat(e.target.value) || 0 })}
                  placeholder="e.g. 2000"
                  className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white text-sm"
                />
              </div>

              <div className="flex items-center gap-3 p-3 bg-gray-50/50 dark:bg-black/10 rounded-xl">
                <input 
                  type="checkbox" 
                  id="coupon_active"
                  checked={couponForm.isActive}
                  onChange={(e) => setCouponForm({ ...couponForm, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-gray-300"
                />
                <label htmlFor="coupon_active" className="text-gray-800 dark:text-gray-200 text-sm font-medium select-none cursor-pointer">
                  Activate Promo Coupon Immediately
                </label>
              </div>

              <button 
                type="submit"
                className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold hover:shadow-lg transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer text-sm"
              >
                <Save size={16} /> {editingCoupon ? 'Update Promo Coupon' : 'Create Promo Coupon'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Category Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm transition-opacity" onClick={() => setIsCategoryModalOpen(false)}></div>
          <div className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up border border-gray-200 dark:border-gray-800">
            <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-white/5">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                {editingCategory ? 'Edit Category' : 'Create Category'}
              </h2>
              <button onClick={() => setIsCategoryModalOpen(false)} className="p-1.5 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors text-gray-500 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCategorySave} className="p-6 space-y-4">
              {/* Live Category Card Preview */}
              <div className="relative overflow-hidden p-4 rounded-2xl bg-slate-900 text-white border border-white/10 flex items-center gap-3.5">
                <div className={`absolute top-0 right-0 w-20 h-20 bg-gradient-to-br ${categoryForm.gradient} blur-xl rounded-full opacity-70`} />
                <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white flex items-center justify-center shadow-lg shrink-0">
                  <CategoryIcon icon={categoryForm.icon} name={categoryForm.name} size={22} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{categoryForm.name || 'Category Name'}</p>
                  <p className="text-xs text-gray-400 truncate">{categoryForm.description || 'Short category description'}</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Category Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Power Tools"
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Category Icon</label>
                <div className="grid grid-cols-10 gap-1.5">
                  {CATEGORY_ICON_OPTIONS.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => setCategoryForm({ ...categoryForm, icon: key })}
                      className={`h-9 rounded-lg flex items-center justify-center border transition-all ${
                        categoryForm.icon === key
                          ? 'border-purple-500 bg-purple-500/20 text-purple-600 dark:text-purple-300 scale-105'
                          : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Short Description</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cordless drills, grinders & workshop gear"
                  value={categoryForm.description}
                  onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Accent Glow Theme</label>
                <select
                  value={categoryForm.gradient}
                  onChange={(e) => setCategoryForm({ ...categoryForm, gradient: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500 text-sm"
                >
                  {CATEGORY_GRADIENT_PRESETS.map((g) => (
                    <option key={g.value} value={g.value} className="text-black">{g.label}</option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
              >
                <Save size={16} /> {editingCategory ? 'Update Category' : 'Create Category'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm transition-opacity" onClick={() => setIsModalOpen(false)}></div>
          <div className="relative w-full max-w-2xl bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up border border-gray-200 dark:border-gray-800">
            <div className="px-8 py-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-white/5">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors text-gray-500">
                <X size={20} />
              </button>
            </div>

            <div className="p-8 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Image Preview */}
                <div className="flex flex-col items-center gap-2">
                  <span className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Real-time Visual Preview</span>
                  <div className="w-full aspect-square max-w-[290px] rounded-[2rem] bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-800 flex items-center justify-center overflow-hidden relative group transition-colors">
                    {productForm.images?.[0] ? (
                      productForm.studioFrame && productForm.studioFrame !== 'none' ? (
                        <StudioFrame 
                          src={optimizeCloudinaryUrl(productForm.images[0], { width: 800 })} 
                          alt="Preview" 
                          frame={productForm.studioFrame as any}
                          reflection={productForm.studioReflection}
                          shadow={productForm.studioShadow}
                          scale={productForm.studioScale}
                        />
                      ) : (
                        <img src={optimizeCloudinaryUrl(productForm.images[0], { width: 800 })} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      )
                    ) : (
                      <div className="text-center p-4">
                         <Upload className="mx-auto text-gray-400 mb-2" size={24} />
                         <span className="text-xs text-gray-400">No Image URL Configured</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2 tracking-wide">Product Title</label>
                    <input 
                      name="title"
                      spellCheck
                      autoCapitalize="sentences"
                      value={productForm.title}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white transition-all"
                      placeholder="e.g. Wireless Headphones"
                      required
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Category</label>
                      <button
                        type="button"
                        onClick={openCategoryAddModal}
                        className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                      >
                        <Plus size={12} /> New Category
                      </button>
                    </div>
                    <div className="relative">
                       <select 
                        name="category"
                        value={productForm.category}
                        onChange={handleInputChange}
                        className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white appearance-none transition-all"
                      >
                        {Array.from(new Set([...categories.map(c => c.name), ...(productForm.category ? [productForm.category] : [])])).map(cat => (
                          <option key={cat} value={cat} className="text-black">{cat}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                      URL Slug <span className="font-normal lowercase text-gray-400">(/product/...)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm((prev) => ({
                          ...prev,
                          slug: slugifyProductTitle(prev.title || ''),
                        }))
                      }
                      className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      Generate from Title
                    </button>
                  </div>
                  <input
                    name="slug"
                    value={productForm.slug || ''}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white font-mono text-xs transition-all"
                    placeholder={slugifyProductTitle(productForm.title || 'my-product')}
                  />
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2 tracking-wide">Price ({CURRENCY_SYMBOL})</label>
                    <input 
                      name="price_retail"
                      type="number"
                      value={productForm.price_retail}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white transition-all"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-purple-600 dark:text-purple-455 uppercase mb-2 tracking-wide flex items-center gap-1">
                      <Sparkles size={12} /> Offer/Discount (%)
                    </label>
                    <input 
                      name="discount"
                      type="number"
                      min="0"
                      max="100"
                      value={productForm.discount ?? 0}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2.5 rounded-lg bg-purple-50/30 dark:bg-purple-950/10 border border-purple-200/60 dark:border-purple-900/40 focus:ring-2 focus:ring-purple-500 outline-none text-purple-900 dark:text-purple-300 font-bold transition-all"
                      placeholder="e.g. 10 for 10% Off"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2 tracking-wide">Stock Qty</label>
                    <input 
                      name="stock"
                      type="number"
                      value={productForm.stock}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white transition-all"
                      required
                    />
                  </div>
                </div>

                {(() => {
                  const retailVal = Number(productForm.price_retail) || 0;
                  const discountVal = Number(productForm.discount) || 0;
                  const customerFinalLkr = Math.round(getDiscountedUnitPrice(retailVal, discountVal));
                  const pp = estimatePayPalBreakdown(customerFinalLkr, liveLkrPerUsd);
                  const coveredRetailPrice = calculateRetailPriceForTargetNet(
                    customerFinalLkr > 0 ? customerFinalLkr : retailVal,
                    discountVal,
                    liveLkrPerUsd
                  );
                  return (
                    <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-cyan-300 flex items-center gap-1.5">
                          <DollarSign size={13} /> Smart Pricing &amp; PayPal Net Calculator
                        </span>
                        {customerFinalLkr > 0 && coveredRetailPrice > retailVal && (
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm((prev) => ({ ...prev, price_retail: coveredRetailPrice }))
                            }
                            className="px-3 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-[11px] font-bold hover:opacity-95 transition-opacity shadow-sm cursor-pointer"
                            title="Raise retail price so your PayPal payout equals your current checkout price after fees"
                          >
                            Cover PayPal Fee → Set {CURRENCY_SYMBOL} {coveredRetailPrice.toLocaleString()}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/70 dark:border-white/10">
                          <p className="text-[10px] text-gray-500 dark:text-gray-400 uppercase font-semibold">Buyer Checkout Price</p>
                          <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {CURRENCY_SYMBOL} {pp.finalLkr.toLocaleString()}{' '}
                            <span className="font-mono text-[10px] text-gray-400">(${pp.grossUsd})</span>
                          </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/70 dark:border-white/10">
                          <p className="text-[10px] text-gray-500 dark:text-gray-400 uppercase font-semibold">Est. PayPal Fee (~4.4%+$0.30)</p>
                          <p className="font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                            -{CURRENCY_SYMBOL} {pp.feeLkr.toLocaleString()}{' '}
                            <span className="font-mono text-[10px] opacity-80">(-${pp.feeUsd})</span>
                          </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                          <p className="text-[10px] text-emerald-700 dark:text-emerald-300 uppercase font-semibold">Est. Net Payout</p>
                          <p className="font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                            {CURRENCY_SYMBOL} {pp.netLkr.toLocaleString()}{' '}
                            <span className="font-mono text-[10px] opacity-80">(${pp.netUsd})</span>
                          </p>
                        </div>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">
                        COD &amp; Lanka QR keep 100% ({CURRENCY_SYMBOL} {pp.finalLkr.toLocaleString()}). {fxSource === 'live' ? 'Live rate' : 'Fallback rate'}: 1 USD = {liveLkrPerUsd.toFixed(2)} LKR.
                      </p>
                    </div>
                  );
                })()}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                      Product Image Gallery (Cloudinary Upload &amp; URLs)
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                      Free Plan Optimized
                    </span>
                  </div>

                  {/* Direct Cloudinary Drag & Drop Uploader */}
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (e.dataTransfer.files?.length) {
                        handleCloudinaryUpload(e.dataTransfer.files);
                      }
                    }}
                    className={`mb-4 flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed transition-all cursor-pointer ${
                      uploadingImages
                        ? 'border-purple-500 bg-purple-500/10'
                        : 'border-gray-300 dark:border-gray-700 hover:border-purple-500 bg-gray-50/70 dark:bg-black/20'
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingImages}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          handleCloudinaryUpload(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                    <Upload size={22} className={`mb-2 ${uploadingImages ? 'animate-bounce text-purple-500' : 'text-purple-600 dark:text-purple-400'}`} />
                    <p className="text-xs font-bold text-gray-800 dark:text-white">
                      {uploadingImages ? 'Uploading & optimizing via Cloudinary...' : 'Click or Drag & Drop Product Photos'}
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                      Auto-compressed to WebP/AVIF (max 1600px, 10MB/file) — saves Cloudinary Free Plan bandwidth
                    </p>
                  </label>

                  {uploadError && (
                    <div className="mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400">
                      {uploadError}
                    </div>
                  )}
                  {uploadSuccess && (
                    <div className="mb-3 p-3 rounded-xl bg-green-500/10 border border-green-500/30 text-xs text-green-600 dark:text-green-400">
                      {uploadSuccess}
                    </div>
                  )}

                  <div className="space-y-3">
                    {(productForm.images || ['']).map((url, index) => (
                      <div key={index} className="space-y-1.5">
                        <div className="flex gap-2.5">
                          <input 
                            type="text"
                            value={url}
                            onChange={(e) => {
                              const updatedUrls = [...(productForm.images || [''])];
                              updatedUrls[index] = e.target.value;
                              setProductForm(prev => ({ ...prev, images: updatedUrls }));
                            }}
                            className="flex-1 px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white font-mono text-xs"
                            placeholder={`Image URL #${index + 1}`}
                          />
                          {(productForm.images || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const updatedUrls = (productForm.images || ['']).filter((_, idx) => idx !== index);
                                setProductForm(prev => ({ ...prev, images: updatedUrls }));
                              }}
                              className="p-3 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/20 dark:hover:bg-red-900/30 rounded-xl"
                            >
                              <Trash size={15} />
                            </button>
                          )}
                        </div>
                        {isCloudinaryUrl(url) && (
                          <div className="flex flex-wrap items-center gap-1.5 pl-1">
                            <span className="text-[10px] font-bold text-gray-400 uppercase mr-1">Free Studio FX:</span>
                            {([
                              { key: 'enhance', label: 'Auto Enhance', Icon: Wand2 },
                              { key: 'square', label: 'Square 1:1 Pad', Icon: Maximize2 },
                              { key: 'sharpen', label: 'HD Sharpen', Icon: Search },
                            ] as const).map((fx) => {
                              const active = hasCloudinaryPreset(url, fx.key);
                              const FxIcon = fx.Icon;
                              return (
                                <button
                                  key={fx.key}
                                  type="button"
                                  onClick={() => {
                                    const updatedUrls = [...(productForm.images || [''])];
                                    updatedUrls[index] = toggleCloudinaryPreset(url, fx.key);
                                    setProductForm(prev => ({ ...prev, images: updatedUrls }));
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all inline-flex items-center gap-1 ${
                                    active
                                      ? 'bg-purple-600 text-white border-purple-500'
                                      : 'bg-white/60 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:border-purple-400'
                                  }`}
                                >
                                  <FxIcon size={11} /> {fx.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setProductForm(prev => ({ ...prev, images: [...(prev.images || ['']), ''] }))}
                      className="flex items-center gap-1 text-xs text-purple-600 dark:text-purple-400 hover:underline font-extrabold"
                    >
                      <Plus size={14} /> Add Another Gallery Image URL
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-2 leading-relaxed flex items-start gap-1.5">
                    <Lightbulb size={14} className="text-amber-500 shrink-0 mt-0.5" />
                    <span><strong>Pro-Tip:</strong> Upload photos directly above or paste transparent PNGs from <b>remove.bg</b> to combine with our <b>WR Smile AI Studio Backdrop Framer</b>!</span>
                  </p>
                </div>

                {/* Product Demo Video (Optional) */}
                <div className="bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                        <Video size={14} className="text-purple-500" /> Product Demo Video (Optional)
                      </label>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        Upload MP4/WebM/MOV (max 50 MB) or paste a YouTube / Shorts / MP4 link.
                      </p>
                    </div>
                    <label className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90">
                      <Upload size={13} /> {uploadingVideo ? 'Uploading Video...' : 'Upload Video'}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        disabled={uploadingVideo}
                        onChange={(e) => {
                          handleCloudinaryVideoUpload(e.target.files);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      name="videoUrl"
                      value={productForm.videoUrl || ''}
                      onChange={handleInputChange}
                      placeholder="https://youtube.com/watch?v=... or Cloudinary/MP4 URL"
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 focus:ring-2 focus:ring-purple-500 outline-none text-xs text-gray-900 dark:text-white"
                    />
                    {productForm.videoUrl && (
                      <button
                        type="button"
                        onClick={() => setProductForm((prev) => ({ ...prev, videoUrl: '' }))}
                        className="px-3 py-2 rounded-xl border border-red-200 dark:border-red-500/30 text-red-500 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/20"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {isPlayableProductVideoUrl(productForm.videoUrl) && (
                    <div className="aspect-video rounded-xl overflow-hidden border border-gray-200 dark:border-white/10 bg-black">
                      <ProductVideoPlayer url={productForm.videoUrl || ''} title={productForm.title || 'Product preview'} />
                    </div>
                  )}
                </div>

                {/* --- WR Smile AI Studio Backdrop Framer --- */}
                <div className="bg-purple-50/50 dark:bg-purple-950/15 border border-purple-100 dark:border-purple-900/30 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="p-1 px-2.5 bg-purple-600 dark:bg-purple-500 text-white rounded-full text-[10px] uppercase font-extrabold tracking-wider">NEW</span>
                    <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-1.5 font-sans">
                      <Sparkles size={15} className="text-purple-500" /> WR Smile AI Studio Backdrop Framer
                    </h3>
                  </div>
                  
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5 tracking-wide">Studio Backdrop Style</label>
                      <select 
                        name="studioFrame"
                        value={productForm.studioFrame || 'none'}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-purple-500 transition-all font-sans font-medium"
                      >
                        <option value="none">No Studio Backdrop (Raw Photo Only)</option>
                        <option value="minimalist">Modern Minimalist (Clean Floor &amp; Radial Spotlight)</option>
                        <option value="velvet">Luxury Black Velvet (Premium Satin Drapes &amp; Neon Glow)</option>
                        <option value="marble">Cosmic Slate / Dark Marble (Gold Backlight Spotlight)</option>
                        <option value="glass">Liquid Reflections (Abstract Teal Glass Bokeh)</option>
                        <option value="wood">Cedar Wood Terrace (Organic Leaf Contrast Overlay)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5 tracking-wide">Product Zoom Scale ({productForm.studioScale || 100}%)</label>
                      <input 
                        type="range"
                        name="studioScale"
                        min="50"
                        max="160"
                        value={productForm.studioScale || 100}
                        onChange={(e) => setProductForm(prev => ({ ...prev, studioScale: Number(e.target.value) }))}
                        className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-purple-600 mt-2"
                      />
                    </div>
                  </div>

                  {productForm.studioFrame !== 'none' && (
                    <div className="flex flex-wrap gap-5 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700 dark:text-gray-300">
                        <input 
                          type="checkbox"
                          checked={productForm.studioReflection !== false}
                          onChange={(e) => setProductForm(prev => ({ ...prev, studioReflection: e.target.checked }))}
                          className="h-4 w-4 rounded text-purple-600 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 focus:ring-purple-500"
                        />
                        <span>Enable Real-time Floor Glass Mirror Reflection</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700 dark:text-gray-300">
                        <input 
                          type="checkbox"
                          checked={productForm.studioShadow !== false}
                          onChange={(e) => setProductForm(prev => ({ ...prev, studioShadow: e.target.checked }))}
                          className="h-4 w-4 rounded text-purple-600 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 focus:ring-purple-500"
                        />
                        <span>Cast Soft Natural Dropped Floor Shadow</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* --- Boutique Product Variants (Sizes, Colors, Materials) --- */}
                <div className="bg-zinc-50/50 dark:bg-zinc-950/15 border border-zinc-150 dark:border-zinc-800/50 rounded-2xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2 font-sans">
                    <Sliders size={16} className="text-purple-500" />
                    Boutique Product Variants Customizer
                  </h3>
                  <div className="grid md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5 tracking-wide">Sizes / Dimensions</label>
                      <input 
                        type="text" 
                        placeholder="e.g. 4ft, 5ft, 6ft, 7ft or S, M, L"
                        value={variantInputs.sizes}
                        onChange={(e) => setVariantInputs(prev => ({ ...prev, sizes: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/25 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-1 block font-medium">Comma separated (set prices per size below)</span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5 tracking-wide">Colors</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Crimson, Obsidian, Pearl"
                        value={variantInputs.colors}
                        onChange={(e) => setVariantInputs(prev => ({ ...prev, colors: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/25 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white text-sm outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-1 block font-medium">Comma separated list</span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5 tracking-wide">Materials</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Silk, Cotton, Leather"
                        value={variantInputs.materials}
                        onChange={(e) => setVariantInputs(prev => ({ ...prev, materials: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/25 border border-gray-200 dark:border-gray-700 text-gray-950 dark:text-white text-sm outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <span className="text-[10px] text-gray-400 mt-1 block font-medium">Comma separated list</span>
                    </div>
                  </div>

                  {variantInputs.sizes.split(',').map(s => s.trim()).filter(Boolean).length > 0 && (
                    <div className="pt-4 border-t border-dashed border-gray-200 dark:border-zinc-850 space-y-3">
                      <span className="block text-xs font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wide">
                        Per-Size Price ({CURRENCY_SYMBOL}) &amp; Stock Availability:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {variantInputs.sizes.split(',').map(s => s.trim()).filter(Boolean).map((sz) => {
                          const isOutOfStock = outOfStockSizes.includes(sz);
                          return (
                            <div
                              key={sz}
                              className="flex items-center gap-2 p-2.5 rounded-xl bg-white/70 dark:bg-black/30 border border-gray-200 dark:border-white/10"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (isOutOfStock) {
                                    setOutOfStockSizes(outOfStockSizes.filter(s => s !== sz));
                                  } else {
                                    setOutOfStockSizes([...outOfStockSizes, sz]);
                                  }
                                }}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer select-none shrink-0 ${
                                  isOutOfStock
                                    ? 'bg-red-500/10 border-red-500/40 text-red-500 dark:text-red-400 line-through'
                                    : 'bg-green-500/10 border-green-500/40 text-green-600 dark:text-green-400 font-sans'
                                }`}
                                title={isOutOfStock ? `Mark size "${sz}" back in stock` : `Mark size "${sz}" as out of stock`}
                              >
                                <span className={`w-2 h-2 rounded-full ${isOutOfStock ? 'bg-red-500' : 'bg-green-500'}`} />
                                <span>{sz}</span>
                              </button>
                              <input
                                type="number"
                                min="0"
                                placeholder={`Default (${Number(productForm.price_retail || 0).toLocaleString()})`}
                                value={sizePricesInput[sz] ?? ''}
                                onChange={(e) =>
                                  setSizePricesInput((prev) => ({
                                    ...prev,
                                    [sz]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-1">
                        <Lightbulb size={12} className="text-amber-500 shrink-0" /> Enter a custom LKR price for each ft/size (or leave blank to use default Price). Click a size badge to toggle Out of Stock.
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2 tracking-wide">Description</label>
                  <textarea 
                    name="description"
                    spellCheck
                    autoCapitalize="sentences"
                    value={productForm.description}
                    onChange={handleInputChange}
                    rows={4}
                    className="w-full px-4 py-2.5 rounded-lg bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-gray-700 focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 dark:text-white transition-all resize-none"
                  />
                </div>

                <div className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-black/20 rounded-xl">
                  <input 
                    type="checkbox" 
                    name="featured"
                    checked={productForm.featured}
                    onChange={handleInputChange}
                    id="featured"
                    className="w-5 h-5 rounded text-purple-600 focus:ring-purple-500 border-gray-300"
                  />
                  <label htmlFor="featured" className="text-gray-900 dark:text-white font-medium select-none cursor-pointer">Mark as Featured Product</label>
                </div>

                <button 
                  type="submit"
                  className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow-lg shadow-purple-500/20 hover:shadow-purple-500/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  <Save size={20} /> {editingProduct ? 'Update Product' : 'Save Product'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;
