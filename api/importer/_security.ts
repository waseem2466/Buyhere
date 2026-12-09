import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const ALLOWED_ADMIN_EMAILS = new Set([
  'admin@wrsmile.com',
  'waseemkhan2466@gmail.com',
]);

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'wr-web-fec66';

const FIREBASE_WEB_API_KEY =
  process.env.FIREBASE_WEB_API_KEY?.trim() ||
  process.env.VITE_FIREBASE_API_KEY?.trim() ||
  'AIzaSyBnqOaWSAg58FDuB2fP8Cb5zgBI00nHVQI';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

const rateLimitStore = new Map<string, number[]>();

export function clearRateLimitsForTesting(): void {
  rateLimitStore.clear();
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (rateLimitStore.get(key) || []).filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(key, recent);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  rateLimitStore.set(key, recent);

  if (rateLimitStore.size > 500) {
    for (const [entryKey, timestamps] of rateLimitStore.entries()) {
      if (timestamps.every((ts) => ts <= cutoff)) {
        rateLimitStore.delete(entryKey);
      }
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

function normalizeIpLiteral(rawIp: string): string {
  const unwrapped = rawIp.trim().replace(/^\[|\]$/g, '');
  const zoneIdx = unwrapped.indexOf('%');
  return (zoneIdx >= 0 ? unwrapped.slice(0, zoneIdx) : unwrapped).toLowerCase();
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = normalizeIpLiteral(rawIp);
  const version = isIP(ip);
  if (version === 0) return true;

  if (version === 4) {
    const parts = ip.split('.').map((part) => Number(part));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8 ("this network")
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true; // reserved/TEST-NET
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a >= 224) return true; // multicast & reserved 240.0.0.0/4
    return false;
  }

  // IPv6 checks
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mappedV4 = ip.slice('::ffff:'.length);
    if (isIP(mappedV4) === 4) return isBlockedIpAddress(mappedV4);
    // Hex-encoded IPv4-mapped (e.g. ::ffff:7f00:1)
    const hexParts = mappedV4.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIpAddress(v4);
      }
    }
    return true;
  }
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local address fc00::/7
  if (/^fe[89ab][0-9a-f]/i.test(ip) || ip.startsWith('fe80:')) return true; // Link-local fe80::/10
  if (ip.startsWith('ff')) return true; // Multicast ff00::/8
  return false;
}

export function validateUrlSyntax(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Please enter a valid HTTP or HTTPS product URL.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Malformed URL. Include https:// at the beginning of the product link.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Only standard web ports (80 / 443) are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.localdomain')
  ) {
    throw new Error('Access to localhost or internal network hostnames is blocked.');
  }

  const normalizedLiteral = normalizeIpLiteral(host);
  if (isIP(normalizedLiteral) !== 0 && isBlockedIpAddress(normalizedLiteral)) {
    throw new Error('Access to private, loopback, or reserved IP addresses is blocked.');
  }

  return parsed;
}

export async function assertSafeExternalUrl(
  rawUrl: string,
  dnsLookupFn: (hostname: string) => Promise<Array<{ address: string }>> = (h) =>
    lookup(h, { all: true })
): Promise<URL> {
  const parsed = validateUrlSyntax(rawUrl);
  const normalizedLiteral = normalizeIpLiteral(parsed.hostname);

  if (isIP(normalizedLiteral) !== 0) {
    if (isBlockedIpAddress(normalizedLiteral)) {
      throw new Error('Private or reserved IP targets are blocked.');
    }
    return parsed;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dnsLookupFn(parsed.hostname);
  } catch {
    throw new Error(`Could not resolve domain "${parsed.hostname}". Please verify the website URL.`);
  }

  if (!records || records.length === 0) {
    throw new Error(`Domain "${parsed.hostname}" did not resolve to any public address.`);
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error(`Domain "${parsed.hostname}" resolved to a restricted network address and was blocked.`);
    }
  }

  return parsed;
}

async function readResponseWithLimit(response: Response, maxBytes: number): Promise<Buffer> {
  if (!response.body) {
    const arr = await response.arrayBuffer();
    const buf = Buffer.from(arr);
    if (buf.byteLength > maxBytes) {
      throw new Error('Target page exceeded the maximum download size limit.');
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('Target resource exceeded maximum allowed response size.');
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  accept?: string;
  dnsLookupFn?: (hostname: string) => Promise<Array<{ address: string }>>;
}

export async function safeFetchExternal(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<{ finalUrl: string; status: number; headers: Headers; buffer: Buffer }> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxBytes = options.maxBytes ?? 4 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 4;
  const accept =
    options.accept ??
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8';

  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl, options.dnsLookupFn);
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: accept,
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`Website returned redirect (${res.status}) without destination.`);
      }
      if (hop === maxRedirects) {
        throw new Error('Too many redirects while loading product URL.');
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    const buffer = await readResponseWithLimit(res, maxBytes);
    return {
      finalUrl: safeUrl.toString(),
      status: res.status,
      headers: res.headers,
      buffer,
    };
  }

  throw new Error('Failed to fetch external product URL.');
}

export async function verifyAdminFirebaseToken(
  request: Request
): Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }> {
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();

  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'Admin authentication required. Please sign in to the Admin Control Center.',
    };
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Your admin session expired. Please sign in again.',
      };
    }

    const data = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const fbUser = data.users?.[0];
    const uid = fbUser?.localId?.trim() || '';
    const email = fbUser?.email?.trim().toLowerCase() || '';

    if (!uid || !email) {
      return { ok: false, status: 401, error: 'Invalid Firebase user token.' };
    }

    if (ALLOWED_ADMIN_EMAILS.has(email)) {
      return { ok: true, email, uid };
    }

    // Fallback: verify `/admins/{uid}` allowlist in Firestore REST
    const adminDocRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/admins/${encodeURIComponent(uid)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (adminDocRes.ok) {
      return { ok: true, email, uid };
    }

    return {
      ok: false,
      status: 403,
      error: 'Access denied: Admin privileges are required for product importing.',
    };
  } catch (error) {
    console.error('Admin token verification error:', error);
    return {
      ok: false,
      status: 500,
      error: 'Unable to verify admin credentials right now.',
    };
  }
}
