export interface CloudinaryOptimizeOptions {
  width?: number;
  enhance?: boolean;
  squarePad?: boolean;
  sharpen?: boolean;
}

const UPLOAD_MARKER = '/image/upload/';

export function isCloudinaryUrl(url?: string): boolean {
  if (!url) return false;
  return url.includes('res.cloudinary.com/') && url.includes(UPLOAD_MARKER);
}

function splitCloudinaryUrl(url: string): { prefix: string; transforms: string[]; rest: string } | null {
  if (!isCloudinaryUrl(url)) return null;
  const idx = url.indexOf(UPLOAD_MARKER);
  const prefix = url.slice(0, idx + UPLOAD_MARKER.length);
  const after = url.slice(idx + UPLOAD_MARKER.length);
  const segments = after.split('/');

  // First segment after /image/upload/ may be an existing transform chain if it's not a version (v1234...)
  if (segments.length > 1 && !/^v\d+$/.test(segments[0])) {
    return {
      prefix,
      transforms: segments[0].split(',').filter(Boolean),
      rest: segments.slice(1).join('/'),
    };
  }

  return {
    prefix,
    transforms: [],
    rest: after,
  };
}

/**
 * Applies Free-Plan Cloudinary delivery optimizations (f_auto WebP/AVIF + q_auto + width cap)
 * while preserving any manual studio enhancement flags already present on the URL.
 */
export function optimizeCloudinaryUrl(url: string, opts: CloudinaryOptimizeOptions = {}): string {
  const parsed = splitCloudinaryUrl(url);
  if (!parsed) return url;

  const existing = parsed.transforms.filter(
    (t) => !t.startsWith('f_') && !t.startsWith('q_') && !t.startsWith('w_') && !t.startsWith('c_limit')
  );

  const tokens = ['f_auto', 'q_auto:good', ...existing];
  if (opts.enhance && !tokens.includes('e_improve')) tokens.push('e_improve');
  if (opts.sharpen && !tokens.some((t) => t.startsWith('e_sharpen'))) tokens.push('e_sharpen:80');
  if (opts.squarePad && !tokens.includes('ar_1:1')) tokens.push('ar_1:1', 'c_pad', 'b_auto');
  if (opts.width && !tokens.some((t) => t.startsWith('ar_'))) {
    tokens.push(`w_${opts.width}`, 'c_limit');
  } else if (opts.width) {
    tokens.push(`w_${opts.width}`);
  }

  return `${parsed.prefix}${Array.from(new Set(tokens)).join(',')}/${parsed.rest}`;
}

/**
 * Toggles a Free-Plan Cloudinary enhancement preset directly on a stored product image URL.
 */
export function toggleCloudinaryPreset(url: string, preset: 'enhance' | 'square' | 'sharpen'): string {
  const parsed = splitCloudinaryUrl(url);
  if (!parsed) return url;

  const set = new Set(parsed.transforms.length > 0 ? parsed.transforms : ['f_auto', 'q_auto:good']);

  if (preset === 'enhance') {
    if (set.has('e_improve')) set.delete('e_improve');
    else set.add('e_improve');
  } else if (preset === 'sharpen') {
    if (set.has('e_sharpen:80')) set.delete('e_sharpen:80');
    else set.add('e_sharpen:80');
  } else if (preset === 'square') {
    if (set.has('ar_1:1')) {
      set.delete('ar_1:1');
      set.delete('c_pad');
      set.delete('b_auto');
    } else {
      set.add('ar_1:1');
      set.add('c_pad');
      set.add('b_auto');
    }
  }

  const nextTransform = Array.from(set).join(',');
  return nextTransform ? `${parsed.prefix}${nextTransform}/${parsed.rest}` : `${parsed.prefix}${parsed.rest}`;
}

export function hasCloudinaryPreset(url: string, preset: 'enhance' | 'square' | 'sharpen'): boolean {
  const parsed = splitCloudinaryUrl(url);
  if (!parsed) return false;
  if (preset === 'enhance') return parsed.transforms.includes('e_improve');
  if (preset === 'sharpen') return parsed.transforms.some((t) => t.startsWith('e_sharpen'));
  return parsed.transforms.includes('ar_1:1');
}
