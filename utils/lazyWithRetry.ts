import React, { ComponentType, lazy } from 'react';

const RELOAD_STORAGE_KEY = 'wr_chunk_reload_attempted';

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError/i.test(
    msg
  );
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await importer();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(RELOAD_STORAGE_KEY);
        } catch {
          // Ignore storage restrictions
        }
      }
      return mod;
    } catch (error) {
      if (typeof window !== 'undefined' && isChunkLoadError(error)) {
        try {
          const alreadyReloaded = window.sessionStorage.getItem(RELOAD_STORAGE_KEY) === '1';
          if (!alreadyReloaded) {
            window.sessionStorage.setItem(RELOAD_STORAGE_KEY, '1');
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          // Fall through to ErrorBoundary if sessionStorage or reload fails
        }
      }
      throw error;
    }
  });
}

