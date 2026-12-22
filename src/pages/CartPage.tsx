import React, { useRef, useState } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  CheckCircle2,
  ShoppingBag,
  MapPin,
  CreditCard,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatINR } from '../data/catalog';
import { Address, Order } from '../types';
import { BotanicalVisual } from '../components/BotanicalVisual';

export const CartPage: React.FC = () => {
  const {
    cart,
    products,
    cartSubtotal,
    cartOriginalTotal,
    cartDeliveryFee,
    cartTotal,
    updateCartQty,
    removeFromCart,
    addresses,
    addAddress,
    placeOrder,
    navigate,
    openProduct,
    user,
    openAuthModal,
  } = useApp();

  const [selectedAddrId, setSelectedAddrId] = useState<string>(addresses[0]?.id || '');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'UPI' | 'CARD'>('COD');
  const [showAddrForm, setShowAddrForm] = useState(addresses.length === 0);
  const [placing, setPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const submittingRef = useRef(false);

  // Quick address form
  const [label, setLabel] = useState('Home');
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [stateName, setStateName] = useState('Karnataka');
  const [postalCode, setPostalCode] = useState('560001');

  const cartItems = cart
    .map((c) => {
      const product = products.find((p) => p.id === c.productId);
      return product ? { ...c, product } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const discountSaved = Math.max(0, cartOriginalTotal - cartSubtotal);
  const activeAddress: Address | undefined =
    addresses.find((a) => a.id === selectedAddrId) || addresses[0];

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await addAddress({
      label,
      fullName,
      phone,
      street,
      city,
      state: stateName,
      postalCode,
      isDefault: addresses.length === 0,
    });
    setShowAddrForm(false);
  };

  const handlePlaceOrder = async () => {
    if (submittingRef.current || placing) return;
    setCheckoutError(null);
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!activeAddress) {
      setShowAddrForm(true);
      setCheckoutError('Please add and select a delivery address before placing your order.');
      return;
    }
    submittingRef.current = true;
    setPlacing(true);
    try {
      const ord = await placeOrder(paymentMethod, activeAddress);
      setConfirmedOrder(ord);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not place your order right now. Your cart has been saved — please try again.';
      setCheckoutError(msg);
    } finally {
      submittingRef.current = false;
      setPlacing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2F7F1] dark:bg-[#1E2B23] text-[#174E38] dark:text-[#86C493]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
          Order #{confirmedOrder.orderNumber} placed
        </h1>
        <p className="text-sm text-[#5B685C] dark:text-[#98A89C]">
          We&apos;ve received your order ({confirmedOrder.items.length} item{confirmedOrder.items.length === 1 ? '' : 's'}) for delivery to {confirmedOrder.shippingAddress.city}. Status is currently <strong className="text-[#174E38] dark:text-[#86C493] capitalize">{confirmedOrder.status}</strong> — you&apos;ll see live updates in your order history.
        </p>
        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 text-left text-sm space-y-2 tabular-nums">
          <div className="flex justify-between text-xs">
            <span className="text-[#617062]">Order ID</span>
            <span className="font-mono text-[#4C594D] dark:text-[#A9B9AC]">{confirmedOrder.id}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#617062]">Payment</span>
            <span className="font-medium">
              {confirmedOrder.paymentMethod === 'COD' ? 'Cash on Delivery' : confirmedOrder.paymentMethod}
              {' · '}
              <span className="capitalize">
                {confirmedOrder.paymentStatus || (confirmedOrder.paymentMethod === 'COD' ? 'pending' : 'paid')}
              </span>
            </span>
          </div>
          <div className="flex justify-between border-t border-[#E3ECE1] dark:border-[#233028] pt-2">
            <span className="text-[#617062]">Subtotal</span>
            <span>{formatINR(confirmedOrder.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#617062]">Delivery</span>
            <span>{confirmedOrder.deliveryFee === 0 ? 'Free' : formatINR(confirmedOrder.deliveryFee)}</span>
          </div>
          <div className="flex justify-between font-bold text-base border-t border-[#E3ECE1] dark:border-[#233028] pt-2">
            <span>Total</span>
            <span>{formatINR(confirmedOrder.total)}</span>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('profile')}
            className="rounded-xl border border-[#174E38] px-5 py-2.5 text-sm font-medium text-[#174E38] dark:text-[#86C493]"
          >
            View Orders
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2F7F1] dark:bg-[#1C2821] text-[#174E38] dark:text-[#86C493]">
          <ShoppingBag className="h-7 w-7" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
          Your Plantify cart is empty
        </h1>
        <p className="text-sm text-[#5B685C] dark:text-[#98A89C]">
          Add healthy indoor plants, organic fertilizers, or handcrafted ceramic pots to begin.
        </p>
        <button
          type="button"
          onClick={() => navigate('categories')}
          className="rounded-xl bg-[#174E38] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#113C2B]"
        >
          Browse Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
          Shopping Cart
        </h1>
        <p className="mt-1 text-sm text-[#5B685C] dark:text-[#98A89C] tabular-nums">
          {cartSubtotal >= 799
            ? 'You unlocked free eco-box delivery.'
            : `Add ${formatINR(799 - cartSubtotal)} more for free delivery.`}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Items */}
        <div className="lg:col-span-7 space-y-3">
          {cartItems.map(({ product, quantity }) => (
            <article
              key={product.id}
              className="flex gap-4 rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4"
            >
              <button
                type="button"
                onClick={() => openProduct(product.id)}
                className="w-24 shrink-0 overflow-hidden rounded-xl"
              >
                <BotanicalVisual
                  imageUrl={product.imageUrl}
                  visualKey={product.visualKey}
                  alt={product.name}
                  className="aspect-[4/3] w-full"
                />
              </button>
              <div className="flex flex-1 flex-col justify-between min-w-0">
                <div>
                  <button
                    type="button"
                    onClick={() => openProduct(product.id)}
                    className="text-left text-sm font-semibold text-[#242824] dark:text-[#EDF3EE] line-clamp-2 hover:text-[#174E38]"
                  >
                    {product.name}
                  </button>
                  <p className="mt-0.5 text-xs text-[#617062] dark:text-[#8E9F92]">{product.subCategory}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-xl border border-[#D4E0D1] dark:border-[#2B3830]">
                    <button
                      type="button"
                      onClick={() => updateCartQty(product.id, quantity - 1)}
                      aria-label="Decrease quantity"
                      className="flex h-8 w-8 items-center justify-center hover:bg-[#F2F7F1] dark:hover:bg-[#1E2822]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-semibold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(product.id, quantity + 1)}
                      aria-label="Increase quantity"
                      className="flex h-8 w-8 items-center justify-center hover:bg-[#F2F7F1] dark:hover:bg-[#1E2822]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold tabular-nums">
                      {formatINR(product.price * quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(product.id)}
                      aria-label="Remove item"
                      className="text-[#7C897D] hover:text-rose-600 p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Summary & Checkout */}
        <div className="lg:col-span-5 space-y-5">
          {/* Address section */}
          <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#174E38] dark:text-[#86C493]" />
                Delivery address
              </h2>
              <button
                type="button"
                onClick={() => setShowAddrForm((v) => !v)}
                className="text-xs font-medium text-[#174E38] dark:text-[#86C493] hover:underline"
              >
                {showAddrForm ? 'Close' : '+ Add new'}
              </button>
            </div>

            {addresses.length > 0 && !showAddrForm && (
              <div className="space-y-2">
                {addresses.map((a) => (
                  <label
                    key={a.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer ${
                      (selectedAddrId || addresses[0].id) === a.id
                        ? 'border-[#174E38] bg-[#F2F7F1]/70 dark:bg-[#1A261E]'
                        : 'border-[#E3ECE1] dark:border-[#233028]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="addr"
                      checked={(selectedAddrId || addresses[0].id) === a.id}
                      onChange={() => setSelectedAddrId(a.id)}
                      className="mt-0.5 accent-[#174E38]"
                    />
                    <span>
                      <strong className="font-semibold text-[#242824] dark:text-[#EDF3EE]">
                        {a.label} · {a.fullName}
                      </strong>
                      <br />
                      {a.street}, {a.city}, {a.state} {a.postalCode}
                      <br />
                      {a.phone}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {showAddrForm && (
              <form onSubmit={handleSaveAddress} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (Home/Work)" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                  <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                </div>
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className="w-full rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                <input required value={street} onChange={(e) => setStreet(e.target.value)} placeholder="House / Flat / Street" className="w-full rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                <div className="grid grid-cols-3 gap-2">
                  <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                  <input required value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                  <input required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="PIN" className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2" />
                </div>
                <button type="submit" className="w-full rounded-lg bg-[#174E38] py-2 font-medium text-white">
                  Save Address
                </button>
              </form>
            )}
          </div>

          {/* Payment & Order Total */}
          <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-[#F2F7F1]/60 dark:bg-[#141C17] p-5 space-y-4">
            <h2 className="text-sm font-semibold inline-flex items-center gap-1.5">
              <CreditCard className="h-4 w-4 text-[#174E38] dark:text-[#86C493]" />
              Payment method
            </h2>
            <div className="grid grid-cols-3 gap-2 text-xs font-medium">
              {(['COD', 'UPI', 'CARD'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`rounded-xl border py-2 transition-colors ${
                    paymentMethod === m
                      ? 'border-[#174E38] bg-[#174E38] text-white'
                      : 'border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19]'
                  }`}
                >
                  {m === 'COD' ? 'Cash' : m}
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#DDE8DA] dark:border-[#233028] pt-3 text-sm tabular-nums">
              <div className="flex justify-between text-[#4C594D] dark:text-[#A9B9AC]">
                <span>Subtotal</span>
                <span>{formatINR(cartSubtotal)}</span>
              </div>
              {discountSaved > 0 && (
                <div className="flex justify-between text-[#4F8A5B] dark:text-[#86C493]">
                  <span>You save</span>
                  <span>−{formatINR(discountSaved)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4C594D] dark:text-[#A9B9AC]">
                <span>Delivery</span>
                <span>{cartDeliveryFee === 0 ? 'Free' : formatINR(cartDeliveryFee)}</span>
              </div>
              <div className="flex justify-between border-t border-[#DDE8DA] dark:border-[#233028] pt-2 text-base font-bold text-[#242824] dark:text-[#EDF3EE]">
                <span>Total</span>
                <span>{formatINR(cartTotal)}</span>
              </div>
            </div>

            {checkoutError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={placing}
              onClick={handlePlaceOrder}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#174E38] text-sm font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
            >
              {placing && <Loader2 className="h-4 w-4 animate-spin" />}
              {placing
                ? 'Placing Order...'
                : user
                  ? `Place Order · ${formatINR(cartTotal)}`
                  : 'Sign in to Checkout'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
