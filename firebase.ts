import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import { selectFirebaseConfig } from './utils/firebaseConfig';

const app = initializeApp(selectFirebaseConfig(import.meta.env.VITE_FIREBASE_TARGET));

export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
});
