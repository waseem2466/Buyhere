import { describe, expect, it } from 'vitest';
import {
  getCandidateProductSlugs,
  getCanonicalProductSlug,
  slugifyProductTitle,
} from '../utils/slug';

describe('slug utilities', () => {
  it('slugifies titles cleanly without trailing hyphens', () => {
    expect(slugifyProductTitle('Our national 4 burner gas cooker ')).toBe(
      'our-national-4-burner-gas-cooker'
    );
    expect(slugifyProductTitle('  48-Piece Mechanics Tool & Socket Set! ')).toBe(
      '48-piece-mechanics-tool-socket-set'
    );
  });

  it('caps generated slugs at 100 chars for Firestore rules compatibility', () => {
    const longTitle = 'a '.repeat(120);
    const slug = slugifyProductTitle(longTitle);
    expect(slug.length).toBeLessThanOrEqual(100);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('falls back to "product" when input has no alphanumeric characters', () => {
    expect(slugifyProductTitle('   --- !!!   ')).toBe('product');
  });

  it('maps legacy product slugs to canonical URLs and collects lookup candidates', () => {
    expect(getCanonicalProductSlug('eco-wooden-blocks-playset')).toBe(
      'our-national-4-burner-gas-cooker'
    );
    expect(getCanonicalProductSlug('smart-watch')).toBe('smart-watch');

    const fromCanonical = getCandidateProductSlugs('our-national-4-burner-gas-cooker');
    expect(fromCanonical).toContain('our-national-4-burner-gas-cooker');
    expect(fromCanonical).toContain('eco-wooden-blocks-playset');

    const fromLegacy = getCandidateProductSlugs('eco-wooden-blocks-playset');
    expect(fromLegacy).toContain('eco-wooden-blocks-playset');
    expect(fromLegacy).toContain('our-national-4-burner-gas-cooker');
  });
});

