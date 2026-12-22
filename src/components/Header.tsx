import React, { useState, useRef, useEffect } from 'react';
import {
  MapPin,
  Bell,
  ShoppingCart,
  User,
  Moon,
  Sun,
  Download,
  Check,
  Leaf,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { SmartSearchBar } from './SmartSearchBar';
import { isDefaultAdminEmail } from '../lib/firebase';

export const Header: React.FC = () => {
  const {
    route,
    navigate,
    deliveryLocation,
    setDeliveryLocation,
    theme,
    toggleTheme,
    cartCount,
    user,
    isAdmin,
    openAuthModal,
    notifications,
    unreadCount,
    unreadOrderCount,
    markAllNotificationsRead,
  } = useApp();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [locOpen, setLocOpen] = useState(false);
  const [locInput, setLocInput] = useState(deliveryLocation);
  const [notifOpen, setNotifOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLocSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (locInput.trim()) {
      setDeliveryLocation(locInput);
      setLocOpen(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E3ECE1] dark:border-[#233028] bg-white/95 dark:bg-[#0F1411]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Primary single compact row */}
          <div className="flex h-14 sm:h-16 items-center justify-between gap-3 sm:gap-5">
            {/* Brand mark */}
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => navigate('home')}
                className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus:outline-none"
                aria-label="PLANTIFY home"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#174E38] text-white">
                  <Leaf className="h-4.5 w-4.5" strokeWidth={2} />
                </span>
                <span className="font-display text-xl font-bold tracking-tight text-[#174E38] dark:text-[#EDF3EE]">
                  PLANTIFY
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLocInput(deliveryLocation);
                  setLocOpen(true);
                }}
                className="hidden lg:flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs text-[#4C594D] dark:text-[#A9B9AC] hover:bg-[#F2F7F1] dark:hover:bg-[#19231D] transition-colors whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5 text-[#174E38] dark:text-[#66A874]" />
                <span>Deliver to</span>
                <strong className="font-semibold text-[#242824] dark:text-[#EDF3EE] max-w-[140px] truncate">
                  {deliveryLocation}
                </strong>
              </button>
            </div>

            {/* Desktop Smart Search */}
            <div className="hidden md:flex flex-1 max-w-2xl">
              <SmartSearchBar compact />
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Desktop quick navigation */}
              <nav className="hidden xl:flex items-center gap-5 mr-3 text-sm font-medium text-[#3F4B40] dark:text-[#B8C7BB]">
                <button
                  type="button"
                  onClick={() => navigate('categories')}
                  className={`whitespace-nowrap shrink-0 hover:text-[#174E38] dark:hover:text-white transition-colors ${
                    route === 'categories' ? 'text-[#174E38] dark:text-white font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  Shop
                </button>
                <button
                  type="button"
                  onClick={() => navigate('doctor')}
                  className={`whitespace-nowrap shrink-0 hover:text-[#174E38] dark:hover:text-white transition-colors ${
                    route === 'doctor' ? 'text-[#174E38] dark:text-white font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  Plant Doctor
                </button>
                <button
                  type="button"
                  onClick={() => navigate('care')}
                  className={`whitespace-nowrap shrink-0 hover:text-[#174E38] dark:hover:text-white transition-colors ${
                    route === 'care' ? 'text-[#174E38] dark:text-white font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  My Plants
                </button>
                {(isAdmin || isDefaultAdminEmail(user?.email)) && (
                  <button
                    type="button"
                    onClick={() => navigate('admin')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:text-[#174E38] dark:hover:text-white transition-colors ${
                      route === 'admin' ? 'text-[#174E38] dark:text-white font-semibold underline underline-offset-4' : ''
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Admin</span>
                    {unreadOrderCount > 0 && (
                      <span
                        aria-label={`${unreadOrderCount} new unread orders`}
                        className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums no-underline"
                      >
                        {unreadOrderCount > 99 ? '99+' : unreadOrderCount}
                      </span>
                    )}
                  </button>
                )}
              </nav>

              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={install}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] px-2.5 py-1.5 text-xs font-medium text-[#174E38] dark:text-[#A9D1B1] hover:bg-[#F2F7F1] dark:hover:bg-[#1A251F] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Install
                </button>
              )}
              {!isInstalled && !isInstallable && isIOS && (
                <button
                  type="button"
                  onClick={() => setIosGuideOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] px-2.5 py-1.5 text-xs font-medium text-[#174E38] dark:text-[#A9D1B1] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  App
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle light and dark theme"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#3D4B3E] dark:text-[#C5D4C8] hover:bg-[#F2F7F1] dark:hover:bg-[#1A251F] transition-colors"
              >
                {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
              </button>

              {/* Notifications */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-lg text-[#3D4B3E] dark:text-[#C5D4C8] hover:bg-[#F2F7F1] dark:hover:bg-[#1A251F] transition-colors"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#174E38] px-1 text-[10px] font-semibold text-white tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-4 shadow-xl">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE]">Notifications</h3>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#174E38] dark:text-[#86C493] hover:underline"
                        >
                          <Check className="h-3.5 w-3.5" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#6B776C]">You are all caught up.</p>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-xl p-3 text-xs ${
                              n.read
                                ? 'bg-[#F8FAF7] dark:bg-[#1A241E] text-[#5B685C] dark:text-[#98A89C]'
                                : 'bg-[#F2F7F1] dark:bg-[#1F2D24] text-[#242824] dark:text-[#EDF3EE]'
                            }`}
                          >
                            <p className="font-semibold">{n.title}</p>
                            <p className="mt-0.5 leading-relaxed opacity-85">{n.body}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Cart (desktop visible, mobile also in bottom nav) */}
              <button
                type="button"
                onClick={() => navigate('cart')}
                aria-label="Open cart"
                className="relative hidden md:flex h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-[#242824] dark:text-[#EDF3EE] hover:bg-[#F2F7F1] dark:hover:bg-[#1A251F] transition-colors"
              >
                <ShoppingCart className="h-4.5 w-4.5 text-[#174E38] dark:text-[#86C493]" />
                <span className="tabular-nums font-semibold">{cartCount}</span>
              </button>

              {/* Profile */}
              <button
                type="button"
                onClick={() => (user ? navigate('profile') : openAuthModal('login'))}
                aria-label={user ? 'Open profile' : 'Sign in'}
                className="flex h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-[#242824] dark:text-[#EDF3EE] hover:bg-[#F2F7F1] dark:hover:bg-[#1A251F] transition-colors whitespace-nowrap shrink-0"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 rounded-full object-cover border border-[#D9E5D6]"
                  />
                ) : (
                  <User className="h-4.5 w-4.5 text-[#3D4B3E] dark:text-[#C5D4C8]" />
                )}
                <span className="hidden sm:inline max-w-[100px] truncate">
                  {user ? user.displayName?.split(' ')[0] || 'Account' : 'Sign In'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Non-sticky mobile smart search + location row (keeps mobile sticky height minimal!) */}
      <div className="md:hidden border-b border-[#E3ECE1] dark:border-[#233028] bg-[#F2F7F1]/70 dark:bg-[#121915] px-4 py-2.5 space-y-2">
        <SmartSearchBar compact />
        <button
          type="button"
          onClick={() => {
            setLocInput(deliveryLocation);
            setLocOpen(true);
          }}
          className="flex items-center gap-1.5 text-xs text-[#4C594D] dark:text-[#A9B9AC]"
        >
          <MapPin className="h-3.5 w-3.5 text-[#174E38] dark:text-[#75B883]" />
          <span>Deliver to</span>
          <strong className="font-semibold text-[#242824] dark:text-[#EDF3EE]">{deliveryLocation}</strong>
        </button>
      </div>

      {/* Location Picker Modal */}
      {locOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#161E19] border border-[#D9E5D6] dark:border-[#2B3830] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[#242824] dark:text-[#EDF3EE]">
                Choose delivery location
              </h3>
              <button
                type="button"
                onClick={() => setLocOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F2F7F1] dark:hover:bg-[#223028]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLocSubmit} className="space-y-3">
              <input
                type="text"
                value={locInput}
                onChange={(e) => setLocInput(e.target.value)}
                placeholder="City and PIN code (e.g., Mumbai 400001)"
                className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#0F1411] px-3.5 py-2.5 text-sm focus:border-[#174E38] focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                {['Bengaluru 560001', 'Mumbai 400001', 'New Delhi 110001', 'Pune 411001', 'Chennai 600001'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDeliveryLocation(preset);
                        setLocOpen(false);
                      }}
                      className="rounded-lg border border-[#D9E5D6] dark:border-[#2B3830] px-2.5 py-1 text-xs hover:border-[#174E38]"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#174E38] py-2.5 text-sm font-medium text-white hover:bg-[#113C2B] transition-colors"
              >
                Update Location
              </button>
            </form>
          </div>
        </div>
      )}

      {/* iOS PWA Install Guide */}
      {iosGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#161E19] border border-[#D9E5D6] dark:border-[#2B3830] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-[#242824] dark:text-[#EDF3EE]">
              Install Plantify on iPhone / iPad
            </h3>
            <p className="mt-2 text-sm text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.<br />
              2. Scroll down and choose <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#174E38] py-2.5 text-sm font-medium text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
