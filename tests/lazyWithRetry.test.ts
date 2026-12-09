import { describe, expect, it } from 'vitest';
import { isChunkLoadError } from '../utils/lazyWithRetry';

describe('lazyWithRetry chunk error detection', () => {
  it('recognizes dynamic import and chunk load errors cleanly', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/Checkout-abc.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 12 failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Network timeout'))).toBe(false);
  });
});

