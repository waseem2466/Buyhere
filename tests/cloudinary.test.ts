import { describe, expect, it } from 'vitest';
import {
  hasCloudinaryPreset,
  isCloudinaryUrl,
  optimizeCloudinaryUrl,
  toggleCloudinaryPreset,
} from '../utils/cloudinary';

describe('cloudinary helpers', () => {
  const rawUrl =
    'https://res.cloudinary.com/wrsmile/image/upload/v1796673104/wr-smile-supplies/products/sample.png';
  const externalUrl =
    'https://images.unsplash.com/photo-1584917865442-de89df76afd3?q=80&w=1200';

  it('detects Cloudinary upload URLs vs external URLs', () => {
    expect(isCloudinaryUrl(rawUrl)).toBe(true);
    expect(isCloudinaryUrl(externalUrl)).toBe(false);
    expect(isCloudinaryUrl('')).toBe(false);
  });

  it('applies f_auto, q_auto:good, and width caps cleanly while preserving manual flags', () => {
    const enhanced = toggleCloudinaryPreset(rawUrl, 'enhance');
    expect(hasCloudinaryPreset(enhanced, 'enhance')).toBe(true);

    const resized = optimizeCloudinaryUrl(enhanced, { width: 800 });
    expect(resized).toContain('/image/upload/f_auto,q_auto:good,e_improve,w_800,c_limit/');
    expect(optimizeCloudinaryUrl(externalUrl, { width: 800 })).toBe(externalUrl);
  });

  it('toggles sharpen and square padding presets idempotently', () => {
    const squared = toggleCloudinaryPreset(rawUrl, 'square');
    expect(hasCloudinaryPreset(squared, 'square')).toBe(true);
    expect(squared).toContain('ar_1:1,c_pad,b_auto');

    const unsquared = toggleCloudinaryPreset(squared, 'square');
    expect(hasCloudinaryPreset(unsquared, 'square')).toBe(false);

    const sharpened = toggleCloudinaryPreset(rawUrl, 'sharpen');
    expect(hasCloudinaryPreset(sharpened, 'sharpen')).toBe(true);
    expect(hasCloudinaryPreset(toggleCloudinaryPreset(sharpened, 'sharpen'), 'sharpen')).toBe(false);
  });
});

