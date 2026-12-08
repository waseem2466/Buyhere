export const LEGACY_PRODUCT_SLUG_ALIASES: Record<string, string> = {
  'eco-wooden-blocks-playset': 'our-national-4-burner-gas-cooker',
};

export function slugifyProductTitle(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '');
  return cleaned || 'product';
}

export function getCanonicalProductSlug(slug: string): string {
  const trimmed = slug.trim();
  return LEGACY_PRODUCT_SLUG_ALIASES[trimmed] || trimmed;
}

export function getCandidateProductSlugs(slug: string): string[] {
  const trimmed = slug.trim();
  const candidates = new Set<string>([trimmed]);
  const canonical = LEGACY_PRODUCT_SLUG_ALIASES[trimmed];
  if (canonical) {
    candidates.add(canonical);
  }
  for (const [legacySlug, targetSlug] of Object.entries(LEGACY_PRODUCT_SLUG_ALIASES)) {
    if (targetSlug === trimmed || targetSlug === canonical) {
      candidates.add(legacySlug);
    }
  }
  return Array.from(candidates).slice(0, 10);
}
