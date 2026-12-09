import { describe, expect, it } from 'vitest';
import {
  buildFacebookShareUrl,
  buildProductShareUrl,
  buildProductSocialCaption,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
} from '../utils/share';

describe('social sharing utilities', () => {
  const sampleProduct = {
    title: 'Our national 4 burner gas cooker',
    slug: 'eco-wooden-blocks-playset',
    price_retail: 26000,
    discount: 10,
    category: 'Kitchen',
    stock: 15,
  };

  it('builds canonical clean share URLs even from legacy slugs', () => {
    expect(buildProductShareUrl(sampleProduct.slug)).toBe(
      'https://smileandsupplies.vercel.app/product/our-national-4-burner-gas-cooker'
    );
  });

  it('generates formatted social captions and WhatsApp/Facebook/Telegram share links', () => {
    const caption = buildProductSocialCaption(sampleProduct);
    expect(caption).toContain('Our national 4 burner gas cooker — LKR 23,400 (10% OFF, was LKR 26,000)');
    expect(caption).toContain('https://smileandsupplies.vercel.app/product/our-national-4-burner-gas-cooker');

    expect(buildWhatsAppShareUrl(sampleProduct)).toContain('https://wa.me/?text=');
    expect(buildFacebookShareUrl(sampleProduct.slug)).toContain(
      'https://www.facebook.com/sharer/sharer.php?u='
    );
    expect(buildTelegramShareUrl(sampleProduct)).toContain('https://t.me/share/url?url=');
  });
});
