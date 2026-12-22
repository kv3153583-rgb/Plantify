import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Stethoscope,
  CalendarDays,
  Truck,
  ShieldCheck,
  Leaf,
  Sprout,
  FlaskConical,
  Droplets,
  Package,
  Wrench,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { CATEGORIES, HERO_SLIDES } from '../data/catalog';
import { CategoryId, Product } from '../types';
import { ProductCard } from '../components/ProductCard';
import { BotanicalVisual } from '../components/BotanicalVisual';

interface ShortcutItem {
  label: string;
  category: CategoryId;
  subCategory?: string;
  icon: React.ReactNode;
}

const SHORTCUTS: ShortcutItem[] = [
  { label: 'Plants', category: 'plants', icon: <Leaf className="h-4 w-4" /> },
  { label: 'Seeds', category: 'seeds', icon: <Sprout className="h-4 w-4" /> },
  { label: 'Medicine', category: 'medicines', icon: <ShieldCheck className="h-4 w-4" /> },
  { label: 'Fertilizers', category: 'fertilizers', icon: <FlaskConical className="h-4 w-4" /> },
  { label: 'Pots', category: 'pots', icon: <Package className="h-4 w-4" /> },
  { label: 'Tools', category: 'equipment', subCategory: 'Gardening tools', icon: <Wrench className="h-4 w-4" /> },
  { label: 'Accessories', category: 'equipment', subCategory: 'Gardening accessories', icon: <Droplets className="h-4 w-4" /> },
];

const Shelf: React.FC<{
  title: string;
  subtitle?: string;
  items: Product[];
  onViewAll?: () => void;
}> = ({ title, subtitle, items, onViewAll }) => {
  if (items.length === 0) return null;
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#242824] dark:text-[#EDF3EE]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-sm text-[#5B685C] dark:text-[#98A89C]">{subtitle}</p>
          )}
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#174E38] dark:text-[#86C493] hover:underline whitespace-nowrap shrink-0"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
        {items.slice(0, 4).map((product) => (
          <ProductCard key={product.id} product={product} compact />
        ))}
      </div>
    </section>
  );
};

export const HomePage: React.FC = () => {
  const { products, recentlyViewedIds, setCategoryFilter, navigate } = useApp();
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = HERO_SLIDES[slideIdx];
  const bySection = (sec: string) => products.filter((p) => p.sections.includes(sec));
  const recentlyViewed = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  return (
    <div className="pb-16">
      {/* Horizontal Category Shortcuts */}
      <div className="border-b border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#0F1411]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-2.5">
            {SHORTCUTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setCategoryFilter(s.category, s.subCategory || 'All')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium text-[#2F3B30] dark:text-[#CBD8CD] hover:bg-[#F2F7F1] dark:hover:bg-[#19231D] hover:text-[#174E38] dark:hover:text-white transition-colors whitespace-nowrap"
              >
                <span className="text-[#4F8A5B]">{s.icon}</span>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-12 sm:space-y-16">
        {/* Hero Promotional Carousel */}
        <section className="relative overflow-hidden rounded-3xl bg-[#174E38] min-h-[340px] sm:min-h-[420px] lg:min-h-[460px]">
          <img
            src={currentSlide.imageUrl}
            alt={currentSlide.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/15" />

          <div className="relative z-10 flex h-full min-h-[340px] sm:min-h-[420px] lg:min-h-[460px] flex-col justify-end sm:justify-center p-6 sm:p-10 lg:p-14 max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-[#C5E4CB]">
              {currentSlide.eyebrow}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-semibold leading-[1.1] tracking-tight text-white [text-wrap:balance]">
              {currentSlide.title}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-white/85 leading-relaxed max-w-xl">
              {currentSlide.subtitle}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  currentSlide.targetCategory
                    ? setCategoryFilter(currentSlide.targetCategory, currentSlide.targetSubCategory || 'All')
                    : navigate('categories')
                }
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#174E38] hover:bg-[#F2F7F1] transition-colors whitespace-nowrap"
              >
                {currentSlide.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('doctor')}
                className="inline-flex items-center gap-2 rounded-xl bg-black/35 backdrop-blur-sm border border-white/25 px-4 py-3 text-sm font-medium text-white hover:bg-black/50 transition-colors whitespace-nowrap"
              >
                <Stethoscope className="h-4 w-4" />
                AI Plant Doctor
              </button>
            </div>
          </div>

          {/* Carousel Controls */}
          <div className="absolute right-4 bottom-4 sm:right-6 sm:bottom-6 z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
              aria-label="Previous slide"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#174E38] hover:bg-white transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
              aria-label="Next slide"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#174E38] hover:bg-white transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="absolute left-6 bottom-5 z-10 hidden sm:flex items-center gap-1.5">
            {HERO_SLIDES.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={() => setSlideIdx(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === slideIdx ? 'w-7 bg-white' : 'w-2 bg-white/45 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        </section>

        {/* Quiet Promise Bar */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#E3ECE1] dark:border-[#233028] py-5">
          <div className="flex items-center gap-3">
            <Truck className="h-5 w-5 text-[#174E38] dark:text-[#7EC28C] shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE]">Free delivery above ₹799</p>
              <p className="text-xs text-[#617062] dark:text-[#8E9F92]">Ventilated eco-boxes across India</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Stethoscope className="h-5 w-5 text-[#174E38] dark:text-[#7EC28C] shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE]">AI Plant Doctor</p>
              <p className="text-xs text-[#617062] dark:text-[#8E9F92]">Instant photo checks & care guidance</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <CalendarDays className="h-5 w-5 text-[#174E38] dark:text-[#7EC28C] shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE]">Personal care calendar</p>
              <p className="text-xs text-[#617062] dark:text-[#8E9F92]">Watering, fertilizing & growth logs</p>
            </div>
          </div>
        </section>

        {/* Category Grid */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#242824] dark:text-[#EDF3EE]">
                Shop by category
              </h2>
              <p className="mt-0.5 text-sm text-[#5B685C] dark:text-[#98A89C]">
                Everything your plants need from soil to thriving blooms
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCategoryFilter('all', 'All')}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#174E38] dark:text-[#86C493] hover:underline whitespace-nowrap"
            >
              Browse all
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id, 'All')}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <BotanicalVisual
                  imageUrl={cat.imageUrl}
                  visualKey={cat.visualKey}
                  alt={cat.name}
                  className="aspect-[4/3] w-full"
                  imgClassName="transition-transform duration-300 group-hover:scale-105"
                />
                <div className="p-3">
                  <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE] group-hover:text-[#174E38] dark:group-hover:text-[#8BC997]">
                    {cat.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B776C] dark:text-[#8E9F92] tabular-nums">
                    {cat.subCategories.length} aisles
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Recommended For You */}
        <Shelf
          title="Recommended for you"
          subtitle="Acclimatized favorites tailored for bright homes and balconies"
          items={bySection('recommended')}
          onViewAll={() => setCategoryFilter('plants', 'All')}
        />

        {/* Best-Selling Plants */}
        <Shelf
          title="Best-selling plants & essentials"
          subtitle="Highest-rated picks loved by Plantify growers"
          items={bySection('bestsellers')}
          onViewAll={() => setCategoryFilter('all', 'All')}
        />

        {/* AI Plant Doctor + Care Assistant Dual Callout */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="flex flex-col justify-between rounded-3xl bg-[#F2F7F1] dark:bg-[#16211A] border border-[#DCE8D9] dark:border-[#25352B] p-6 sm:p-8">
            <div>
              <p className="text-xs font-medium text-[#4F8A5B] dark:text-[#82C38F]">AI Plant Doctor</p>
              <h3 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-[#242824] dark:text-[#EDF3EE] [text-wrap:balance]">
                Spot leaf spots or yellowing early with a photo
              </h3>
              <p className="mt-2.5 text-sm text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">
                Snap or upload a leaf picture to identify the species, likely causes, organic treatments, and matching remedies from the store.
              </p>
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => navigate('doctor')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#113C2B] transition-colors"
              >
                <Stethoscope className="h-4 w-4" />
                Scan a Plant
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl bg-[#174E38] text-white p-6 sm:p-8">
            <div>
              <p className="text-xs font-medium text-[#BFE2C6]">Plant Care Assistant</p>
              <h3 className="mt-2 font-display text-2xl sm:text-3xl font-semibold [text-wrap:balance]">
                Never miss a watering or fertilizer day
              </h3>
              <p className="mt-2.5 text-sm text-white/85 leading-relaxed">
                Track every plant you own, record height milestones, view your monthly care calendar, and request tailored botanical advice anytime.
              </p>
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => navigate('care')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#174E38] hover:bg-[#F2F7F1] transition-colors"
              >
                <CalendarDays className="h-4 w-4" />
                Open Care Dashboard
              </button>
            </div>
          </div>
        </section>

        {/* Remaining requested storefront sections */}
        <Shelf
          title="Indoor plants"
          subtitle="Low-light tolerant and air-purifying foliage"
          items={bySection('indoor')}
          onViewAll={() => setCategoryFilter('plants', 'Indoor plants')}
        />

        <Shelf
          title="Outdoor & flowering plants"
          subtitle="Sun-loving blooms, balcony climbers, and kitchen harvests"
          items={products.filter((p) => p.sections.includes('outdoor') || p.sections.includes('flowering'))}
          onViewAll={() => setCategoryFilter('plants', 'Outdoor plants')}
        />

        <Shelf
          title="Medicinal plants"
          subtitle="Pesticide-free herbs and wellness staples for home windowsills"
          items={bySection('medicinal')}
          onViewAll={() => setCategoryFilter('plants', 'Medicinal plants')}
        />

        <Shelf
          title="Seeds & gardening starters"
          subtitle="High-germination heirloom flower, vegetable, and herb seeds"
          items={bySection('seeds')}
          onViewAll={() => setCategoryFilter('seeds', 'All')}
        />

        <Shelf
          title="Fertilizers & plant medicines"
          subtitle="Organic nutrition, vermicompost, neem oil, and root defense"
          items={[...bySection('fertilizers').slice(0, 2), ...bySection('medicines').slice(0, 2)]}
          onViewAll={() => setCategoryFilter('fertilizers', 'All')}
        />

        <Shelf
          title="Decorative pots & gardening tools"
          subtitle="Stoneware planters, brass misters, grow bags, and teak stands"
          items={[...bySection('pots').slice(0, 2), ...bySection('equipment').slice(0, 2)]}
          onViewAll={() => setCategoryFilter('pots', 'All')}
        />

        <Shelf
          title="New arrivals & special offers"
          subtitle="Fresh greenhouse drops and curated value savings"
          items={[...bySection('new-arrivals').slice(0, 2), ...bySection('offers').slice(0, 2)]}
          onViewAll={() => setCategoryFilter('all', 'All')}
        />

        {recentlyViewed.length > 0 && (
          <Shelf
            title="Recently viewed"
            items={recentlyViewed}
          />
        )}
      </div>
    </div>
  );
};
