import React from 'react';
import {
  Wrench,
  Hammer,
  Zap,
  Headphones,
  Home,
  Utensils,
  Car,
  Footprints,
  ShoppingBag,
  Wallet,
  Sparkles,
  Baby,
  Gamepad2,
  Package,
  Watch,
  Smartphone,
  Gift,
  Lightbulb,
  Layers,
  ShieldCheck,
  LucideIcon,
} from 'lucide-react';

export interface CategoryIconOption {
  key: string;
  label: string;
  Icon: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { key: 'wrench', label: 'Power Tools', Icon: Wrench },
  { key: 'hammer', label: 'Hardware & DIY', Icon: Hammer },
  { key: 'zap', label: 'Electrical', Icon: Zap },
  { key: 'headphones', label: 'Audio & Tech', Icon: Headphones },
  { key: 'smartphone', label: 'Mobile Tech', Icon: Smartphone },
  { key: 'watch', label: 'Watches', Icon: Watch },
  { key: 'home', label: 'Home & Garden', Icon: Home },
  { key: 'utensils', label: 'Kitchen', Icon: Utensils },
  { key: 'car', label: 'Automotive', Icon: Car },
  { key: 'footprints', label: 'Footwear', Icon: Footprints },
  { key: 'shopping-bag', label: 'Hand Bags', Icon: ShoppingBag },
  { key: 'wallet', label: 'Wallets', Icon: Wallet },
  { key: 'sparkles', label: 'Beauty & Luxe', Icon: Sparkles },
  { key: 'baby', label: 'Baby Items', Icon: Baby },
  { key: 'gamepad', label: 'Toys & Games', Icon: Gamepad2 },
  { key: 'lightbulb', label: 'Lighting', Icon: Lightbulb },
  { key: 'gift', label: 'Gifts', Icon: Gift },
  { key: 'shield', label: 'Safety Gear', Icon: ShieldCheck },
  { key: 'layers', label: 'Collections', Icon: Layers },
  { key: 'package', label: 'General', Icon: Package },
];

const ICON_MAP: Record<string, LucideIcon> = {
  // Semantic keys
  wrench: Wrench,
  hammer: Hammer,
  zap: Zap,
  headphones: Headphones,
  smartphone: Smartphone,
  watch: Watch,
  home: Home,
  utensils: Utensils,
  car: Car,
  footprints: Footprints,
  'shopping-bag': ShoppingBag,
  wallet: Wallet,
  sparkles: Sparkles,
  baby: Baby,
  gamepad: Gamepad2,
  lightbulb: Lightbulb,
  gift: Gift,
  shield: ShieldCheck,
  layers: Layers,
  package: Package,
  // Legacy emoji fallbacks (for any categories already saved in Firestore)
  '🛠️': Wrench,
  '🔧': Wrench,
  '🔩': Wrench,
  '🧰': Hammer,
  '⚡': Zap,
  '🔌': Zap,
  '🎧': Headphones,
  '📱': Smartphone,
  '⌚': Watch,
  '🏡': Home,
  '🍳': Utensils,
  '🚗': Car,
  '👟': Footprints,
  '👜': ShoppingBag,
  '💼': Wallet,
  '✨': Sparkles,
  '🍼': Baby,
  '🧸': Gamepad2,
  '💡': Lightbulb,
  '🎁': Gift,
  '📦': Package,
};

const NAME_FALLBACK_MAP: Record<string, LucideIcon> = {
  'power tools': Wrench,
  'hardware & diy': Hammer,
  electrical: Zap,
  'tech & gadgets': Headphones,
  'home & garden': Home,
  kitchen: Utensils,
  automotive: Car,
  footwear: Footprints,
  'hand bags': ShoppingBag,
  wallets: Wallet,
  beauty: Sparkles,
  'baby items': Baby,
  toys: Gamepad2,
};

interface CategoryIconProps {
  icon?: string;
  name?: string;
  size?: number;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  icon,
  name,
  size = 20,
  className = '',
}) => {
  const normalizedIcon = icon?.trim() || '';
  const normalizedName = name?.trim().toLowerCase() || '';

  const IconComponent =
    ICON_MAP[normalizedIcon] ||
    NAME_FALLBACK_MAP[normalizedName] ||
    Package;

  return <IconComponent size={size} className={className} strokeWidth={2} />;
};

export default CategoryIcon;
