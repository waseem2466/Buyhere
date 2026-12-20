import React, { useEffect, useState } from 'react';
import { Package, LogOut, MapPin, Settings, ChevronRight, Home as HomeIcon, Plus, Trash2, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { storeService } from '../services/storeService';
import { Order, SavedAddress } from '../types';
import { useNavigate } from 'react-router-dom';
import { CURRENCY_SYMBOL } from '../constants';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';

type Tab = 'orders' | 'addresses' | 'settings';

const Profile: React.FC = () => {
  const { user, logout, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersSource, setOrdersSource] = useState<'live' | 'cache' | 'unavailable'>('live');
  const [ordersRetry, setOrdersRetry] = useState(0);
  const [activeTab, setActiveTab] = useState<Tab>('orders');
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [addressError, setAddressError] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressForm, setAddressForm] = useState({
    label: 'Home',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
  });

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login');
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    let active = true;
    setOrders([]);
    setAddresses([]);
    setAddressError('');
    setLoadingOrders(Boolean(user?.email));
    if (user?.email) {
      storeService.getUserOrdersWithStatus(user.email)
        .then(result => { if (active) { setOrders(result.orders); setOrdersSource(result.source); } })
        .catch(() => { if (active) { setOrders([]); setOrdersSource('unavailable'); } })
        .finally(() => { if (active) setLoadingOrders(false); });
    }
    if (user?.uid) {
      try {
        const saved = localStorage.getItem(`wr_addresses_${user.uid}`);
        const parsed: unknown = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed)) setAddresses(parsed.filter((item): item is SavedAddress =>
          item && typeof item.id === 'string' && typeof item.address === 'string' && typeof item.city === 'string'
        ));
      } catch {
        setAddressError('Saved addresses could not be read on this device.');
      }
    }
    return () => { active = false; };
  }, [user?.uid, user?.email, ordersRetry]);

  const persistAddresses = (next: SavedAddress[]): boolean => {
    if (!user?.uid) return false;
    try {
      localStorage.setItem(`wr_addresses_${user.uid}`, JSON.stringify(next));
      setAddresses(next);
      setAddressError('');
      return true;
    } catch {
      setAddressError('Your address could not be saved on this device. Check your browser storage settings and try again.');
      return false;
    }
  };

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const newAddr: SavedAddress = {
      id: 'addr_' + Date.now(),
      label: addressForm.label.trim() || 'Home',
      phone: addressForm.phone.trim(),
      address: addressForm.address.trim(),
      city: addressForm.city.trim(),
      postalCode: addressForm.postalCode.trim() || undefined,
      isDefault: addresses.length === 0,
    };
    if (!persistAddresses([...addresses, newAddr])) return;
    setAddressForm({ label: 'Home', phone: '', address: '', city: '', postalCode: '' });
    setShowAddressForm(false);
  };

  const handleSetDefaultAddress = (id: string) => {
    persistAddresses(addresses.map(a => ({ ...a, isDefault: a.id === id })));
  };

  const handleDeleteAddress = (id: string) => {
    const remaining = addresses.filter(a => a.id !== id);
    if (remaining.length > 0 && !remaining.some(a => a.isDefault)) {
      remaining[0].isDefault = true;
    }
    persistAddresses(remaining);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  if (!user) return null;

  return (
    <div className="py-28 px-4 md:px-6 max-w-7xl mx-auto min-h-screen">
      <div className="grid lg:grid-cols-12 gap-10">
        
        {/* Sidebar Navigation */}
        <div className="lg:col-span-3">
          <div className="sticky top-28">
            <div className="flex items-center gap-4 mb-8 p-4 bg-white/50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-gray-800">
               <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-xl flex items-center justify-center text-white shadow-lg text-lg font-bold">
                  {user.name.charAt(0).toUpperCase()}
               </div>
               <div className="overflow-hidden">
                  <h3 className="font-bold text-gray-900 dark:text-white truncate text-sm">{user.name}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
               </div>
            </div>

            <nav className="space-y-1.5 p-2 rounded-2xl bg-white/50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 backdrop-blur-xl">
              {([
                { id: 'orders', label: 'Your Orders', Icon: Package },
                { id: 'addresses', label: 'Addresses', Icon: MapPin },
                { id: 'settings', label: 'Settings', Icon: Settings },
              ] as const).map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`relative w-full flex items-center justify-between p-3.5 rounded-xl transition-colors font-semibold text-sm cursor-pointer ${
                      isActive
                        ? 'text-white'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/5'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="profile-tab-pill"
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 shadow-md shadow-violet-500/20"
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-3">
                      <Icon size={18} />
                      <span>{label}</span>
                    </div>
                    {isActive && <ChevronRight size={16} className="relative z-10" />}
                  </button>
                );
              })}
            </nav>

            <div className="mt-8 pt-8 border-t border-gray-200/50 dark:border-gray-700/50">
               <button 
                 onClick={handleLogout}
                 className="w-full flex items-center gap-3 p-3 rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors font-medium text-sm"
               >
                 <LogOut size={18} />
                 Sign Out
               </button>
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="lg:col-span-9">
          {activeTab === 'orders' && (
             <div className="space-y-6 animate-fade-in-up">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Order History</h2>
                
                {!loadingOrders && ordersSource === 'cache' && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Showing saved order history. Statuses may have changed. <button type="button" onClick={() => setOrdersRetry(n => n + 1)} className="font-bold underline">Try again</button></p>}
                {loadingOrders ? (
                  <div className="space-y-4">
                    {[1, 2].map(i => <div key={i} className="h-40 glass-card rounded-2xl animate-pulse"></div>)}
                  </div>
                ) : ordersSource === 'unavailable' ? (
                  <div role="alert" className="glass-panel p-10 rounded-3xl text-center text-gray-700 dark:text-gray-200">
                    <p className="font-semibold">We couldn't load your order history.</p>
                    <p className="mt-2 text-sm">Please check your connection and try again.</p>
                    <button type="button" onClick={() => setOrdersRetry(n => n + 1)} className="mt-4 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white">Try again</button>
                  </div>
                ) : orders.length === 0 ? (
                  <div className="glass-panel p-16 rounded-3xl text-center text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-700">
                    <Package size={48} className="mx-auto mb-4 opacity-20" />
                    <p className="text-lg font-medium text-gray-900 dark:text-white">No orders yet</p>
                    <p className="mb-8 text-sm">Looks like you haven't bought anything yet.</p>
                    <button 
                      onClick={() => navigate('/shop')}
                      className="px-8 py-3 bg-indigo-600 text-white rounded-xl shadow-lg hover:bg-indigo-700 transition-colors font-bold text-sm"
                    >
                      Start Shopping
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {orders.map(order => (
                      <div key={order.id} className="bg-white/70 dark:bg-white/5 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700/50 shadow-sm hover:shadow-md transition-all">
                         {/* Order Header */}
                         <div className="bg-gray-50/80 dark:bg-black/20 p-5 flex flex-wrap gap-6 justify-between items-center border-b border-gray-100 dark:border-gray-700/50">
                            <div className="flex flex-wrap gap-8 text-sm">
                               <div>
                                  <p className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wide mb-1">Date Placed</p>
                                  <p className="font-semibold text-gray-900 dark:text-white">{new Date(order.createdAt).toLocaleDateString()}</p>
                               </div>
                               <div>
                                  <p className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wide mb-1">Total Amount</p>
                                  <p className="font-semibold text-gray-900 dark:text-white">{CURRENCY_SYMBOL} {order.total.toLocaleString()}</p>
                               </div>
                            </div>
                            <div className="text-right">
                               <p className="text-xs text-gray-400 font-mono mb-1">#{order.id}</p>
                               <div className="flex items-center justify-end gap-1.5">
                                 {order.paymentMethod === 'paypal' && (
                                   <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                                     PayPal Paid
                                   </span>
                                 )}
                                 <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold capitalize ${
                                   order.status === 'delivered' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' :
                                   order.status === 'shipped' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
                                   'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                 }`}>
                                   {order.status}
                                 </span>
                               </div>
                            </div>
                         </div>

                         {/* Order Items */}
                         <div className="p-5 space-y-4">
                           {order.items.map((item, idx) => (
                             <div key={idx} className="flex gap-4 items-center">
                                <div className="w-16 h-16 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden flex-shrink-0 border border-gray-200 dark:border-gray-700">
                                  <img src={optimizeCloudinaryUrl(item.images[0], { width: 160 })} alt={item.title} className="w-full h-full object-cover" />
                                </div>
                                <div className="flex-1">
                                  <h4 className="font-bold text-gray-900 dark:text-white text-sm">{item.title}</h4>
                                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{item.category}</p>
                                  <div className="flex items-center gap-2 text-sm">
                                     <span className="text-gray-500">Qty: {item.qty}</span>
                                     <span className="text-gray-300">|</span>
                                     <span className="font-bold text-indigo-600 dark:text-indigo-400">{CURRENCY_SYMBOL} {item.price_retail.toLocaleString()}</span>
                                  </div>
                                </div>
                                <button 
                                  onClick={() => navigate(`/product/${item.slug}`)}
                                  className="hidden sm:block px-4 py-2 bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg text-sm font-medium text-indigo-600 dark:text-indigo-400 transition-colors"
                                >
                                  Buy Again
                                </button>
                             </div>
                           ))}
                         </div>
                      </div>
                    ))}
                  </div>
                )}
             </div>
          )}

          {activeTab === 'addresses' && (
             <div className="animate-slide-in-right space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Saved Addresses</h2>
                  <button
                    type="button"
                    onClick={() => setShowAddressForm(!showAddressForm)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors flex items-center gap-1.5"
                  >
                    <Plus size={16} /> {showAddressForm ? 'Cancel' : 'Add Address'}
                  </button>
                </div>

                <p className="text-sm text-gray-600 dark:text-gray-300">Addresses are saved in this browser on this device and can be used to fill checkout details.</p>
                {addressError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{addressError}</p>}
                {showAddressForm && (
                  <form onSubmit={handleAddAddress} className="glass-panel p-6 rounded-2xl space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5" htmlFor="address-label">Label</label>
                        <input
                          required
                          type="text"
                          id="address-label"
                          autoComplete="off"
                          value={addressForm.label}
                          onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                          placeholder="Home / Office"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white/60 dark:bg-white/10 dark:text-white border border-gray-200 dark:border-white/10 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5" htmlFor="address-phone">Phone</label>
                        <input
                          required
                          type="tel"
                          id="address-phone"
                          autoComplete="tel"
                          value={addressForm.phone}
                          onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                          placeholder="071 933 6848"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white/60 dark:bg-white/10 dark:text-white border border-gray-200 dark:border-white/10 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5" htmlFor="address-address">Street Address</label>
                      <input
                        required
                        type="text"
                        id="address-address"
                          autoComplete="street-address"
                          value={addressForm.address}
                        onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })}
                        placeholder="No. 12, Main Street"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/60 dark:bg-white/10 dark:text-white border border-gray-200 dark:border-white/10 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5" htmlFor="address-city">City</label>
                        <input
                          required
                          type="text"
                          id="address-city"
                          autoComplete="address-level2"
                          value={addressForm.city}
                          onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                          placeholder="Colombo"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white/60 dark:bg-white/10 dark:text-white border border-gray-200 dark:border-white/10 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5" htmlFor="address-postalCode">Postal Code (optional)</label>
                        <input
                          type="text"
                          id="address-postalCode"
                          autoComplete="postal-code"
                          value={addressForm.postalCode}
                          onChange={(e) => setAddressForm({ ...addressForm, postalCode: e.target.value })}
                          placeholder="10000"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white/60 dark:bg-white/10 dark:text-white border border-gray-200 dark:border-white/10 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                    <button type="submit" className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition-colors">
                      Save Address
                    </button>
                  </form>
                )}

                <div className="grid md:grid-cols-2 gap-6">
                  {addresses.map((addr) => (
                    <div key={addr.id} className="bg-white/60 dark:bg-white/5 p-6 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 relative shadow-sm">
                      {addr.isDefault && (
                        <div className="absolute top-4 right-4">
                          <span className="bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold px-2 py-1 rounded">Default</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 mb-3 text-gray-900 dark:text-white font-bold">
                        <HomeIcon size={18} className="text-indigo-500" /> {addr.label}
                      </div>
                      <div className="space-y-1 text-sm text-gray-600 dark:text-gray-300">
                        <p className="font-medium text-gray-900 dark:text-white">{user.name}</p>
                        <p>{addr.address}</p>
                        <p>{addr.city}{addr.postalCode ? `, ${addr.postalCode}` : ''}</p>
                        <p>{addr.phone}</p>
                      </div>
                      <div className="mt-5 flex gap-4 text-xs font-semibold">
                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                          >
                            <Check size={14} /> Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="text-red-500 hover:underline flex items-center gap-1"
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </div>
                  ))}

                  {!showAddressForm && (
                    <button
                      type="button"
                      onClick={() => setShowAddressForm(true)}
                      className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-2xl p-6 flex flex-col items-center justify-center text-gray-400 hover:border-indigo-500 hover:text-indigo-500 transition-all min-h-[180px] bg-gray-50/50 dark:bg-white/5"
                    >
                      <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-3">
                        <Plus size={24} />
                      </div>
                      <span className="font-bold text-sm">Add New Address</span>
                    </button>
                  )}
                </div>
             </div>
          )}

          {activeTab === 'settings' && (
             <div className="animate-slide-in-right space-y-6">
                <div className="glass-panel p-8 rounded-3xl">
                   <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">Profile Settings</h2>
                   <div className="space-y-6 max-w-xl">
                      <div>
                         <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2">Full Name</label>
                         <input 
                           type="text" 
                           value={user.name} 
                           readOnly
                           className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-700 text-gray-500 cursor-not-allowed text-sm"
                         />
                         <p className="text-xs text-gray-400 mt-2">Name managed via Authentication Provider</p>
                      </div>
                      <div>
                         <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2">Email Address</label>
                         <input 
                           type="email" 
                           value={user.email} 
                           readOnly
                           className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-700 text-gray-500 cursor-not-allowed text-sm"
                         />
                      </div>
                      <div className="pt-4">
                         <button className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-lg opacity-50 cursor-not-allowed text-sm">
                           Save Changes
                         </button>
                      </div>
                   </div>
                </div>
             </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Profile;