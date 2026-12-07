import { Product, CategoryItem } from './types';

export const APP_NAME = "WR Smile & Supplies";
export const CURRENCY_SYMBOL = "LKR";
export const WHATSAPP_NUMBER = "94719336848";
export const CONTACT_EMAIL = "smileandsupplies@outlook.com";
export const CONTACT_PHONES = ["+94 71 933 6848", "+94 77 933 6848"];
export const STORE_ADDRESS = "411/7 Kandy Road, Mollipothana, Kanthale";
export const PAYPAL_CLIENT_ID = import.meta.env.VITE_PAYPAL_CLIENT_ID || "";
export const DEFAULT_LKR_PER_USD = Number(import.meta.env.VITE_LKR_PER_USD) || 300;

// FIX: Google Drive links don't work for websites. Using a generated logo that matches the theme.
export const LOGO_URL = "https://ui-avatars.com/api/?name=WR+Smile&background=7c3aed&color=fff&size=128&bold=true";

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: "cat_power_tools", name: "Power Tools", icon: "🛠️", description: "Cordless drills, grinders & workshop gear", gradient: "from-amber-500/25 to-orange-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_hardware_diy", name: "Hardware & DIY", icon: "🧰", description: "Hand tools, wrenches & repair essentials", gradient: "from-slate-400/25 to-zinc-600/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_electrical", name: "Electrical", icon: "⚡", description: "Smart gear, switches & power accessories", gradient: "from-red-500/25 to-amber-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_tech_gadgets", name: "Tech & Gadgets", icon: "🎧", description: "Audio, chargers & everyday smart tech", gradient: "from-violet-500/25 to-cyan-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_home_garden", name: "Home & Garden", icon: "🏡", description: "Lighting, decor & outdoor living", gradient: "from-emerald-500/25 to-teal-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_kitchen", name: "Kitchen", icon: "🍳", description: "Chef-grade utensils & cookware", gradient: "from-teal-500/25 to-cyan-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_automotive", name: "Automotive", icon: "🚗", description: "Car care, inflators & travel tools", gradient: "from-sky-500/25 to-blue-600/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_footwear", name: "Footwear", icon: "👟", description: "Premium sport & classic shoes", gradient: "from-blue-500/25 to-indigo-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_handbags", name: "Hand Bags", icon: "👜", description: "Elegant designer handbags & totes", gradient: "from-purple-500/25 to-fuchsia-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_wallets", name: "Wallets", icon: "💼", description: "Genuine leather RFID bi-folds", gradient: "from-amber-500/25 to-rose-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_beauty", name: "Beauty", icon: "✨", description: "Nourishing serums & skincare", gradient: "from-fuchsia-500/25 to-rose-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_baby_items", name: "Baby Items", icon: "🍼", description: "Safe, organic infant goods", gradient: "from-pink-500/25 to-purple-500/25", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "cat_toys", name: "Toys", icon: "🧸", description: "Creative playsets & learning toys", gradient: "from-sky-500/25 to-emerald-500/25", createdAt: "2026-01-01T00:00:00.000Z" }
];

export const CATEGORIES = DEFAULT_CATEGORIES.map((c) => c.name);

export const MOCK_PRODUCTS: Product[] = [
  {
    id: "1",
    title: "Luxury Hand Bag",
    slug: "luxury-hand-bag",
    description: "Experience premium sophistication with our Luxury Hand Bag, crafted with elegant finishes, spacious internal compartments and a custom-milled golden chain.",
    price_retail: 4000,
    stock: 25,
    category: "Hand Bags",
    images: ["https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  },
  {
    id: "2",
    title: "Smart Watch",
    slug: "smart-watch",
    description: "Redefining connectivity on your wrist. Features fully customized health sensors, high-fidelity dynamic color display, sleep tracking, and a premium metal frame.",
    price_retail: 8500,
    stock: 15,
    category: "Electrical",
    images: ["https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  },
  {
    id: "3",
    title: "Modern Sneakers",
    slug: "modern-sneakers",
    description: "High-comfort premium luxury footwear with an shock-absorbing responsive sole, light-weight design, and customized breathable outer layer.",
    price_retail: 6500,
    stock: 50,
    category: "Footwear",
    images: ["https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  },
  {
    id: "4",
    title: "Glow Vitamin C Serum",
    slug: "glow-vitamin-c-serum",
    description: "Daily skin-brightening professional formula with 15% active Vitamin C, green tea extracts, and hyaluronic acid for standard facial glow and skin health protection.",
    price_retail: 3500,
    stock: 100,
    category: "Beauty",
    images: ["https://images.unsplash.com/photo-1620916566398-39f1143ab7be?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  },
  {
    id: "5",
    title: "Classic Leather Wallet",
    slug: "classic-leather-wallet",
    description: "Premium full-grain genuine leather bi-fold wallet. Features RFID blocking technology, 8 card slots, and an ultra-thin minimalist profile perfect for your front pocket.",
    price_retail: 3200,
    stock: 12,
    category: "Wallets",
    images: ["https://images.unsplash.com/photo-1627123424538-76afeaf82658?q=80&w=1200&auto=format&fit=crop"],
    featured: false,
    createdAt: new Date().toISOString()
  },
  {
    id: "6",
    title: "Organics Soft Baby Blanket",
    slug: "organics-soft-baby-blanket",
    description: "Handcrafted from 100% GOTS certified organic Egyptian cotton. Breathable, hypoallergenic, and extremely soft on sensitive baby skin.",
    price_retail: 2800,
    stock: 80,
    category: "Baby Items",
    images: ["https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?q=80&w=1200&auto=format&fit=crop"],
    featured: false,
    createdAt: new Date().toISOString()
  },
  {
    id: "7",
    title: "Chef's Stainless Steel Knife Set",
    slug: "chef-chef-knife-set",
    description: "Professional high-carbon forged stainless steel kitchen knives. Includes 8-inch chef's knife, utility knife, paring knife, and a solid magnetic block organizer.",
    price_retail: 9500,
    stock: 20,
    category: "Kitchen",
    images: ["https://images.unsplash.com/photo-1593642632823-8f785ba67e45?q=80&w=1200&auto=format&fit=crop"],
    featured: false,
    createdAt: new Date().toISOString()
  },
  {
    id: "8",
    title: "Eco Wooden Blocks Playset",
    slug: "eco-wooden-blocks-playset",
    description: "Sustainable natural pine building blocks set. Hand-painted with non-toxic, child-safe paint, designed to foster fine motor skills and creative development.",
    price_retail: 4500,
    stock: 30,
    category: "Toys",
    images: ["https://images.unsplash.com/photo-1515488042361-404e9250afef?q=80&w=1200&auto=format&fit=crop"],
    featured: false,
    createdAt: new Date().toISOString()
  },
  {
    id: "9",
    title: "20V Brushless Cordless Drill Kit",
    slug: "20v-brushless-cordless-drill-kit",
    description: "High-torque 20V brushless cordless impact drill with 2-speed metal gearbox, LED work light, dual lithium batteries, fast charger, and 24-piece driver bit case.",
    price_retail: 18500,
    discount: 10,
    stock: 18,
    category: "Power Tools",
    images: ["https://images.unsplash.com/photo-1504148455328-c376907d081c?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  },
  {
    id: "10",
    title: "850W Heavy-Duty Angle Grinder",
    slug: "850w-heavy-duty-angle-grinder",
    description: "Precision 115mm industrial angle grinder featuring overload protection, ergonomic anti-vibration side handle, spindle lock, and reinforced cutting guard.",
    price_retail: 12900,
    stock: 22,
    category: "Power Tools",
    images: ["https://images.unsplash.com/photo-1572981779307-38b8cabb2407?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  },
  {
    id: "11",
    title: "48-Piece Mechanics Tool & Socket Set",
    slug: "48-piece-mechanics-tool-socket-set",
    description: "Chrome-vanadium steel ratchet, metric sockets, hex keys, and precision screwdrivers housed in a rugged impact-resistant workshop carry case.",
    price_retail: 9800,
    stock: 25,
    category: "Hardware & DIY",
    images: ["https://images.unsplash.com/photo-1530124566582-a618bc2615dc?q=80&w=1200&auto=format&fit=crop"],
    featured: false,
    createdAt: new Date().toISOString()
  },
  {
    id: "12",
    title: "Pro Wireless ANC Studio Headphones",
    slug: "pro-wireless-anc-studio-headphones",
    description: "Active noise cancellation, 40-hour battery life, USB-C fast charging, and deep balanced acoustics crafted for focus and everyday travel.",
    price_retail: 14500,
    discount: 15,
    stock: 14,
    category: "Tech & Gadgets",
    images: ["https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=1200&auto=format&fit=crop"],
    featured: true,
    createdAt: new Date().toISOString()
  }
];

/**
 * GOOGLE MAP CONFIGURATION
 * Updated with the specific embed link for "WR smile & supplies"
 */
export const MAP_EMBED_URL = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d704838.7529036993!2d80.39160330836863!3d8.19351563770641!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3afb9d3d0f5c5fbd%3A0x58acad7ea5a59796!2sWR%20smile%20%26%20supplies!5e0!3m2!1sen!2slk!4v1765387918782!5m2!1sen!2slk";