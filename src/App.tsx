import React from 'react';
import { Leaf } from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AuthModal } from './components/AuthModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { HomePage } from './pages/HomePage';
import { CategoriesPage } from './pages/CategoriesPage';
import { SearchResultsPage } from './pages/SearchResultsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { PlantDoctorPage } from './pages/PlantDoctorPage';
import { CareAssistantPage } from './pages/CareAssistantPage';
import { CartPage } from './pages/CartPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

const Footer: React.FC = () => {
  const { navigate, setCategoryFilter } = useApp();

  return (
    <footer className="border-t border-[#E3ECE1] dark:border-[#233028] bg-[#F2F7F1] dark:bg-[#121915] pb-20 md:pb-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-sm">
        <div className="col-span-2 sm:col-span-1 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#174E38] text-white">
              <Leaf className="h-4.5 w-4.5" />
            </span>
            <span className="font-display text-lg font-bold text-[#174E38] dark:text-[#EDF3EE]">
              PLANTIFY
            </span>
          </div>
          <p className="text-xs text-[#5B685C] dark:text-[#98A89C] leading-relaxed">
            Everything Your Plants Need — acclimatized greenery, organic care, AI Plant Doctor, and personal schedules across web and mobile.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE]">Shop</h3>
          <ul className="space-y-1.5 text-xs text-[#5B685C] dark:text-[#98A89C]">
            <li><button type="button" onClick={() => setCategoryFilter('plants', 'All')} className="hover:text-[#174E38]">Live Plants</button></li>
            <li><button type="button" onClick={() => setCategoryFilter('seeds', 'All')} className="hover:text-[#174E38]">Seeds</button></li>
            <li><button type="button" onClick={() => setCategoryFilter('fertilizers', 'All')} className="hover:text-[#174E38]">Fertilizers</button></li>
            <li><button type="button" onClick={() => setCategoryFilter('medicines', 'All')} className="hover:text-[#174E38]">Plant Medicines</button></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE]">Tools & Planters</h3>
          <ul className="space-y-1.5 text-xs text-[#5B685C] dark:text-[#98A89C]">
            <li><button type="button" onClick={() => setCategoryFilter('pots', 'All')} className="hover:text-[#174E38]">Pots & Planters</button></li>
            <li><button type="button" onClick={() => setCategoryFilter('equipment', 'All')} className="hover:text-[#174E38]">Gardening Tools</button></li>
            <li><button type="button" onClick={() => navigate('doctor')} className="hover:text-[#174E38]">AI Plant Doctor</button></li>
            <li><button type="button" onClick={() => navigate('care')} className="hover:text-[#174E38]">Care Assistant</button></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE]">Account</h3>
          <ul className="space-y-1.5 text-xs text-[#5B685C] dark:text-[#98A89C]">
            <li><button type="button" onClick={() => navigate('cart')} className="hover:text-[#174E38]">Shopping Cart</button></li>
            <li><button type="button" onClick={() => navigate('profile')} className="hover:text-[#174E38]">Orders & Addresses</button></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[#DFE9DD] dark:border-[#1E2A22] px-4 py-4 text-center text-xs text-[#617062] dark:text-[#8E9F92]">
        © {new Date().getFullYear()} PLANTIFY. Everything Your Plants Need.
      </div>
    </footer>
  );
};

const ToastBanner: React.FC = () => {
  const { toast } = useApp();
  if (!toast) return null;

  const toneClass =
    toast.tone === 'error'
      ? 'bg-rose-700 text-white'
      : toast.tone === 'info'
      ? 'bg-[#242824] text-white dark:bg-[#2A392F]'
      : 'bg-[#174E38] text-white';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium shadow-xl whitespace-nowrap max-w-[92vw] truncate ${toneClass}`}
    >
      {toast.text}
    </div>
  );
};

const PlantifyShell: React.FC = () => {
  const { route } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#242824] dark:bg-[#0F1411] dark:text-[#EDF3EE]">
      <OfflineIndicator />
      <Header />
      <main className="flex-1">
        {route === 'home' && <HomePage />}
        {route === 'categories' && <CategoriesPage />}
        {route === 'search' && <SearchResultsPage />}
        {route === 'product' && <ProductDetailPage />}
        {route === 'doctor' && <PlantDoctorPage />}
        {route === 'care' && <CareAssistantPage />}
        {route === 'cart' && <CartPage />}
        {route === 'profile' && <ProfilePage />}
        {route === 'admin' && <AdminDashboardPage />}
      </main>
      <Footer />
      <BottomNav />
      <AuthModal />
      <ToastBanner />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <PlantifyShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
