import { describe, expect, it } from 'vitest';
import { categoryKey, uniqueCategories } from '../utils/categories';
import type { CategoryItem } from '../types';

describe('category names', () => {
  it('groups casing and whitespace variations without merging distinct categories', () => {
    const categories = [
      { id: '1', name: 'Tech & Gadgets' },
      { id: '2', name: '  TECH   & Gadgets  ' },
      { id: '3', name: 'Home' },
    ] as CategoryItem[];
    expect(uniqueCategories(categories).map(c => c.id)).toEqual(['1', '3']);
    expect(categoryKey(' tech & GADGETS ')).toBe(categoryKey(categories[0].name));
  });
});
