import React, { useState } from 'react';
import {
  User,
  LogOut,
  MapPin,
  Package,
  Heart,
  Stethoscope,
  CalendarDays,
  CheckCircle2,
  AlertCircle,
  Moon,
  Sun,
  Trash2,
  Download,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatINR } from '../data/catalog';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ProductCard } from '../components/ProductCard';
import { isDefaultAdminEmail } from '../lib/firebase';

export const ProfilePage: React.FC = () => {
  const {
    user,
    isEmailVerified,
    isAdmin,
    openAuthModal,
    logout,
    resendVerificationEmail,
    refreshUserAuth,
    sendPasswordReset,
    updateUserDisplayProfile,
    addresses,
    addAddress,
    deleteAddress,
    orders,
    cancelOrder,
    wishlist,
    products,
    scans,
    carePlants,
    theme,
    toggleTheme,
    navigate,
  } = useApp();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [section, setSection] = useState<'orders' | 'wishlist' | 'addresses' | 'settings'>('orders');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [photoURL, setPhotoURL] = useState(user?.photoURL || '');
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('Bengaluru');
  const [addrState, setAddrState] = useState('Karnataka');
  const [addrPin, setAddrPin] = useState('560001');

  const wishlistProducts = wishlist
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserDisplayProfile(displayName || user?.displayName || 'Plant Lover', photoURL);
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await addAddress({
      label: addrLabel,
      fullName: addrName,
      phone: addrPhone,
      street: addrStreet,
      city: addrCity,
      state: addrState,
      postalCode: addrPin,
      isDefault: addresses.length === 0,
    });
    setAddrName('');
    setAddrPhone('');
    setAddrStreet('');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-8">
      {/* Header Card */}
      <section className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'User'}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-2xl object-cover border border-[#D9E5D6]"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2F7F1] dark:bg-[#1E2B23] text-[#174E38] dark:text-[#86C493]">
              <User className="h-7 w-7" />
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
              {user ? user.displayName || 'Plant Lover' : 'Guest Gardener'}
            </h1>
            <p className="text-sm text-[#5B685C] dark:text-[#98A89C]">
              {user ? user.email : 'Sign in to sync orders, scans, and plant schedules.'}
            </p>
            {user && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs">
                {isEmailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[#174E38] dark:text-[#86C493]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified account
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Email not verified
                    <button type="button" onClick={resendVerificationEmail} className="underline">
                      Resend
                    </button>
                    <button type="button" onClick={refreshUserAuth} className="underline">
                      Refresh
                    </button>
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(isAdmin || isDefaultAdminEmail(user?.email)) && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#174E38] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#113C2B]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3.5 py-2 text-xs font-medium"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#174E38] px-3.5 py-2 text-xs font-medium text-[#174E38] dark:text-[#86C493]"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          )}

          {user ? (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3.5 py-2 text-xs font-medium text-rose-600"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Sign In / Register
            </button>
          )}
        </div>
      </section>

      {/* Quick shortcut tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => navigate('doctor')}
          className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4 text-left hover:border-[#174E38] transition-colors"
        >
          <Stethoscope className="h-5 w-5 text-[#174E38] dark:text-[#86C493]" />
          <p className="mt-2 text-sm font-semibold">Saved Scans</p>
          <p className="text-xs text-[#6B776C] tabular-nums">{scans.length} saved</p>
        </button>
        <button
          type="button"
          onClick={() => navigate('care')}
          className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4 text-left hover:border-[#174E38] transition-colors"
        >
          <CalendarDays className="h-5 w-5 text-[#174E38] dark:text-[#86C493]" />
          <p className="mt-2 text-sm font-semibold">My Plants</p>
          <p className="text-xs text-[#6B776C] tabular-nums">{carePlants.length} tracked</p>
        </button>
        <button
          type="button"
          onClick={() => setSection('orders')}
          className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4 text-left hover:border-[#174E38] transition-colors"
        >
          <Package className="h-5 w-5 text-[#174E38] dark:text-[#86C493]" />
          <p className="mt-2 text-sm font-semibold">Orders</p>
          <p className="text-xs text-[#6B776C] tabular-nums">{orders.length} orders</p>
        </button>
        <button
          type="button"
          onClick={() => setSection('wishlist')}
          className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4 text-left hover:border-[#174E38] transition-colors"
        >
          <Heart className="h-5 w-5 text-[#174E38] dark:text-[#86C493]" />
          <p className="mt-2 text-sm font-semibold">Wishlist</p>
          <p className="text-xs text-[#6B776C] tabular-nums">{wishlist.length} saved</p>
        </button>
      </section>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#E3ECE1] dark:border-[#233028] overflow-x-auto no-scrollbar">
        {[
          { id: 'orders', label: 'Orders' },
          { id: 'wishlist', label: 'Wishlist' },
          { id: 'addresses', label: 'Addresses' },
          { id: 'settings', label: 'Account Settings' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id as typeof section)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              section === t.id
                ? 'border-[#174E38] text-[#174E38] dark:text-[#86C493]'
                : 'border-transparent text-[#617062] hover:text-[#242824] dark:hover:text-[#EDF3EE]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {section === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] p-10 text-center text-sm text-[#617062]">
              No orders placed yet.
            </div>
          ) : (
            orders.map((ord) => (
              <article
                key={ord.id}
                className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="font-semibold tabular-nums">Order #{ord.orderNumber}</span>
                    <span className="mx-2 text-[#7C897D]">·</span>
                    <span className="text-xs text-[#617062]">{ord.createdAt.slice(0, 10)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium capitalize text-[#174E38] dark:text-[#86C493]">
                      {ord.status}
                    </span>
                    <span className="font-bold tabular-nums">{formatINR(ord.total)}</span>
                  </div>
                </div>
                <p className="text-xs text-[#5B685C] dark:text-[#98A89C]">
                  {ord.items.map((i) => `${i.name} × ${i.quantity}`).join(' · ')}
                </p>
                {ord.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => cancelOrder(ord.id)}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Cancel order
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {section === 'wishlist' && (
        wishlistProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] p-10 text-center text-sm text-[#617062]">
            Your wishlist is empty. Tap the heart icon on any plant or pot to save it.
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {wishlistProducts.map((p) => (
              <ProductCard key={p.id} product={p} compact />
            ))}
          </div>
        )
      )}

      {section === 'addresses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Saved addresses</h2>
            {addresses.length === 0 ? (
              <p className="text-xs text-[#617062]">No saved addresses yet.</p>
            ) : (
              addresses.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4 flex justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-sm flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#174E38]" />
                      {a.label} · {a.fullName}
                    </p>
                    <p className="mt-1 text-[#5B685C] dark:text-[#98A89C]">
                      {a.street}, {a.city}, {a.state} {a.postalCode}
                    </p>
                    <p className="text-[#5B685C] dark:text-[#98A89C]">{a.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAddress(a.id)}
                    className="text-rose-600 self-start p-1"
                    aria-label="Delete address"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 space-y-2.5 text-xs"
          >
            <h3 className="text-sm font-semibold mb-1">Add new address</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label (Home)" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
              <input required value={addrName} onChange={(e) => setAddrName(e.target.value)} placeholder="Full name" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
            </div>
            <input required value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="Phone" className="w-full rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
            <input required value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} placeholder="Street address" className="w-full rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
            <div className="grid grid-cols-3 gap-2">
              <input required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
              <input required value={addrState} onChange={(e) => setAddrState(e.target.value)} placeholder="State" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
              <input required value={addrPin} onChange={(e) => setAddrPin(e.target.value)} placeholder="PIN" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded-xl bg-[#174E38] py-2.5 text-sm font-medium text-white">
              Save Address
            </button>
          </form>
        </div>
      )}

      {section === 'settings' && (
        <div className="max-w-lg space-y-5">
          {user ? (
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold">Edit profile</h3>
              <label className="block text-xs text-[#5B685C]">
                Display name
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm text-[#242824] dark:text-[#EDF3EE]"
                />
              </label>
              <label className="block text-xs text-[#5B685C]">
                Profile photo URL
                <input
                  type="url"
                  value={photoURL}
                  onChange={(e) => setPhotoURL(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm text-[#242824] dark:text-[#EDF3EE]"
                />
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="submit" className="rounded-xl bg-[#174E38] px-4 py-2 text-sm font-medium text-white">
                  Save Changes
                </button>
                {user.email && (
                  <button
                    type="button"
                    onClick={() => sendPasswordReset(user.email!)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-4 py-2 text-xs font-medium"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Send Password Reset
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 text-sm">
              Sign in to edit your profile, reset your password, and sync across web, Android, and iOS.
            </div>
          )}

          {isIOS && !isInstalled && (
            <p className="text-xs text-[#5B685C] dark:text-[#98A89C]">
              To install Plantify on iPhone or iPad, tap Share in Safari and select &ldquo;Add to Home Screen.&rdquo;
            </p>
          )}
        </div>
      )}
    </div>
  );
};
