import { createHash } from 'node:crypto';
import { metric } from '@vercel/functions';
import {
  checkRateLimit,
  safeFetchExternal,
  verifyAdminFirebaseToken,
} from './_security.js';

interface UploadImageBody {
  imageUrl?: string;
  dataUrl?: string;
  removeBackground?: boolean;
  squarePad?: boolean;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function buildCloudinaryOptimizedUrl(secureUrl: string, opts: { squarePad?: boolean; bgRemoved?: boolean }): string {
  const marker = '/image/upload/';
  const idx = secureUrl.indexOf(marker);
  if (idx < 0) return secureUrl;
  const prefix = secureUrl.slice(0, idx + marker.length);
  const rest = secureUrl.slice(idx + marker.length);
  const tokens = ['f_auto', 'q_auto:good'];
  if (opts.bgRemoved) tokens.push('e_background_removal');
  if (opts.squarePad) tokens.push('ar_1:1', 'c_pad', 'b_white');
  tokens.push('w_1200');
  return `${prefix}${tokens.join(',')}/${rest}`;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();

  try {
    const authResult = await verifyAdminFirebaseToken(request);
    if (!authResult.ok) {
      metric('importer.upload_image', 1, { outcome: 'unauthorized' });
      return Response.json({ error: authResult.error }, { status: authResult.status });
    }

    const rate = checkRateLimit(`importer-upload:${authResult.uid}`, 40, 60_000);
    if (!rate.allowed) {
      metric('importer.upload_image', 1, { outcome: 'rate_limited' });
      return Response.json(
        { error: `Image upload rate limit reached. Retry in ${rate.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
    if (!cloudName || !apiKey || !apiSecret) {
      metric('importer.upload_image', 1, { outcome: 'unconfigured' });
      return Response.json(
        { error: 'Cloudinary storage environment variables are not configured on the server.' },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as UploadImageBody;
    const removeBackground = Boolean(body?.removeBackground);
    const squarePad = Boolean(body?.squarePad);
    let imageBuffer: Buffer;
    let mimeType = 'image/jpeg';

    if (body?.dataUrl) {
      const dataMatch = body.dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!dataMatch) {
        return Response.json({ error: 'Invalid cropped image format. Use PNG, JPEG, or WebP.' }, { status: 400 });
      }
      mimeType = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
      imageBuffer = Buffer.from(dataMatch[2], 'base64');
      if (imageBuffer.byteLength > MAX_IMAGE_BYTES) {
        return Response.json({ error: 'Cropped image exceeds 8 MB upload limit.' }, { status: 400 });
      }
    } else if (body?.imageUrl) {
      const downloaded = await safeFetchExternal(body.imageUrl, {
        timeoutMs: 12000,
        maxBytes: MAX_IMAGE_BYTES,
        accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
      });
      if (downloaded.status >= 400) {
        return Response.json(
          { error: `Source image host denied access (HTTP ${downloaded.status}). Please download and upload manually.` },
          { status: 422 }
        );
      }
      const rawContentType = (downloaded.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!rawContentType.startsWith('image/') || rawContentType === 'image/svg+xml') {
        return Response.json(
          { error: `Target URL did not return a raster product image (${rawContentType || 'unknown'}).` },
          { status: 422 }
        );
      }
      mimeType = rawContentType;
      imageBuffer = downloaded.buffer;
    } else {
      return Response.json({ error: 'Provide either an external imageUrl or a cropped dataUrl.' }, { status: 400 });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'wr-smile-supplies/products';
    const transformation = 'c_limit,w_1600,h_1600,q_auto:good';
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}&transformation=${transformation}${apiSecret}`;
    const signature = createHash('sha1').update(paramsToSign).digest('hex');

    const ext = mimeType.split('/')[1] || 'jpg';
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(imageBuffer)], { type: mimeType }), `imported.${ext}`);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('transformation', transformation);
    formData.append('signature', signature);

    const upRes = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: 'POST',
      signal: AbortSignal.timeout(20000),
      body: formData,
    });

    const upData = (await upRes.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      width?: number;
      height?: number;
      error?: { message?: string };
    };

    if (!upRes.ok || !upData.secure_url) {
      metric('importer.upload_image', 1, { outcome: 'cloudinary_error' });
      return Response.json(
        { error: upData.error?.message || 'Failed to save imported image to Cloudinary storage.' },
        { status: 502 }
      );
    }

    const optimizedUrl = buildCloudinaryOptimizedUrl(upData.secure_url, {
      squarePad,
      bgRemoved: removeBackground,
    });

    metric('importer.upload_image', 1, { outcome: 'success' });
    return Response.json({
      url: optimizedUrl,
      secureUrl: upData.secure_url,
      publicId: upData.public_id || '',
      width: upData.width || null,
      height: upData.height || null,
    });
  } catch (error) {
    console.error('Importer upload-image error:', error);
    metric('importer.upload_image', 1, { outcome: 'error' });
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unable to import product image.' },
      { status: 500 }
    );
  } finally {
    metric('importer.upload_image.duration_ms', performance.now() - startedAt);
  }
}
