import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-buyhere-rules',
  firestore: { rules: await readFile('firestore.rules', 'utf8') },
});

try {
  await env.clearFirestore();
  const db = env.unauthenticatedContext().firestore();
  const order = { items: [{ title: 'Test', qty: 1 }], total: 1000, customerName: 'Test', customerPhone: '000', shippingAddress: 'Test', status: 'pending', createdAt: '2026-01-01', paymentMethod: 'cod', paymentStatus: 'unpaid' };
  const tracking = { orderId: 'test', phoneHash: 'a'.repeat(64), status: 'pending', total: 1000, itemsSummary: ['Test'], createdAt: '2026-01-01', updatedAt: '2026-01-01', paymentMethod: 'cod', paymentStatus: 'unpaid' };
  await assertSucceeds(setDoc(doc(db, 'orders', 'cod'), order));
  await assertFails(setDoc(doc(db, 'orders', 'paid'), { ...order, status: 'confirmed', paymentMethod: 'paypal', paymentStatus: 'paid' }));
  await assertFails(setDoc(doc(db, 'orders', 'fake-id'), { ...order, paypalCaptureId: 'fake' }));
  await assertFails(setDoc(doc(db, 'orders', 'bad-stock-flag'), { ...order, stockDeducted: 'yes' }));
  await assertSucceeds(setDoc(doc(db, 'orderTracking', 'cod'), tracking));
  await assertFails(setDoc(doc(db, 'orderTracking', 'paid'), { ...tracking, status: 'confirmed', paymentMethod: 'paypal', paymentStatus: 'paid' }));
  await assertFails(setDoc(doc(db, 'orderTracking', 'fake-id'), { ...tracking, paypalCaptureId: 'fake' }));
  const customer = env.authenticatedContext('customer-1', { email: 'customer@example.com' }).firestore();
  const userProfile = { uid: 'customer-1', name: 'Customer', email: 'customer@example.com', role: 'customer' };
  await assertSucceeds(setDoc(doc(customer, 'users', 'customer-1'), userProfile));
  await assertFails(setDoc(doc(customer, 'users', 'customer-1'), { ...userProfile, email: 'admin@wrsmile.com' }));
  await assertFails(setDoc(doc(customer, 'users', 'customer-1'), { ...userProfile, role: 'admin' }));
  const otherCustomer = env.authenticatedContext('customer-2', { email: 'other@example.com' }).firestore();
  await assertFails(setDoc(doc(otherCustomer, 'users', 'customer-2'), { uid: 'customer-2', name: 'Other', email: 'admin@wrsmile.com', role: 'admin' }));
  await assertFails(setDoc(doc(otherCustomer, 'users', 'customer-2'), { uid: 'customer-2', name: 'Other', email: 'other@example.com', role: 'admin' }));
  const unverifiedAdmin = env.authenticatedContext('unverified-admin', { email: 'admin@wrsmile.com', email_verified: false }).firestore();
  await assertFails(setDoc(doc(unverifiedAdmin, 'users', 'unverified-admin'), { uid: 'unverified-admin', name: 'Admin', email: 'admin@wrsmile.com', role: 'admin' }));
  const verifiedAdmin = env.authenticatedContext('verified-admin', { email: 'admin@wrsmile.com', email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(verifiedAdmin, 'users', 'verified-admin'), { uid: 'verified-admin', name: 'Admin', email: 'admin@wrsmile.com', role: 'admin' }));
  console.log('Firestore payment and user role rules checks passed.');
} finally {
  await env.cleanup();
}
