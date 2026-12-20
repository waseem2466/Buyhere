import { describe, expect, it } from 'vitest';
import { validateCapturedPayment } from '../api/paypal/_captureValidation';

const expected = { orderId: 'ORDER123', currency: 'USD', amount: '10.00' };
const result = { id: 'ORDER123', status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAPTURE123', status: 'COMPLETED', amount: { currency_code: 'USD', value: '10.00' } }] } }] };
describe('payment capture validation', () => {
  it('accepts only a completed capture for the expected order and amount', () => {
    expect(validateCapturedPayment(result, expected).id).toBe('CAPTURE123');
    expect(() => validateCapturedPayment(result, { ...expected, amount: '11.00' })).toThrow();
    expect(() => validateCapturedPayment(result, { ...expected, orderId: 'OTHER' })).toThrow();
    expect(() => validateCapturedPayment(result, { ...expected, currency: 'LKR' })).toThrow();
  });
});
