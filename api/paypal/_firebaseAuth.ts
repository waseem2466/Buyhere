import { getPublicFirestoreProjectId } from './_environment.js';

export function getFirebaseWebApiKey(): string {
  if (getPublicFirestoreProjectId() === 'wr-smile-test') {
    return (
      process.env.FIREBASE_TEST_WEB_API_KEY?.trim() ||
      'AIzaSyAsuxzECzv4w9IcQzW6EWk6osqxPde5mu4'
    );
  }
  return (
    process.env.FIREBASE_WEB_API_KEY?.trim() ||
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
    'AIzaSyBnqOaWSAg58FDuB2fP8Cb5zgBI00nHVQI'
  );
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

/** Verify a Firebase Auth ID token via Identity Toolkit without trusting client claims. */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  const token = idToken.trim();
  if (!token) return null;

  const verifyRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(getFirebaseWebApiKey())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ idToken: token }),
    }
  );
  if (!verifyRes.ok) return null;

  const data = (await verifyRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const fbUser = data.users?.[0];
  const uid = fbUser?.localId?.trim() || '';
  const email = fbUser?.email?.trim().toLowerCase() || '';
  if (!uid || !email) return null;

  return {
    uid,
    email,
    emailVerified: fbUser?.emailVerified === true,
  };
}

/** Extract and verify an optional Bearer Firebase user email for associating checkout orders. */
export async function verifyOptionalFirebaseUserEmail(request: Request): Promise<string | undefined> {
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) return undefined;

  try {
    const user = await verifyFirebaseIdToken(idToken);
    return user?.email || undefined;
  } catch {
    return undefined;
  }
}
