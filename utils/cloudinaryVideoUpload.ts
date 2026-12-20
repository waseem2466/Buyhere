import { optimizeCloudinaryVideoUrl } from './video';

const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB Free-Plan friendly cap

/** Sign and upload a browser-selected video file directly to Cloudinary video CDN. */
export async function uploadProductVideoToCloudinary(
  file: File,
  getAuthHeaders: () => Promise<Record<string, string>>
): Promise<string> {
  if (!file.type.startsWith('video/')) {
    throw new Error('Please choose a valid video file (MP4, WebM, or MOV).');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(`"${file.name}" exceeds the 50 MB video upload limit.`);
  }

  const headers = await getAuthHeaders();
  const signRes = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ folder: 'videos', resourceType: 'video' }),
  });
  const sig = (await signRes.json().catch(() => ({}))) as {
    cloudName?: string;
    apiKey?: string;
    timestamp?: number;
    signature?: string;
    folder?: string;
    error?: string;
  };
  if (!signRes.ok || !sig.signature || !sig.cloudName || !sig.apiKey) {
    throw new Error(sig.error || 'Cloudinary video upload signature failed.');
  }

  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  if (sig.folder) form.append('folder', sig.folder);

  const upRes = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/video/upload`, {
    method: 'POST',
    body: form,
  });
  const upData = (await upRes.json().catch(() => ({}))) as {
    secure_url?: string;
    error?: { message?: string };
  };
  if (!upRes.ok || !upData.secure_url) {
    throw new Error(upData.error?.message || `Failed to upload "${file.name}".`);
  }

  return optimizeCloudinaryVideoUrl(upData.secure_url);
}
