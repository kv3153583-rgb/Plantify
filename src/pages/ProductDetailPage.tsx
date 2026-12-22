import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Star,
  Heart,
  ShoppingCart,
  Truck,
  Sun,
  Droplets,
  Thermometer,
  Ruler,
  Sprout,
  Home,
  ShieldCheck,
  Minus,
  Plus,
  ZoomIn,
  Loader2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatINR, getDiscountPercent } from '../data/catalog';
import { Review } from '../types';
import { BotanicalVisual } from '../components/BotanicalVisual';
import { ProductCard } from '../components/ProductCard';

export const ProductDetailPage: React.FC = () => {
  const {
    selectedProductId,
    products,
    navigate,
    deliveryLocation,
    addToCart,
    toggleWishlist,
    isWishlisted,
    loadProductReviews,
    submitReview,
    user,
    isEmailVerified,
    openAuthModal,
    showToast,
  } = useApp();

  const product = products.find((p) => p.id === selectedProductId) || products[0];
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  useEffect(() => {
    setQty(1);
    setActiveImage(0);
    setZoomed(false);
    let mounted = true;
    setLoadingReviews(true);
    loadProductReviews(product.id)
      .then((list) => {
        if (mounted) setReviews(list);
      })
      .finally(() => {
        if (mounted) setLoadingReviews(false);
      });
    return () => {
      mounted = false;
    };
  }, [product.id, loadProductReviews]);

  const galleryItems = [
    { imageUrl: product.imageUrl, visualKey: product.visualKey, label: 'Primary view' },
    { imageUrl: undefined, visualKey: product.visualKey, label: 'Botanical plate' },
  ];

  const discount = getDiscountPercent(product.price, product.originalPrice);
  const saved = isWishlisted(product.id);
  const related = products
    .filter((p) => p.id !== product.id && (p.category === product.category || p.subCategory === product.subCategory))
    .slice(0, 4);

  const handleBuyNow = async () => {
    await addToCart(product.id, qty);
    navigate('cart');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!isEmailVerified) {
      showToast('Please verify your email in your profile before posting a review.', 'info');
      return;
    }
    setSubmittingRev(true);
    try {
      const created = await submitReview(product.id, revRating, revTitle, revComment);
      setReviews((prev) => [created, ...prev]);
      setRevTitle('');
      setRevComment('');
      setRevRating(5);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save review.', 'error');
    } finally {
      setSubmittingRev(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-12">
      <button
        type="button"
        onClick={() => navigate('categories')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4C594D] dark:text-[#A9B9AC] hover:text-[#174E38]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Catalog
      </button>

      {/* Main PDP Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Gallery */}
        <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-24">
          <div
            onClick={() => setZoomed((z) => !z)}
            className="relative overflow-hidden rounded-3xl border border-[#E3ECE1] dark:border-[#233028] cursor-zoom-in"
          >
            <BotanicalVisual
              imageUrl={galleryItems[activeImage].imageUrl}
              visualKey={galleryItems[activeImage].visualKey}
              alt={product.name}
              className="aspect-[4/3] w-full"
              imgClassName={`transition-transform duration-300 ${zoomed ? 'scale-150' : 'scale-100'}`}
            />
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-lg bg-white/90 dark:bg-[#0F1411]/85 px-2.5 py-1 text-xs font-medium text-[#242824] dark:text-[#EDF3EE]">
              <ZoomIn className="h-3.5 w-3.5" />
              {zoomed ? 'Click to reset' : 'Click to zoom'}
            </span>
          </div>

          <div className="flex gap-3">
            {galleryItems.map((g, i) => (
              <button
                key={g.label}
                type="button"
                onClick={() => {
                  setActiveImage(i);
                  setZoomed(false);
                }}
                className={`w-24 overflow-hidden rounded-xl border transition-colors ${
                  activeImage === i
                    ? 'border-[#174E38] ring-2 ring-[#174E38]/20'
                    : 'border-[#E3ECE1] dark:border-[#233028]'
                }`}
              >
                <BotanicalVisual imageUrl={g.imageUrl} visualKey={g.visualKey} alt={g.label} className="aspect-[4/3] w-full" />
              </button>
            ))}
          </div>
        </div>

        {/* Right: Contiguous purchase module */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#4F8A5B]">
              {product.brand} · {product.subCategory}
            </p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#242824] dark:text-[#EDF3EE] [text-wrap:balance]">
              {product.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#242824] dark:text-[#EDF3EE] tabular-nums">
                <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                {product.rating.toFixed(1)}
              </span>
              <span className="tabular-nums">({product.reviewCount} ratings)</span>
              <span aria-hidden="true">·</span>
              <span className={product.inStock ? 'font-medium text-[#174E38] dark:text-[#7EC28C]' : 'text-rose-600'}>
                {product.inStock ? `In stock (${product.stockCount} ready)` : 'Currently unavailable'}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-[#F2F7F1]/60 dark:bg-[#141C17] p-5 space-y-5">
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE]">
                {formatINR(product.price)}
              </span>
              {product.originalPrice > product.price && (
                <>
                  <span className="text-base line-through tabular-nums text-[#7C897D]">
                    {formatINR(product.originalPrice)}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-[#4F8A5B] dark:text-[#7EC28C]">
                    Save {discount}%
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-[#4C594D] dark:text-[#A9B9AC]">Quantity</span>
              <div className="inline-flex items-center rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19]">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-9 w-9 items-center justify-center hover:bg-[#F2F7F1] dark:hover:bg-[#1E2822] rounded-l-xl"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(20, q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-9 w-9 items-center justify-center hover:bg-[#F2F7F1] dark:hover:bg-[#1E2822] rounded-r-xl"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => addToCart(product.id, qty)}
                disabled={!product.inStock}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-[#174E38] bg-white dark:bg-[#161E19] text-sm font-semibold text-[#174E38] dark:text-[#98D4A4] hover:bg-[#F2F7F1] dark:hover:bg-[#1E2B23] transition-colors disabled:opacity-50"
              >
                <ShoppingCart className="h-4 w-4" />
                Add to Cart
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!product.inStock}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#174E38] text-sm font-semibold text-white hover:bg-[#113C2B] transition-colors disabled:opacity-50"
              >
                Buy Now
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#DDE8DA] dark:border-[#233028] text-xs text-[#4C594D] dark:text-[#A9B9AC]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-[#174E38] dark:text-[#7EC28C]" />
                Delivers to <strong className="text-[#242824] dark:text-[#EDF3EE]">{deliveryLocation}</strong> in {product.deliveryDays} days
              </span>
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className={`inline-flex items-center gap-1 font-medium ${saved ? 'text-rose-600' : 'hover:text-rose-600'}`}
              >
                <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
                {saved ? 'Saved' : 'Wishlist'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">Description</h2>
            <p className="text-sm text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">{product.description}</p>
          </div>

          {/* Specifications */}
          <div className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">Specifications</h2>
            <dl className="divide-y divide-[#E3ECE1] dark:divide-[#233028] border-y border-[#E3ECE1] dark:border-[#233028] text-sm">
              {Object.entries(product.specs).map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 py-2.5 gap-3">
                  <dt className="text-[#617062] dark:text-[#8E9F92]">{k}</dt>
                  <dd className="col-span-2 font-medium text-[#242824] dark:text-[#EDF3EE]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Live Plant Care Details */}
      {product.isLivePlant && product.plantInfo && (
        <section className="rounded-3xl border border-[#DCE8D9] dark:border-[#25352B] bg-[#F2F7F1] dark:bg-[#152019] p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#4F8A5B]">Botanical Care Profile</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
              {product.plantInfo.commonName} <span className="italic font-normal text-[#5B685C] dark:text-[#98A89C]">({product.plantInfo.scientificName})</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#161E19] p-4 border border-[#E3ECE1] dark:border-[#233028]">
              <Sun className="h-4.5 w-4.5 text-[#174E38] dark:text-[#7EC28C]" />
              <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92]">Sunlight</p>
              <p className="mt-0.5 text-sm font-medium">{product.plantInfo.sunlight}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161E19] p-4 border border-[#E3ECE1] dark:border-[#233028]">
              <Droplets className="h-4.5 w-4.5 text-[#174E38] dark:text-[#7EC28C]" />
              <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92]">Watering frequency</p>
              <p className="mt-0.5 text-sm font-medium">{product.plantInfo.watering}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161E19] p-4 border border-[#E3ECE1] dark:border-[#233028]">
              <Sprout className="h-4.5 w-4.5 text-[#174E38] dark:text-[#7EC28C]" />
              <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92]">Soil requirements</p>
              <p className="mt-0.5 text-sm font-medium">{product.plantInfo.soil}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161E19] p-4 border border-[#E3ECE1] dark:border-[#233028]">
              <Thermometer className="h-4.5 w-4.5 text-[#174E38] dark:text-[#7EC28C]" />
              <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92]">Temperature range</p>
              <p className="mt-0.5 text-sm font-medium tabular-nums">{product.plantInfo.temperature}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161E19] p-4 border border-[#E3ECE1] dark:border-[#233028]">
              <Ruler className="h-4.5 w-4.5 text-[#174E38] dark:text-[#7EC28C]" />
              <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92]">Plant height</p>
              <p className="mt-0.5 text-sm font-medium">{product.plantInfo.height}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161E19] p-4 border border-[#E3ECE1] dark:border-[#233028]">
              <Home className="h-4.5 w-4.5 text-[#174E38] dark:text-[#7EC28C]" />
              <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92]">Suitability & difficulty</p>
              <p className="mt-0.5 text-sm font-medium">
                {product.plantInfo.suitability} · {product.plantInfo.difficulty}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#161E19] p-5 border border-[#E3ECE1] dark:border-[#233028]">
            <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE] mb-1">Care instructions</p>
            <p className="text-sm text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">
              {product.plantInfo.careInstructions}
            </p>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-[#4C594D] dark:text-[#A9B9AC]">
              <span>Air-purifying: <strong>{product.plantInfo.airPurifying ? 'Yes' : 'No'}</strong></span>
              <span>Pet-friendly: <strong>{product.plantInfo.petFriendly ? 'Yes' : 'Keep out of reach'}</strong></span>
            </div>
          </div>
        </section>
      )}

      {/* Reviews */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5">
          <h2 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">Customer reviews</h2>
          <form onSubmit={handleReviewSubmit} className="mt-4 rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 space-y-3">
            <p className="text-sm font-semibold">Write a review</p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRevRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-0.5"
                >
                  <Star
                    className={`h-5 w-5 ${star <= revRating ? 'text-amber-500 fill-amber-500' : 'text-[#C8D3C7]'}`}
                  />
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              minLength={2}
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Headline (e.g., Lush and healthy arrival)"
              className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
            />
            <textarea
              required
              minLength={5}
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share how this plant or product is doing..."
              className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingRev}
              className="inline-flex items-center gap-2 rounded-xl bg-[#174E38] px-4 py-2 text-sm font-medium text-white hover:bg-[#113C2B] disabled:opacity-60"
            >
              {submittingRev && <Loader2 className="h-4 w-4 animate-spin" />}
              Post Review
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-3">
          {loadingReviews ? (
            <div className="space-y-3">
              <div className="skeleton h-24 rounded-2xl" />
              <div className="skeleton h-24 rounded-2xl" />
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] p-8 text-center text-sm text-[#617062]">
              No reviews yet. Be the first to share your experience.
            </div>
          ) : (
            reviews.map((r) => (
              <article
                key={r.id}
                className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${i < r.rating ? 'text-amber-500 fill-amber-500' : 'text-[#D4DDD3]'}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-[#6B776C] dark:text-[#8E9F92]">
                    {r.createdAt.slice(0, 10)}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold text-[#242824] dark:text-[#EDF3EE]">{r.title}</h3>
                <p className="mt-1 text-sm text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">{r.comment}</p>
                <p className="mt-2 text-xs text-[#617062] dark:text-[#8E9F92] inline-flex items-center gap-1.5">
                  <span>{r.authorName}</span>
                  {r.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 text-[#174E38] dark:text-[#7EC28C]">
                      · <ShieldCheck className="h-3.5 w-3.5" /> Verified buyer
                    </span>
                  )}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      {/* Related products */}
      {related.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            Related & similar recommendations
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-5">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} compact />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
