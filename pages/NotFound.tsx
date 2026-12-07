import React from 'react';
import { Link } from 'react-router-dom';
import { Home, ShoppingBag } from 'lucide-react';

const NotFound: React.FC = () => {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-6 py-24">
      <div className="glass-panel p-10 rounded-3xl text-center max-w-md w-full space-y-6">
        <p className="text-6xl font-black text-gradient">404</p>
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Page Not Found</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">
            The page you're looking for doesn't exist or has moved.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/"
            className="flex-1 py-3 px-5 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-sm flex items-center justify-center gap-2"
          >
            <Home size={16} /> Home
          </Link>
          <Link
            to="/shop"
            className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <ShoppingBag size={16} /> Browse Shop
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
