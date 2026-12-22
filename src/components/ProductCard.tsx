import React from 'react';
import { Heart, ShoppingCart, Star } from 'lucide-react';
import { Product } from '../types';
import { formatINR, getDiscountPercent } from '../data/catalog';
import { useApp } from '../contexts/AppContext';
import { BotanicalVisual } from './BotanicalVisual';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, compact = false }) => {
  const { openProduct, addToCart, toggleWishlist, isWishlisted } = useApp();
  const discount = getDiscountPercent(product.price, product.originalPrice);
  const saved = isWishlisted(product.id);

  return (
    <article className="group flex h-full flex-col rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Media frame */}
      <div className="relative">
        <button
          type="button"
          onClick={() => openProduct(product.id)}
          className="block w-full text-left focus:outline-none"
          aria-label={`View ${product.name}`}
        >
          <BotanicalVisual
            imageUrl={product.imageUrl}
            visualKey={product.visualKey}
            alt={product.name}
            className={`w-full ${compact ? 'aspect-[4/3]' : 'aspect-[4/3]'}`}
            imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 dark:bg-[#0F1411]/85 backdrop-blur-sm transition-colors ${
            saved ? 'text-rose-600' : 'text-[#4A574B] dark:text-[#B8C8BC] hover:text-rose-600'
          }`}
        >
          <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        {/* Quiet unboxed metadata line */}
        <p className="text-xs text-[#617062] dark:text-[#8E9F92] truncate">
          {product.subCategory}
          {product.isLivePlant && product.plantInfo ? ` · ${product.plantInfo.difficulty}` : ''}
        </p>

        <button
          type="button"
          onClick={() => openProduct(product.id)}
          className="mt-1 text-left focus:outline-none"
        >
          <h3 className="text-sm sm:text-[15px] font-semibold leading-snug text-[#242824] dark:text-[#EDF3EE] line-clamp-2 group-hover:text-[#174E38] dark:group-hover:text-[#8BC997] transition-colors">
            {product.name}
          </h3>
        </button>

        {/* Rating & review count */}
        <div className="mt-2 flex items-center gap-1.5 text-xs text-[#4C594D] dark:text-[#A9B9AC]">
          <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0" />
          <span className="font-semibold tabular-nums text-[#242824] dark:text-[#EDF3EE]">{product.rating.toFixed(1)}</span>
          <span className="tabular-nums text-[#6B776C] dark:text-[#8C9E90]">({product.reviewCount})</span>
          <span aria-hidden="true">·</span>
          <span className={product.inStock ? 'text-[#174E38] dark:text-[#7EC28C]' : 'text-rose-600'}>
            {product.inStock ? 'In stock' : 'Out of stock'}
          </span>
        </div>

        {/* Price baseline + Add to cart pushed to bottom */}
        <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-[#F0F4EF] dark:border-[#212D25]">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE]">
                {formatINR(product.price)}
              </span>
              {product.originalPrice > product.price && (
                <span className="text-xs line-through tabular-nums text-[#7C897D]">
                  {formatINR(product.originalPrice)}
                </span>
              )}
            </div>
            {discount > 0 && (
              <p className="text-[11px] font-medium tabular-nums text-[#4F8A5B] dark:text-[#7EC28C]">
                {discount}% off
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!product.inStock}
            onClick={() => addToCart(product.id, 1)}
            aria-label={`Add ${product.name} to cart`}
            className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#174E38] px-3 text-xs font-medium text-white hover:bg-[#113C2B] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>
    </article>
  );
};
