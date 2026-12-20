import { createHash } from 'crypto';
import { metric } from '@vercel/functions';
import { verifyAdminFirebaseToken } from '../importer/_security.js';

interface SignRequestBody {
  folder?: string;
  resourceType?: 'image' | 'video';
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();

  try {
    const admin = await verifyAdminFirebaseToken(request);
    if (!admin.ok) return Response.json({ error: admin.error }, { status: admin.status });
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    const missingVars: string[] = [];
    if (!cloudName) missingVars.push('CLOUDINARY_CLOUD_NAME');
    if (!apiKey) missingVars.push('CLOUDINARY_API_KEY');
    if (!apiSecret) missingVars.push('CLOUDINARY_API_SECRET');

    if (missingVars.length > 0) {
      metric('cloudinary.sign_requested', 1, { outcome: 'unconfigured' });
      return Response.json(
        {
          error: `Cloudinary setup incomplete. Missing environment variable(s): ${missingVars.join(', ')}`,
          missingVars,
        },
        { status: 503 }
      );
    }

    let body: SignRequestBody = {};
    try {
      body = (await request.json()) as SignRequestBody;
    } catch {
      body = {};
    }

    const resourceType = body.resourceType === 'video' ? 'video' : 'image';
    const safeSubfolder =
      resourceType === 'video'
        ? 'videos'
        : body.folder === 'categories'
          ? 'categories'
          : 'products';
    const folder = `wr-smile-supplies/${safeSubfolder}`;
    const timestamp = Math.floor(Date.now() / 1000);
    // Free-plan friendly incoming cap: keeps storage lean without consuming paid add-ons
    const transformation = resourceType === 'video' ? '' : 'c_limit,w_1600,h_1600,q_auto:good';

    // Cloudinary requires alphabetical parameter order before appending api_secret
    const paramsToSign = transformation
      ? `folder=${folder}&timestamp=${timestamp}&transformation=${transformation}${apiSecret}`
      : `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(paramsToSign).digest('hex');

    metric('cloudinary.sign_requested', 1, { outcome: 'success', resourceType });
    return Response.json({
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      resourceType,
      ...(transformation ? { transformation } : {}),
    });
  } catch (error) {
    console.error('Cloudinary sign error:', error);
    metric('cloudinary.sign_requested', 1, { outcome: 'error' });
    const message = error instanceof Error ? error.message : 'Unable to generate upload signature.';
    return Response.json({ error: message }, { status: 500 });
  } finally {
    metric('cloudinary.sign.duration_ms', performance.now() - startedAt);
  }
}
