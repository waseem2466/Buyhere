import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const resolvedFirebaseTarget =
  process.env.VITE_FIREBASE_TARGET?.trim() ||
  (process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_GIT_COMMIT_REF === 'paypal-sandbox'
    ? 'test'
    : '');

export default defineConfig({
  plugins: [react()],
  ...(resolvedFirebaseTarget
    ? {
        define: {
          'import.meta.env.VITE_FIREBASE_TARGET': JSON.stringify(resolvedFirebaseTarget),
        },
      }
    : {}),
  resolve: {
    extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json']
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime'],
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion': ['motion'],
          'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          'vendor-paypal': ['@paypal/react-paypal-js'],
        },
      },
    },
  },
  server: {
    port: 3000
  }
});