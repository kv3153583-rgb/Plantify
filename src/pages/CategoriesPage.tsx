import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, RotateCcw } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { CATEGORIES } from '../data/catalog';
import { ProductCard } from '../components/ProductCard';

export const CategoriesPage: React.FC = () => {
  const { products, selectedCategory, selectedSubCategory, setCategoryFilter } = useApp();
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc' | 'rating'>('popular');
  const [maxPrice, setMaxPrice] = useState<number>(2500);
  const [inStockOnly, setInStockOnly] = useState(false);

  const activeCategoryMeta = CATEGORIES.find((c) => c.id === selectedCategory);

  const filtered = useMemo(() => {
    let list = products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (selectedSubCategory !== 'All' && p.subCategory.toLowerCase() !== selectedSubCategory.toLowerCase()) return false;
      if (p.price > maxPrice) return false;
      if (inStockOnly && !p.inStock) return false;
      return true;
    });

    if (sortBy === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    else list = [...list].sort((a, b) => b.reviewCount - a.reviewCount);

    return list;
  }, [products, selectedCategory, selectedSubCategory, maxPrice, inStockOnly, sortBy]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E3ECE1] dark:border-[#233028] pb-5">
        <div>
          <p className="text-xs font-medium text-[#4F8A5B]">Plantify Marketplace</p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            {activeCategoryMeta ? activeCategoryMeta.name : 'All Categories'}
          </h1>
          <p className="mt-1 text-sm text-[#5B685C] dark:text-[#98A89C] max-w-2xl">
            {activeCategoryMeta
              ? activeCategoryMeta.description
              : 'Explore live plants, heirloom seeds, organic fertilizers, plant medicines, handcrafted pots, and gardening equipment.'}
          </p>
        </div>

        <p className="text-sm text-[#5B685C] dark:text-[#98A89C] tabular-nums shrink-0">
          {filtered.length} product{filtered.length === 1 ? '' : 's'}
        </p>
      </div>

      {/* Category tabs */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCategoryFilter('all', 'All')}
          className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            selectedCategory === 'all'
              ? 'bg-[#174E38] text-white'
              : 'bg-[#F2F7F1] dark:bg-[#19231D] text-[#2F3B30] dark:text-[#CBD8CD] hover:bg-[#E4EFE2]'
          }`}
        >
          All
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategoryFilter(c.id, 'All')}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              selectedCategory === c.id
                ? 'bg-[#174E38] text-white'
                : 'bg-[#F2F7F1] dark:bg-[#19231D] text-[#2F3B30] dark:text-[#CBD8CD] hover:bg-[#E4EFE2]'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Subcategory chips */}
      {activeCategoryMeta && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter(activeCategoryMeta.id, 'All')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedSubCategory === 'All'
                ? 'border-[#174E38] bg-[#174E38]/10 text-[#174E38] dark:text-[#98D3A2]'
                : 'border-[#D9E5D6] dark:border-[#2B3830] text-[#4C594D] dark:text-[#A9B9AC] hover:border-[#174E38]'
            }`}
          >
            All {activeCategoryMeta.shortName}
          </button>
          {activeCategoryMeta.subCategories.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setCategoryFilter(activeCategoryMeta.id, sub)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedSubCategory === sub
                  ? 'border-[#174E38] bg-[#174E38]/10 text-[#174E38] dark:text-[#98D3A2]'
                  : 'border-[#D9E5D6] dark:border-[#2B3830] text-[#4C594D] dark:text-[#A9B9AC] hover:border-[#174E38]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {/* Filter & sort bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#F2F7F1]/80 dark:bg-[#141C17] border border-[#E3ECE1] dark:border-[#233028] px-4 py-3">
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#242824] dark:text-[#EDF3EE]">
            <SlidersHorizontal className="h-4 w-4 text-[#174E38] dark:text-[#7EC28C]" />
            Filters
          </span>

          <label className="flex items-center gap-2 text-[#4C594D] dark:text-[#A9B9AC]">
            <span className="whitespace-nowrap tabular-nums">Max ₹{maxPrice}</span>
            <input
              type="range"
              min={250}
              max={2500}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="accent-[#174E38] w-28 sm:w-36"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-[#4C594D] dark:text-[#A9B9AC] cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#174E38] h-4 w-4 rounded"
            />
            In stock only
          </label>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs sm:text-sm text-[#4C594D] dark:text-[#A9B9AC]">
            <span>Sort</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] px-2.5 py-1.5 text-xs sm:text-sm text-[#242824] dark:text-[#EDF3EE] focus:outline-none focus:border-[#174E38]"
            >
              <option value="popular">Most Popular</option>
              <option value="rating">Highest Rated</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </label>
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] bg-[#F8FAF7] dark:bg-[#141C17] py-14 px-6 text-center">
          <p className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            No items match these filters yet
          </p>
          <p className="mt-1.5 text-sm text-[#5B685C] dark:text-[#98A89C]">
            Try raising your price range or browsing all items in {activeCategoryMeta?.name || 'Plantify'}.
          </p>
          <button
            type="button"
            onClick={() => {
              setMaxPrice(2500);
              setInStockOnly(false);
              setCategoryFilter(selectedCategory, 'All');
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#174E38] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#113C2B]"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
};
