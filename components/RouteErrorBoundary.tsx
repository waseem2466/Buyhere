import React from 'react';
import { RefreshCw, Home } from 'lucide-react';
import { isChunkLoadError } from '../utils/lazyWithRetry';

interface RouteErrorBoundaryProps {
  children: React.ReactNode;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
  isStaleChunk: boolean;
}

class RouteErrorBoundary extends React.Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  constructor(props: RouteErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, isStaleChunk: false };
  }

  static getDerivedStateFromError(error: unknown): RouteErrorBoundaryState {
    return {
      hasError: true,
      isStaleChunk: isChunkLoadError(error),
    };
  }

  componentDidCatch(error: unknown) {
    console.error('RouteErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[70vh] flex items-center justify-center px-6 py-16">
          <div className="glass-panel max-w-md w-full rounded-3xl p-8 text-center space-y-5">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
              {this.state.isStaleChunk ? 'New Store Update Available' : 'Something Went Wrong'}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
              {this.state.isStaleChunk
                ? 'We just updated WR Smile & Supplies. Tap Refresh below to load the latest version cleanly.'
                : 'Unable to display this view right now. Please refresh the page or return home.'}
            </p>
            <div className="flex flex-wrap gap-3 justify-center pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg hover:opacity-95 transition-opacity"
              >
                <RefreshCw size={15} /> Refresh Page
              </button>
              <a
                href="/"
                className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-white/15 bg-white/70 dark:bg-white/5 text-gray-800 dark:text-gray-100 font-semibold text-sm inline-flex items-center gap-2 hover:bg-white dark:hover:bg-white/10 transition-colors"
              >
                <Home size={15} /> Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default RouteErrorBoundary;

