interface Capture { id?: string; status?: string; amount?: { value?: string; currency_code?: string } }
export interface PayPalCaptureResult { id?: string; status?: string; purchase_units?: Array<{ payments?: { captures?: Capture[] } }> }

/** Check a PayPal response against the immutable amount stored by the server. */
export function validateCapturedPayment(result: PayPalCaptureResult, expected: { orderId: string; currency: string; amount: string }): Capture {
  if (result.id !== expected.orderId || result.status !== 'COMPLETED') throw new Error('Payment was not completed.');
  const captures = (result.purchase_units || []).flatMap(unit => unit.payments?.captures || []);
  if (captures.length !== 1) throw new Error('Unexpected payment capture.');
  const capture = captures[0];
  if (!capture.id || capture.status !== 'COMPLETED' || capture.amount?.currency_code !== expected.currency || !/^\d+\.\d{2}$/.test(capture.amount?.value || '') || capture.amount?.value !== expected.amount) {
    throw new Error('Payment amount could not be verified.');
  }
  return capture;
}
