import React, { useState, useMemo } from 'react';
import { Sparkles, Camera, Mic, Search, ArrowLeft, Loader2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ProductCard } from '../components/ProductCard';
import { fetchJson } from '../lib/apiClient';

export const SearchResultsPage: React.FC = () => {
  const { searchResult, setSearchResult, products, navigate, addRecentSearch, showToast } = useApp();
  const [sortBy, setSortBy] = useState<'relevance' | 'price-asc' | 'price-desc' | 'rating'>('relevance');
  const [loadingFollowUp, setLoadingFollowUp] = useState(false);

  const matchedProducts = useMemo(() => {
    if (!searchResult) return [];
    const items = searchResult.matchedProductIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (sortBy === 'price-asc') return [...items].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...items].sort((a, b) => b.price - a.price);
    if (sortBy === 'rating') return [...items].sort((a, b) => b.rating - a.rating);
    return items;
  }, [searchResult, products, sortBy]);

  const askFollowUp = async (question: string) => {
    setLoadingFollowUp(true);
    addRecentSearch(question);
    try {
      const data = await fetchJson<{
        intent?: 'shopping' | 'gardening_advice' | 'hybrid';
        assistantMessage?: string;
        gardeningTip?: string;
        matchedProductIds?: string[];
        suggestedCategory?: string;
        maxPriceDetected?: number;
        suggestedFollowUps?: string[];
      }>('/api/ai/smart-search', {
        method: 'POST',
        body: JSON.stringify({
          query: question,
          catalog: products.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            subCategory: p.subCategory,
            price: p.price,
            tags: p.tags,
          })),
        }),
      }, 35000);
      setSearchResult({
        query: question,
        mode: 'ai',
        intent: data.intent,
        assistantMessage: data.assistantMessage,
        gardeningTip: data.gardeningTip,
        matchedProductIds: data.matchedProductIds || [],
        suggestedCategory: data.suggestedCategory,
        maxPriceDetected: data.maxPriceDetected,
        suggestedFollowUps: data.suggestedFollowUps || [],
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to ask follow-up question', 'error');
    } finally {
      setLoadingFollowUp(false);
    }
  };

  if (!searchResult) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="font-display text-2xl font-semibold">Search Plantify</p>
        <p className="mt-2 text-sm text-[#5B685C] dark:text-[#98A89C]">
          Use text, conversational AI, voice, or camera search in the bar above.
        </p>
        <button
          type="button"
          onClick={() => navigate('home')}
          className="mt-5 rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-medium text-white"
        >
          Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-20 space-y-6">
      <button
        type="button"
        onClick={() => navigate('home')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4C594D] dark:text-[#A9B9AC] hover:text-[#174E38]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </button>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F8A5B]">
            {searchResult.mode === 'ai' && <Sparkles className="h-3.5 w-3.5" />}
            {searchResult.mode === 'camera' && <Camera className="h-3.5 w-3.5" />}
            {searchResult.mode === 'voice' && <Mic className="h-3.5 w-3.5" />}
            {searchResult.mode === 'text' && <Search className="h-3.5 w-3.5" />}
            {searchResult.mode === 'ai'
              ? searchResult.intent === 'gardening_advice'
                ? 'Gardening answer'
                : searchResult.intent === 'hybrid'
                ? 'Gardening advice & matches'
                : 'AI shopping search'
              : searchResult.mode === 'camera'
              ? 'Visual camera match'
              : searchResult.mode === 'voice'
              ? 'Voice search'
              : 'Search results'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            &ldquo;{searchResult.query}&rdquo;
          </h1>
        </div>

        <div className="flex items-center gap-3 text-sm">
          <span className="text-[#5B685C] dark:text-[#98A89C] tabular-nums">
            {matchedProducts.length} match{matchedProducts.length === 1 ? '' : 'es'}
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-[#174E38]"
          >
            <option value="relevance">Relevance</option>
            <option value="rating">Highest Rated</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* AI Assistant / Camera match panel */}
      {(searchResult.assistantMessage || searchResult.previewImageUrl) && (
        <div className="rounded-2xl border border-[#DCE8D9] dark:border-[#25352B] bg-[#F2F7F1] dark:bg-[#152019] p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            {searchResult.previewImageUrl && (
              <img
                src={searchResult.previewImageUrl}
                alt={searchResult.identifiedItem || 'Uploaded plant search photo'}
                className="h-24 w-24 rounded-xl object-cover border border-[#D4E0D1] shrink-0"
              />
            )}
            <div className="flex-1 min-w-0 space-y-2">
              {searchResult.identifiedItem && (
                <p className="text-sm font-semibold text-[#174E38] dark:text-[#93D19E]">
                  Identified: {searchResult.identifiedItem}
                  {typeof searchResult.confidenceScore === 'number'
                    ? ` · ${Math.round(searchResult.confidenceScore)}% match`
                    : ''}
                </p>
              )}
              {searchResult.assistantMessage && (
                <p className="text-sm text-[#242824] dark:text-[#E1ECE3] leading-relaxed">
                  {searchResult.assistantMessage}
                </p>
              )}
              {searchResult.gardeningTip && (
                <p className="text-xs text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed pt-1 border-t border-[#DCE8D9] dark:border-[#25352B]">
                  <strong className="font-semibold text-[#174E38] dark:text-[#86C493]">Care tip: </strong>
                  {searchResult.gardeningTip}
                </p>
              )}
              {searchResult.suggestedFollowUps && searchResult.suggestedFollowUps.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {searchResult.suggestedFollowUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={loadingFollowUp}
                      onClick={() => askFollowUp(f)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#C9DBC5] dark:border-[#2E4034] bg-white dark:bg-[#1B2820] px-2.5 py-1.5 text-xs font-medium text-[#174E38] dark:text-[#A4D4AD] hover:border-[#174E38] disabled:opacity-60"
                    >
                      {loadingFollowUp && <Loader2 className="h-3 w-3 animate-spin" />}
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results grid */}
      {matchedProducts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] bg-[#F8FAF7] dark:bg-[#141C17] py-14 px-6 text-center">
          <p className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            No exact catalog products matched
          </p>
          <p className="mt-1.5 text-sm text-[#5B685C] dark:text-[#98A89C]">
            Browse all categories or ask our AI assistant with a broader keyword.
          </p>
          <button
            type="button"
            onClick={() => navigate('categories')}
            className="mt-5 rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-medium text-white"
          >
            Browse Categories
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {matchedProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
};
