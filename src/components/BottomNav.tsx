import React from 'react';
import { Home, LayoutGrid, Stethoscope, ShoppingCart, User } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { RouteView } from '../types';

export const BottomNav: React.FC = () => {
  const { route, navigate, cartCount } = useApp();

  const items: { id: RouteView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', label: 'Home', icon: <Home className="h-5 w-5" /> },
    { id: 'categories', label: 'Categories', icon: <LayoutGrid className="h-5 w-5" /> },
    { id: 'doctor', label: 'AI Doctor', icon: <Stethoscope className="h-5 w-5" /> },
    { id: 'cart', label: 'Cart', icon: <ShoppingCart className="h-5 w-5" />, badge: cartCount },
    { id: 'profile', label: 'Profile', icon: <User className="h-5 w-5" /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E3ECE1] dark:border-[#233028] bg-white/95 dark:bg-[#0F1411]/95 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-5 h-15">
        {items.map((item) => {
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#174E38] dark:text-[#86C493]'
                  : 'text-[#626F63] dark:text-[#8C9E90]'
              }`}
            >
              <span className="relative">
                {item.icon}
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#174E38] px-1 text-[10px] font-semibold text-white tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
