import type { CategoryItem } from '../types';

export const categoryKey = (name: string): string => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function uniqueCategories(categories: CategoryItem[]): CategoryItem[] {
  const seen = new Set<string>();
  return categories.filter(category => {
    const key = categoryKey(category.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
