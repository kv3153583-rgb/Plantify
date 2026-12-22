import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Sparkles,
  Camera,
  Mic,
  MicOff,
  X,
  Clock,
  TrendingUp,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { POPULAR_SEARCHES } from '../data/catalog';
import { fetchJson } from '../lib/apiClient';

interface SmartSearchBarProps {
  compact?: boolean;
}

export const SmartSearchBar: React.FC<SmartSearchBarProps> = ({ compact = false }) => {
  const {
    products,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    setSearchResult,
    navigate,
    openProduct,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [aiMode, setAiMode] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const suggestions = query.trim().length >= 2
    ? products
        .filter((p) => {
          const q = query.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.subCategory.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.tags.some((t) => t.toLowerCase().includes(q))
          );
        })
        .slice(0, 5)
    : [];

  const isConversationalQuery = (text: string) => {
    const t = text.toLowerCase();
    return (
      aiMode ||
      t.includes('?') ||
      t.includes('under ') ||
      t.includes('below ') ||
      t.includes('which ') ||
      t.includes('suggest ') ||
      t.includes('want ') ||
      t.includes('show ') ||
      t.includes('best for') ||
      t.includes('small balcony') ||
      t.includes('less sunlight') ||
      t.split(' ').length >= 5
    );
  };

  const runLocalSearch = (text: string, mode: 'text' | 'voice' = 'text') => {
    const q = text.toLowerCase().trim();
    const matched = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.subCategory.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      )
      .map((p) => p.id);

    setSearchResult({
      query: text.trim(),
      mode,
      intent: 'shopping',
      matchedProductIds: matched,
    });
    navigate('search');
  };

  const runSearch = async (rawText?: string, forceMode?: 'text' | 'ai' | 'voice') => {
    const text = (rawText ?? query).trim();
    if (!text) return;
    setOpen(false);
    setQuery(text);
    addRecentSearch(text);

    const shouldUseAI = forceMode === 'ai' || (forceMode !== 'text' && isConversationalQuery(text));

    if (!shouldUseAI) {
      runLocalSearch(text, forceMode === 'voice' ? 'voice' : 'text');
      return;
    }

    setLoading(true);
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
          query: text,
          catalog: products.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            subCategory: p.subCategory,
            price: p.price,
            tags: p.tags,
            scientificName: p.plantInfo?.scientificName,
          })),
        }),
      }, 35000);

      setSearchResult({
        query: text,
        mode: forceMode === 'voice' ? 'voice' : 'ai',
        intent: data.intent,
        assistantMessage: data.assistantMessage,
        gardeningTip: data.gardeningTip,
        matchedProductIds: data.matchedProductIds || [],
        suggestedCategory: data.suggestedCategory,
        maxPriceDetected: data.maxPriceDetected,
        suggestedFollowUps: data.suggestedFollowUps || [],
      });
      navigate('search');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Switched to standard search', 'info');
      runLocalSearch(text, forceMode === 'voice' ? 'voice' : 'text');
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceSearch = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice search is not supported in this browser.', 'info');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setQuery(transcript);
          runSearch(transcript, 'voice');
        }
      };
      rec.onerror = () => {
        setListening(false);
        showToast('Could not capture voice input.', 'info');
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleCameraUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setLoading(true);
      setOpen(false);
      try {
        const data = await fetchJson<{
          identifiedItem?: string;
          confidenceScore?: number;
          summary?: string;
          matchedProductIds?: string[];
        }>('/api/ai/camera-search', {
          method: 'POST',
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/jpeg',
            catalog: products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category,
              subCategory: p.subCategory,
              price: p.price,
            })),
          }),
        }, 45000);

        setSearchResult({
          query: `Visual match: ${data.identifiedItem || 'Uploaded plant'}`,
          mode: 'camera',
          intent: 'shopping',
          identifiedItem: data.identifiedItem,
          confidenceScore: data.confidenceScore,
          assistantMessage: data.summary,
          matchedProductIds: data.matchedProductIds || [],
          previewImageUrl: dataUrl,
        });
        navigate('search');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to run camera search.', 'error');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className={`flex items-center gap-1 rounded-xl border bg-white dark:bg-[#161E19] transition-colors ${
          open || aiMode
            ? 'border-[#174E38] dark:border-[#4F8A5B] ring-2 ring-[#174E38]/15'
            : 'border-[#D4E0D1] dark:border-[#2B3830]'
        } ${compact ? 'h-11 px-2' : 'h-12 px-2.5'}`}
      >
        <button
          type="button"
          onClick={() => setAiMode((prev) => !prev)}
          title={aiMode ? 'AI Search enabled' : 'Toggle AI Search'}
          aria-pressed={aiMode}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
            aiMode
              ? 'bg-[#174E38] text-white'
              : 'bg-[#F2F7F1] dark:bg-[#1F2B24] text-[#174E38] dark:text-[#A9D1B1] hover:bg-[#E4EFE2]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{aiMode ? 'AI On' : 'AI'}</span>
        </button>

        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={
            aiMode
              ? 'Ask naturally: "indoor plants under ₹500"'
              : 'Search plants, seeds, neem oil, ceramic pots...'
          }
          aria-label="Search Plantify"
          className="min-w-0 flex-1 bg-transparent px-2 text-sm text-[#242824] dark:text-[#EDF3EE] placeholder:text-[#6B776C] dark:placeholder:text-[#829486] focus:outline-none"
        />

        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B776C] hover:bg-[#F2F7F1] dark:hover:bg-[#223028]"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleCameraUpload}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title="Camera search"
          aria-label="Search using camera photo"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#3D4B3E] dark:text-[#B8C9BC] hover:bg-[#F2F7F1] dark:hover:bg-[#223028]"
        >
          <Camera className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleVoiceSearch}
          title="Voice search"
          aria-label="Voice search"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
            listening
              ? 'bg-red-600 text-white'
              : 'text-[#3D4B3E] dark:text-[#B8C9BC] hover:bg-[#F2F7F1] dark:hover:bg-[#223028]'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="submit"
          disabled={loading}
          aria-label="Submit search"
          className="flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#174E38] px-3 text-xs font-medium text-white hover:bg-[#113C2B] disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{loading ? 'Searching' : 'Search'}</span>
        </button>
      </form>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 rounded-2xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-4 shadow-xl">
          {query.trim().length >= 2 && (
            <div className="mb-3">
              <button
                type="button"
                onClick={() => runSearch(query, 'ai')}
                className="flex w-full items-center justify-between rounded-xl bg-[#F2F7F1] dark:bg-[#1E2B23] px-3.5 py-2.5 text-left text-sm text-[#174E38] dark:text-[#B5DCBC] hover:bg-[#E6F1E4] dark:hover:bg-[#25362C] transition-colors"
              >
                <span className="flex items-center gap-2 font-medium truncate">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span className="truncate">Ask Plantify AI: &ldquo;{query.trim()}&rdquo;</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>

              {suggestions.length > 0 && (
                <div className="mt-3 space-y-1">
                  <p className="px-2 text-xs font-medium text-[#6B776C] dark:text-[#8E9F92]">Matching products</p>
                  {suggestions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        openProduct(p.id);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-[#F2F7F1] dark:hover:bg-[#1E2822]"
                    >
                      <span className="truncate text-[#242824] dark:text-[#EDF3EE]">{p.name}</span>
                      <span className="ml-3 shrink-0 tabular-nums text-xs font-semibold text-[#174E38] dark:text-[#9FD1A8]">
                        ₹{p.price}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {recentSearches.length > 0 && (
            <div className="mb-3">
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-xs font-medium text-[#6B776C] dark:text-[#8E9F92]">Recent searches</span>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-xs text-[#4F8A5B] hover:underline"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-0.5">
                {recentSearches.slice(0, 4).map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => runSearch(term)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-[#242824] dark:text-[#DCE6DE] hover:bg-[#F2F7F1] dark:hover:bg-[#1E2822]"
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#6B776C]" />
                    <span className="truncate">{term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="px-2 mb-1.5 text-xs font-medium text-[#6B776C] dark:text-[#8E9F92]">Popular & AI questions</p>
            <div className="flex flex-wrap gap-2 px-1">
              {POPULAR_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => runSearch(term, term.includes('₹') || term.includes('balcony') || term.includes('low maintenance') ? 'ai' : 'text')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E5D6] dark:border-[#2B3830] px-2.5 py-1.5 text-xs font-medium text-[#242824] dark:text-[#DCE6DE] hover:border-[#174E38] hover:text-[#174E38] dark:hover:text-[#A9D1B1] transition-colors"
                >
                  <TrendingUp className="h-3 w-3 text-[#4F8A5B]" />
                  {term}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
