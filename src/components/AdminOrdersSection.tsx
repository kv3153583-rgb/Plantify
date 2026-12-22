import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  Search,
  ShoppingBag,
  XCircle,
  AlertCircle,
  CreditCard,
  Eye,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Order, OrderStatus } from '../types';
import { formatINR } from '../data/catalog';
import { BotanicalVisual } from './BotanicalVisual';

type OrderFilter = 'all' | 'unread' | 'pending' | 'confirmed' | 'delivered' | 'cancelled';

const STATUS_BADGE: Record<OrderStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
  },
  confirmed: {
    label: 'Confirmed',
    className:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300',
  },
  preparing: {
    label: 'Preparing',
    className:
      'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300',
  },
  shipped: {
    label: 'Shipped',
    className:
      'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-300',
  },
  delivered: {
    label: 'Delivered',
    className:
      'border-[#CFE0CC] bg-[#F2F7F1] text-[#174E38] dark:border-[#2B4333] dark:bg-[#1B2C21] dark:text-[#8BC997]',
  },
  cancelled: {
    label: 'Cancelled',
    className:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300',
  },
};

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminOrdersSection: React.FC = () => {
  const {
    adminOrders,
    adminOrdersLoading,
    adminOrdersError,
    unreadOrderCount,
    adminUpdateOrderStatus,
    adminMarkOrderRead,
    adminMarkAllOrdersRead,
    products,
    showToast,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const stats = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let delivered = 0;
    let cancelled = 0;
    let totalSales = 0;

    for (const order of adminOrders) {
      if (order.status === 'pending') pending += 1;
      else if (order.status === 'confirmed' || order.status === 'preparing' || order.status === 'shipped') {
        confirmed += 1;
      } else if (order.status === 'delivered') {
        delivered += 1;
        totalSales += Number(order.total) || 0;
      } else if (order.status === 'cancelled') {
        cancelled += 1;
      }
    }

    return {
      total: adminOrders.length,
      unread: unreadOrderCount,
      pending,
      confirmed,
      delivered,
      cancelled,
      totalSales,
    };
  }, [adminOrders, unreadOrderCount]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminOrders.filter((ord) => {
      if (statusFilter === 'unread' && ord.isRead !== false) return false;
      if (statusFilter === 'pending' && ord.status !== 'pending') return false;
      if (
        statusFilter === 'confirmed' &&
        ord.status !== 'confirmed' &&
        ord.status !== 'preparing' &&
        ord.status !== 'shipped'
      ) {
        return false;
      }
      if (statusFilter === 'delivered' && ord.status !== 'delivered') return false;
      if (statusFilter === 'cancelled' && ord.status !== 'cancelled') return false;

      if (!q) return true;
      const itemNames = ord.items.map((i) => i.name.toLowerCase()).join(' ');
      const customerName = (ord.customerName || ord.shippingAddress?.fullName || '').toLowerCase();
      const phone = (ord.customerPhone || ord.shippingAddress?.phone || '').toLowerCase();
      const city = (ord.shippingAddress?.city || '').toLowerCase();
      const email = (ord.customerEmail || '').toLowerCase();

      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.id.toLowerCase().includes(q) ||
        customerName.includes(q) ||
        phone.includes(q) ||
        city.includes(q) ||
        email.includes(q) ||
        itemNames.includes(q)
      );
    });
  }, [adminOrders, searchQuery, statusFilter]);

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    setBusyId(order.id);
    try {
      await adminUpdateOrderStatus(order, nextStatus);
      setConfirmCancelId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRead = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await adminMarkOrderRead(orderId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark order as read.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await adminMarkAllOrdersRead();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark orders as read.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* In-Dashboard New Order Notification Banner */}
      {stats.unread > 0 && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#174E38]/30 bg-[#F2F7F1] dark:border-[#3D6A4E] dark:bg-[#16271C] px-5 py-4"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#174E38] text-white">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#174E38] dark:text-[#A8DFB3]">
                {stats.unread === 1
                  ? '1 new unread order received'
                  : `${stats.unread} new unread orders received`}
              </p>
              <p className="text-xs text-[#4C594D] dark:text-[#9CB3A1]">
                New orders stay highlighted until you mark them as read or update their status.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('unread')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#174E38] bg-white dark:bg-[#101914] px-3.5 text-xs font-semibold text-[#174E38] dark:text-[#86C493] hover:bg-[#E7F1E5] dark:hover:bg-[#1B2B21]"
            >
              <Eye className="h-3.5 w-3.5" />
              View Unread
            </button>
            <button
              type="button"
              disabled={markingAll}
              onClick={handleMarkAllRead}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#174E38] px-3.5 text-xs font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              Mark All Read
            </button>
          </div>
        </div>
      )}

      {/* 7-KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
            <ShoppingBag className="h-3.5 w-3.5 text-[#174E38] dark:text-[#86C493]" />
            Total Orders
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE]">
            {stats.total}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            stats.unread > 0
              ? 'border-[#174E38]/40 bg-[#F2F7F1] dark:border-[#3D6A4E] dark:bg-[#16271C]'
              : 'border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19]'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
            <BellRing className={`h-3.5 w-3.5 ${stats.unread > 0 ? 'text-rose-600' : 'text-[#6B776C]'}`} />
            New / Unread
          </div>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              stats.unread > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#242824] dark:text-[#EDF3EE]'
            }`}
          >
            {stats.unread}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
            <Clock className="h-3.5 w-3.5 text-amber-600" />
            Pending
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {stats.pending}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
            <CheckCircle2 className="h-3.5 w-3.5 text-sky-600" />
            Confirmed
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-sky-700 dark:text-sky-400">
            {stats.confirmed}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
            <PackageCheck className="h-3.5 w-3.5 text-[#174E38] dark:text-[#86C493]" />
            Delivered
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#174E38] dark:text-[#86C493]">
            {stats.delivered}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
            <XCircle className="h-3.5 w-3.5 text-rose-600" />
            Cancelled
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {stats.cancelled}
          </p>
        </div>

        <div className="col-span-2 sm:col-span-4 xl:col-span-1 rounded-2xl border border-[#CFE0CC] dark:border-[#2B4333] bg-[#F2F7F1] dark:bg-[#16271C] p-4">
          <div className="flex items-center gap-1 text-[11px] font-medium text-[#174E38] dark:text-[#8BC997]">
            <IndianRupee className="h-3.5 w-3.5" />
            Total Sales
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#174E38] dark:text-[#A8DFB3] truncate">
            {formatINR(stats.totalSales)}
          </p>
          <p className="text-[10px] text-[#5B685C] dark:text-[#8CA893]">Delivered orders</p>
        </div>
      </section>

      {/* Search & Filter */}
      <section className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B776C]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, ID, customer name, phone, city, or plant..."
            className="w-full h-11 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] pl-10 pr-4 text-sm focus:border-[#174E38] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${stats.total})` },
              { id: 'unread', label: `Unread (${stats.unread})` },
              { id: 'pending', label: `Pending (${stats.pending})` },
              { id: 'confirmed', label: `Confirmed (${stats.confirmed})` },
              { id: 'delivered', label: `Delivered (${stats.delivered})` },
              { id: 'cancelled', label: `Cancelled (${stats.cancelled})` },
            ] as Array<{ id: OrderFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`h-9 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === f.id
                  ? 'border-[#174E38] bg-[#174E38] text-white'
                  : 'border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] text-[#4C594D] dark:text-[#A9B9AC] hover:border-[#174E38]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {/* Error State */}
      {adminOrdersError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Unable to load live orders</p>
            <p className="text-xs opacity-90 mt-0.5">{adminOrdersError}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {adminOrdersLoading && adminOrders.length === 0 ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-6 animate-pulse space-y-3"
            >
              <div className="h-5 w-48 rounded bg-[#E8F0E6] dark:bg-[#223027]" />
              <div className="h-4 w-72 rounded bg-[#EFF5ED] dark:bg-[#1C2820]" />
              <div className="h-14 w-full rounded-xl bg-[#F4F8F3] dark:bg-[#19231C]" />
            </div>
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] bg-white/60 dark:bg-[#161E19]/60 p-12 text-center space-y-2">
          <Package className="mx-auto h-8 w-8 text-[#7C897D]" />
          <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE]">
            {adminOrders.length === 0
              ? 'No customer orders yet'
              : 'No orders match your current filter'}
          </p>
          <p className="text-xs text-[#617062] dark:text-[#8E9F92]">
            {adminOrders.length === 0
              ? 'As soon as a customer completes checkout, their order will appear here in real time.'
              : 'Try clearing the search query or switching to All orders.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((ord) => {
            const isUnread = ord.isRead === false;
            const isBusy = busyId === ord.id;
            const badge = STATUS_BADGE[ord.status] || STATUS_BADGE.pending;
            const customerName = ord.customerName || ord.shippingAddress?.fullName || 'Customer';
            const customerPhone = ord.customerPhone || ord.shippingAddress?.phone || '';
            const addr = ord.shippingAddress;
            const paymentMethodLabel = ord.paymentMethod === 'COD' ? 'Cash on Delivery' : ord.paymentMethod;
            const paymentStatus = ord.paymentStatus || (ord.paymentMethod === 'COD' ? 'pending' : 'paid');
            const isTerminal = ord.status === 'delivered' || ord.status === 'cancelled';
            const isConfirmingCancel = confirmCancelId === ord.id;

            return (
              <article
                key={ord.id}
                className={`rounded-3xl border bg-white dark:bg-[#161E19] p-5 sm:p-6 space-y-4 transition-colors ${
                  isUnread
                    ? 'border-[#174E38]/50 border-l-4 border-l-[#174E38] bg-[#F7FBF6] dark:bg-[#17241B] dark:border-[#3D6A4E] dark:border-l-[#7CC48A]'
                    : 'border-[#E3ECE1] dark:border-[#233028]'
                }`}
              >
                {/* Top Row: Order # + Status + Total */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-[#242824] dark:text-[#EDF3EE] tabular-nums">
                        Order #{ord.orderNumber}
                      </h3>
                      {isUnread && (
                        <span className="inline-flex items-center rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          New
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#617062] dark:text-[#8E9F92]">
                      {formatDateTime(ord.createdAt)} ·{' '}
                      <span className="font-mono text-[11px]">{ord.id}</span>
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-xl font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE]">
                      {formatINR(ord.total)}
                    </p>
                    <p className="inline-flex items-center gap-1 text-xs text-[#5B685C] dark:text-[#98A89C]">
                      <CreditCard className="h-3.5 w-3.5 text-[#4F8A5B]" />
                      {paymentMethodLabel} ·{' '}
                      <span className="capitalize font-medium">{paymentStatus}</span>
                    </p>
                  </div>
                </div>

                {/* Customer + Delivery Address */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-[#EDF3EC] dark:border-[#202C24] bg-[#FBFDFB] dark:bg-[#121915] p-3.5 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#242824] dark:text-[#EDF3EE]">{customerName}</p>
                    {customerPhone && (
                      <a
                        href={`tel:${customerPhone}`}
                        className="inline-flex items-center gap-1.5 text-[#174E38] dark:text-[#86C493] hover:underline font-medium"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {customerPhone}
                      </a>
                    )}
                    {ord.customerEmail && (
                      <p className="text-[#617062] dark:text-[#8E9F92] break-all">{ord.customerEmail}</p>
                    )}
                  </div>
                  <div className="flex items-start gap-2 text-[#4C594D] dark:text-[#A9B9AC]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#174E38] dark:text-[#86C493]" />
                    <p className="leading-relaxed">
                      {addr
                        ? `${addr.label ? `${addr.label} · ` : ''}${addr.street}, ${addr.city}, ${addr.state} ${addr.postalCode}`
                        : 'Address not available'}
                    </p>
                  </div>
                </div>

                {/* Ordered Plants */}
                <div className="space-y-2">
                  {ord.items.map((item, idx) => {
                    const liveProd = products.find((p) => p.id === item.productId);
                    const thumb = item.imageUrl || liveProd?.imageUrl;
                    return (
                      <div
                        key={`${ord.id}-${item.productId}-${idx}`}
                        className="flex items-center gap-3 rounded-xl border border-[#EDF3EC] dark:border-[#202C24] px-3 py-2 text-xs"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E3ECE1] dark:border-[#25352B]">
                          <BotanicalVisual
                            imageUrl={thumb}
                            visualKey={item.visualKey || liveProd?.visualKey || 'monstera'}
                            alt={item.name}
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#242824] dark:text-[#EDF3EE] truncate">
                            {item.name}
                          </p>
                          <p className="text-[#617062] dark:text-[#8E9F92] tabular-nums">
                            {formatINR(item.price)} × {item.quantity}
                            <span className="ml-2 font-mono text-[10px] opacity-75">
                              ({item.productId})
                            </span>
                          </p>
                        </div>
                        <span className="font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE] shrink-0">
                          {formatINR(item.price * item.quantity)}
                        </span>
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap justify-end gap-x-5 gap-y-1 pt-1 text-xs tabular-nums text-[#5B685C] dark:text-[#98A89C]">
                    <span>Subtotal: {formatINR(ord.subtotal)}</span>
                    <span>
                      Delivery: {ord.deliveryFee === 0 ? 'Free' : formatINR(ord.deliveryFee)}
                    </span>
                    <span className="font-bold text-[#242824] dark:text-[#EDF3EE]">
                      Total: {formatINR(ord.total)}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EDF3EC] dark:border-[#202C24] pt-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMarkRead(ord.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#174E38] bg-white dark:bg-[#101914] px-3.5 text-xs font-semibold text-[#174E38] dark:text-[#86C493] hover:bg-[#F2F7F1] dark:hover:bg-[#1B2B21] disabled:opacity-60"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark as Read
                      </button>
                    )}

                    {ord.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(ord, 'confirmed')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#174E38] px-4 text-xs font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Order
                      </button>
                    )}

                    {(ord.status === 'confirmed' ||
                      ord.status === 'preparing' ||
                      ord.status === 'shipped') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(ord, 'delivered')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#174E38] px-4 text-xs font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Mark Delivered
                      </button>
                    )}

                    {isTerminal && (
                      <span className="text-xs font-medium text-[#617062] dark:text-[#8E9F92]">
                        {ord.status === 'delivered'
                          ? 'Completed — order history locked.'
                          : 'Cancelled — order history locked.'}
                      </span>
                    )}
                  </div>

                  {!isTerminal && (
                    <div className="flex flex-wrap items-center gap-2">
                      {isConfirmingCancel ? (
                        <>
                          <span className="text-xs text-[#5B685C] dark:text-[#98A89C]">
                            Confirm cancel?
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(ord, 'cancelled')}
                            className="inline-flex h-9 items-center gap-1 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                          >
                            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Yes, Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCancelId(null)}
                            className="h-9 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 text-xs font-medium"
                          >
                            Keep
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmCancelId(ord.id)}
                          className="h-9 rounded-xl border border-rose-200 dark:border-rose-900 px-3.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
