const VIDEO_FILE_EXT_RE = /\.(mp4|webm|mov|m4v|ogg)$/i;

/** Check whether a string is a valid HTTP(S) URL. */
export function isValidVideoUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Extract a 11-character YouTube video ID from watch, youtu.be, shorts, or embed URLs. */
export function extractYouTubeVideoId(raw?: string): string | null {
  if (!isValidVideoUrl(raw)) return null;
  try {
    const parsed = new URL(raw!.trim());
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    let candidate = '';

    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
          candidate = parts[1] || '';
        }
      }
    }

    return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/** Build a privacy-enhanced YouTube embed URL if the source URL points to YouTube. */
export function getYouTubeEmbedUrl(raw?: string): string | null {
  const id = extractYouTubeVideoId(raw);
  return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
}

/** Detect direct browser-playable video URLs (Cloudinary video CDN or standard MP4/WebM/MOV/OGG files). */
export function isDirectVideoFileUrl(raw?: string): boolean {
  if (!isValidVideoUrl(raw)) return false;
  try {
    const parsed = new URL(raw!.trim());
    if (
      parsed.hostname.includes('res.cloudinary.com') &&
      parsed.pathname.includes('/video/upload/')
    ) {
      return true;
    }
    return VIDEO_FILE_EXT_RE.test(parsed.pathname);
  } catch {
    return false;
  }
}

/** Apply Cloudinary f_auto,q_auto video delivery optimization when missing. */
export function optimizeCloudinaryVideoUrl(url: string): string {
  const marker = '/video/upload/';
  if (!url.includes('res.cloudinary.com/') || !url.includes(marker)) return url;
  const idx = url.indexOf(marker);
  const prefix = url.slice(0, idx + marker.length);
  const after = url.slice(idx + marker.length);
  const firstSegment = after.split('/')[0] || '';
  if (firstSegment.includes('f_auto') || firstSegment.includes('q_auto')) {
    return url;
  }
  return `${prefix}f_auto,q_auto/${after}`;
}

/** Verify whether a URL can be safely played in ProductVideoPlayer. */
export function isPlayableProductVideoUrl(raw?: string): boolean {
  return Boolean(getYouTubeEmbedUrl(raw) || isDirectVideoFileUrl(raw));
}
