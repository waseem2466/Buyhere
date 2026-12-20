import productionConfig from '../firebase-applet-config.json';
import testConfig from '../firebase-test-config.json';

/** Select the test project only when explicitly configured for the sandbox build. */
export function selectFirebaseConfig(target: string | undefined) {
  if (!target || target === 'production') return productionConfig;
  if (target === 'test') return testConfig;
  throw new Error('Invalid Firebase target configuration.');
}
