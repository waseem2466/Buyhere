import { describe, expect, it } from 'vitest';
import { selectFirebaseConfig } from '../utils/firebaseConfig';

describe('Firebase project selection', () => {
  it('uses the isolated project when the test target is selected', () => {
    expect(selectFirebaseConfig('test').projectId).toBe('wr-smile-test');
  });

  it('preserves production configuration when no test target is set', () => {
    expect(selectFirebaseConfig(undefined).projectId).toBe('wr-web-fec66');
  });

  it('rejects invalid targets', () => {
    expect(() => selectFirebaseConfig('testing')).toThrow('Invalid Firebase target');
  });
});
