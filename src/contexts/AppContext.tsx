import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  setPersistence,
  browserLocalPersistence,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  testConnection,
  handleFirestoreError,
  OperationType,
  isDefaultAdminEmail,
} from '../lib/firebase';
import { fetchJson } from '../lib/apiClient';
import {
  Address,
  AdminCatalogItem,
  AppNotification,
  CarePlant,
  CartEntry,
  CatalogProductOverride,
  CategoryId,
  GrowthLog,
  Order,
  OrderPaymentStatus,
  OrderStatus,
  PlantDiagnosis,
  Product,
  Review,
  RouteView,
  SmartSearchResponse,
} from '../types';
import { INITIAL_SEED_REVIEWS, PRODUCTS } from '../data/catalog';

const STORAGE_KEYS = {
  cart: 'plantify_cart_v1',
  wishlist: 'plantify_wishlist_v1',
  recentViewed: 'plantify_recent_viewed_v1',
  recentSearches: 'plantify_recent_searches_v1',
  location: 'plantify_location_v1',
  theme: 'plantify_theme_v1',
  scans: 'plantify_scans_v1',
  carePlants: 'plantify_care_plants_v1',
  addresses: 'plantify_addresses_v1',
  orders: 'plantify_orders_v1',
  notifications: 'plantify_notifications_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100) || `id_${Date.now()}`;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'error';
}

interface AppContextValue {
  // Navigation
  route: RouteView;
  navigate: (route: RouteView, opts?: { productId?: string; category?: CategoryId | 'all'; subCategory?: string }) => void;
  selectedProductId: string | null;
  selectedCategory: CategoryId | 'all';
  selectedSubCategory: string;
  setCategoryFilter: (cat: CategoryId | 'all', sub?: string) => void;
  searchResult: SmartSearchResponse | null;
  setSearchResult: (res: SmartSearchResponse | null) => void;
  openProduct: (productId: string) => void;

  // Theme & Location
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  deliveryLocation: string;
  setDeliveryLocation: (loc: string) => void;

  // Auth
  user: User | null;
  authReady: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  adminStatusChecked: boolean;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  authModalOpen: boolean;
  openAuthModal: (tab?: 'login' | 'register' | 'reset') => void;
  closeAuthModal: () => void;
  authModalTab: 'login' | 'register' | 'reset';
  signInWithGoogle: () => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  refreshUserAuth: () => Promise<void>;
  logout: () => Promise<void>;
  updateUserDisplayProfile: (displayName: string, photoURL?: string) => Promise<void>;

  // Catalog & History
  products: Product[];
  allCatalogItems: AdminCatalogItem[];
  catalogLoaded: boolean;
  adminSaveProduct: (item: Partial<Product> & { id: string; name: string; category: CategoryId; subCategory: string; price: number; originalPrice: number; stockCount: number; inStock: boolean; description: string }, isCustom?: boolean) => Promise<void>;
  adminDeleteProduct: (productId: string) => Promise<void>;
  adminRestoreProduct: (productId: string) => Promise<void>;
  adminResetProduct: (productId: string) => Promise<void>;
  recentlyViewedIds: string[];
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;

  // Cart & Wishlist
  cart: CartEntry[];
  cartCount: number;
  cartSubtotal: number;
  cartOriginalTotal: number;
  cartDeliveryFee: number;
  cartTotal: number;
  addToCart: (productId: string, qty?: number) => Promise<void>;
  updateCartQty: (productId: string, qty: number) => Promise<void>;
  removeFromCart: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  wishlist: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  isWishlisted: (productId: string) => boolean;

  // Addresses & Orders
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id' | 'uid' | 'createdAt'>) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
  orders: Order[];
  adminOrders: Order[];
  adminOrdersLoading: boolean;
  adminOrdersError: string | null;
  unreadOrderCount: number;
  placeOrder: (paymentMethod: 'COD' | 'UPI' | 'CARD', address: Address) => Promise<Order>;
  cancelOrder: (orderId: string) => Promise<void>;
  adminUpdateOrderStatus: (order: Order, nextStatus: OrderStatus) => Promise<void>;
  adminMarkOrderRead: (orderId: string) => Promise<void>;
  adminMarkAllOrdersRead: () => Promise<void>;

  // AI Scans
  scans: PlantDiagnosis[];
  saveScan: (scan: PlantDiagnosis) => Promise<void>;
  deleteScan: (scanId: string) => Promise<void>;

  // Plant Care Assistant
  carePlants: CarePlant[];
  addCarePlant: (plant: Omit<CarePlant, 'id' | 'uid' | 'growthLogs' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateCarePlant: (plantId: string, patch: Partial<CarePlant>) => Promise<void>;
  deleteCarePlant: (plantId: string) => Promise<void>;
  markWatered: (plantId: string) => Promise<void>;
  markFertilized: (plantId: string) => Promise<void>;
  addGrowthLog: (plantId: string, heightCm: number, note: string) => Promise<void>;

  // Reviews
  loadProductReviews: (productId: string) => Promise<Review[]>;
  submitReview: (productId: string, rating: number, title: string, comment: string) => Promise<Review>;

  // Notifications
  notifications: AppNotification[];
  unreadCount: number;
  markAllNotificationsRead: () => Promise<void>;

  // Toast
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<RouteView>('home');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('All');
  const [searchResult, setSearchResult] = useState<SmartSearchResponse | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => readLocal<'light' | 'dark'>(STORAGE_KEYS.theme, 'light'));
  const [deliveryLocation, setDeliveryLocationState] = useState<string>(() =>
    readLocal<string>(STORAGE_KEYS.location, 'Bengaluru 560001')
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminStatusChecked, setAdminStatusChecked] = useState(false);
  const [catalogOverrides, setCatalogOverrides] = useState<Record<string, CatalogProductOverride>>({});
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'reset'>('login');

  const [cart, setCart] = useState<CartEntry[]>(() => readLocal<CartEntry[]>(STORAGE_KEYS.cart, []));
  const [wishlist, setWishlist] = useState<string[]>(() => readLocal<string[]>(STORAGE_KEYS.wishlist, []));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    readLocal<string[]>(STORAGE_KEYS.recentViewed, ['monstera-deliciosa', 'snake-plant-laurentii', 'artisan-ceramic-trio'])
  );
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readLocal<string[]>(STORAGE_KEYS.recentSearches, ['Indoor plants under ₹500', 'Low maintenance plant'])
  );

  const [addresses, setAddresses] = useState<Address[]>(() => readLocal<Address[]>(STORAGE_KEYS.addresses, []));
  const [orders, setOrders] = useState<Order[]>(() => readLocal<Order[]>(STORAGE_KEYS.orders, []));
  const [scans, setScans] = useState<PlantDiagnosis[]>(() => readLocal<PlantDiagnosis[]>(STORAGE_KEYS.scans, []));
  const [carePlants, setCarePlants] = useState<CarePlant[]>(() =>
    readLocal<CarePlant[]>(STORAGE_KEYS.carePlants, [
      {
        id: 'sample-monstera',
        uid: 'local',
        nickname: 'Living Room Monstera',
        species: 'Monstera deliciosa',
        location: 'Bright window corner',
        wateringIntervalDays: 6,
        fertilizerIntervalDays: 21,
        lastWateredDate: new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10),
        lastFertilizedDate: new Date(Date.now() - 18 * 86400000).toISOString().slice(0, 10),
        notes: 'New fenestrated leaf unfurling nicely.',
        growthLogs: [
          {
            id: 'log-1',
            date: new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10),
            heightCm: 54,
            note: 'Repotted into ceramic planter with coco-peat blend.',
          },
          {
            id: 'log-2',
            date: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
            heightCm: 59,
            note: 'Added moss pole support and wiped leaves.',
          },
        ],
      },
      {
        id: 'sample-tulsi',
        uid: 'local',
        nickname: 'Balcony Tulsi',
        species: 'Ocimum tenuiflorum',
        location: 'East balcony rail',
        wateringIntervalDays: 2,
        fertilizerIntervalDays: 14,
        lastWateredDate: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
        lastFertilizedDate: new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10),
        notes: 'Loves 4 hours of morning sunlight.',
        growthLogs: [],
      },
    ])
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    readLocal<AppNotification[]>(STORAGE_KEYS.notifications, [
      {
        id: 'welcome-notif',
        title: 'Welcome to Plantify',
        body: 'Try AI Plant Doctor or add your home plants to track watering and fertilizer schedules.',
        type: 'system',
        read: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'care-reminder-tulsi',
        title: 'Watering due today',
        body: 'Balcony Tulsi is scheduled for light morning watering.',
        type: 'care',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ])
  );

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [adminOrdersLoading, setAdminOrdersLoading] = useState(false);
  const [adminOrdersError, setAdminOrdersError] = useState<string | null>(null);
  const seenAdminOrderIdsRef = React.useRef<Set<string> | null>(null);

  const unreadOrderCount = useMemo(
    () => adminOrders.filter((o) => o.isRead === false).length,
    [adminOrders]
  );

  const mapOrderDoc = useCallback((id: string, data: Record<string, unknown>): Order => {
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const shipping = (data.shippingAddress || {}) as Record<string, unknown>;
    const rawStatus = typeof data.status === 'string' ? data.status : 'pending';
    const validStatuses: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
    const status: OrderStatus = validStatuses.includes(rawStatus as OrderStatus)
      ? (rawStatus as OrderStatus)
      : 'pending';
    const rawPayStatus = typeof data.paymentStatus === 'string' ? data.paymentStatus : '';
    const paymentMethod: 'COD' | 'UPI' | 'CARD' =
      data.paymentMethod === 'UPI' || data.paymentMethod === 'CARD' ? data.paymentMethod : 'COD';
    const paymentStatus: OrderPaymentStatus =
      rawPayStatus === 'paid' || rawPayStatus === 'refunded' || rawPayStatus === 'pending'
        ? rawPayStatus
        : paymentMethod === 'COD'
        ? 'pending'
        : 'paid';
    return {
      id,
      uid: String(data.uid || ''),
      orderNumber: String(data.orderNumber || id),
      items: rawItems.map((it) => {
        const rec = (it || {}) as Record<string, unknown>;
        return {
          productId: String(rec.productId || ''),
          name: String(rec.name || 'Item'),
          price: Number(rec.price) || 0,
          quantity: Math.max(1, Number(rec.quantity) || 1),
          imageUrl: typeof rec.imageUrl === 'string' && rec.imageUrl ? rec.imageUrl : undefined,
          visualKey: String(rec.visualKey || 'monstera'),
        };
      }),
      subtotal: Number(data.subtotal) || 0,
      discount: Number(data.discount) || 0,
      deliveryFee: Number(data.deliveryFee) || 0,
      total: Number(data.total) || 0,
      paymentMethod,
      paymentStatus,
      shippingAddress: {
        label: String(shipping.label || 'Home'),
        fullName: String(shipping.fullName || data.customerName || 'Customer'),
        phone: String(shipping.phone || data.customerPhone || ''),
        street: String(shipping.street || ''),
        city: String(shipping.city || ''),
        state: String(shipping.state || ''),
        postalCode: String(shipping.postalCode || ''),
      },
      customerName: String(data.customerName || shipping.fullName || 'Customer'),
      customerPhone: String(data.customerPhone || shipping.phone || ''),
      customerEmail: typeof data.customerEmail === 'string' ? data.customerEmail : undefined,
      status,
      isRead: typeof data.isRead === 'boolean' ? data.isRead : true,
      readAt: data.readAt ? toIsoString(data.readAt) : undefined,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  }, []);

  const showToast = useCallback((text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = String(Date.now());
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  // Sync theme to documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    writeLocal(STORAGE_KEYS.theme, theme);
  }, [theme]);

  // Firestore connection check on mount
  useEffect(() => {
    testConnection();
  }, []);

  // Real-time public catalog subscription (merges admin updates immediately across desktop & mobile)
  useEffect(() => {
    const q = query(collection(db, 'catalogProducts'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, CatalogProductOverride> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          next[d.id] = {
            id: d.id,
            name: String(data.name || ''),
            brand: typeof data.brand === 'string' ? data.brand : undefined,
            category: data.category,
            subCategory: String(data.subCategory || 'General'),
            price: Number(data.price) || 0,
            originalPrice: Number(data.originalPrice) || Number(data.price) || 0,
            inStock: Boolean(data.inStock),
            stockCount: Number(data.stockCount) || 0,
            description: String(data.description || ''),
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
            visualKey: typeof data.visualKey === 'string' ? data.visualKey : undefined,
            isLivePlant: Boolean(data.isLivePlant),
            isCustom: Boolean(data.isCustom),
            isDeleted: Boolean(data.isDeleted),
            deliveryDays: Number(data.deliveryDays) || 4,
            rating: Number(data.rating) || 4.6,
            reviewCount: Number(data.reviewCount) || 0,
            tags: Array.isArray(data.tags) ? data.tags : undefined,
            sections: Array.isArray(data.sections) ? data.sections : undefined,
            plantInfo: data.plantInfo && typeof data.plantInfo === 'object' ? data.plantInfo : undefined,
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
            updatedAt: data.updatedAt ? toIsoString(data.updatedAt) : undefined,
          };
        });
        setCatalogOverrides(next);
        setCatalogLoaded(true);
      },
      (err) => {
        console.warn('Catalog live sync warning (seed catalog retained):', err);
        setCatalogLoaded(true);
      }
    );
    return unsub;
  }, []);

  const allCatalogItems = useMemo<AdminCatalogItem[]>(() => {
    const seedIds = new Set(PRODUCTS.map((p) => p.id));
    const mergedSeeds: AdminCatalogItem[] = PRODUCTS.map((seed) => {
      const ov = catalogOverrides[seed.id];
      if (!ov) return { ...seed, isCustom: false, isModified: false, isDeleted: false };
      return {
        ...seed,
        name: ov.name || seed.name,
        brand: ov.brand ?? seed.brand,
        category: ov.category || seed.category,
        subCategory: ov.subCategory || seed.subCategory,
        price: ov.price,
        originalPrice: ov.originalPrice,
        inStock: ov.inStock,
        stockCount: ov.stockCount,
        description: ov.description || seed.description,
        imageUrl: ov.imageUrl !== undefined ? (ov.imageUrl || undefined) : seed.imageUrl,
        visualKey: ov.visualKey || seed.visualKey,
        isLivePlant: ov.isLivePlant !== undefined ? ov.isLivePlant : seed.isLivePlant,
        deliveryDays: ov.deliveryDays ?? seed.deliveryDays,
        tags: ov.tags ?? seed.tags,
        sections: ov.sections ?? seed.sections,
        plantInfo: ov.plantInfo ?? seed.plantInfo,
        isCustom: false,
        isModified: true,
        isDeleted: Boolean(ov.isDeleted),
      };
    });

    const customItems: AdminCatalogItem[] = Object.values(catalogOverrides)
      .filter((ov) => !seedIds.has(ov.id))
      .map((ov) => ({
        id: ov.id,
        name: ov.name,
        brand: ov.brand || 'Plantify Nursery',
        category: ov.category,
        subCategory: ov.subCategory || 'General',
        price: ov.price,
        originalPrice: ov.originalPrice,
        rating: ov.rating ?? 4.7,
        reviewCount: ov.reviewCount ?? 0,
        inStock: ov.inStock,
        stockCount: ov.stockCount,
        description: ov.description,
        specs: { Category: ov.subCategory || ov.category, Brand: ov.brand || 'Plantify Nursery' },
        tags: ov.tags || [ov.category, ov.subCategory.toLowerCase()],
        imageUrl: ov.imageUrl || undefined,
        visualKey: ov.visualKey || (ov.category === 'plants' ? 'monstera' : ov.category === 'seeds' ? 'seeds' : ov.category === 'pots' ? 'ceramic-pots' : ov.category === 'fertilizers' ? 'fertilizer' : ov.category === 'medicines' ? 'medicine' : 'tools'),
        isLivePlant: ov.isLivePlant ?? ov.category === 'plants',
        plantInfo: ov.plantInfo,
        badges: ['New Arrival'],
        sections: ov.sections || ['recommended', 'new-arrivals'],
        deliveryDays: ov.deliveryDays || 4,
        isCustom: true,
        isModified: false,
        isDeleted: Boolean(ov.isDeleted),
      }));

    return [...customItems, ...mergedSeeds];
  }, [catalogOverrides]);

  const products = useMemo<Product[]>(
    () => allCatalogItems.filter((item) => !item.isDeleted),
    [allCatalogItems]
  );

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  const verifyAdminWithServer = useCallback(async (fbUser: User | null) => {
    if (!fbUser) {
      setIsAdmin(false);
      setAdminStatusChecked(true);
      return;
    }
    const verifiedDefaultAdmin = Boolean(isDefaultAdminEmail(fbUser.email) && fbUser.emailVerified);
    if (verifiedDefaultAdmin) {
      setIsAdmin(true);
    }
    try {
      const token = await fbUser.getIdToken();
      const data = await fetchJson<{ isAdmin?: boolean }>(
        '/api/admin/status',
        { headers: { Authorization: `Bearer ${token}` } },
        15000
      );
      setIsAdmin(Boolean(data.isAdmin || verifiedDefaultAdmin));
    } catch {
      setIsAdmin(verifiedDefaultAdmin);
    } finally {
      setAdminStatusChecked(true);
    }
  }, []);

  // Persist local fallbacks
  useEffect(() => writeLocal(STORAGE_KEYS.cart, cart), [cart]);
  useEffect(() => writeLocal(STORAGE_KEYS.wishlist, wishlist), [wishlist]);
  useEffect(() => writeLocal(STORAGE_KEYS.recentViewed, recentlyViewedIds), [recentlyViewedIds]);
  useEffect(() => writeLocal(STORAGE_KEYS.recentSearches, recentSearches), [recentSearches]);
  useEffect(() => writeLocal(STORAGE_KEYS.location, deliveryLocation), [deliveryLocation]);
  useEffect(() => writeLocal(STORAGE_KEYS.addresses, addresses), [addresses]);
  useEffect(() => writeLocal(STORAGE_KEYS.orders, orders), [orders]);
  useEffect(() => writeLocal(STORAGE_KEYS.scans, scans), [scans]);
  useEffect(() => writeLocal(STORAGE_KEYS.carePlants, carePlants), [carePlants]);
  useEffect(() => writeLocal(STORAGE_KEYS.notifications, notifications), [notifications]);

  // Real-time customer orders subscription (syncs admin status changes live into Profile > Orders)
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const q = query(collection(db, 'users', uid, 'orders'), where('uid', '==', uid), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
        setOrders(list);
      },
      (err) => {
        console.warn('[PLANTIFY Orders] Real-time customer listener error:', err.message);
      }
    );
    return () => unsub();
  }, [authReady, user, mapOrderDoc]);

  // Real-time admin orders subscription (strictly gated on verified admin identity)
  useEffect(() => {
    const canListenAdminOrders = Boolean(
      authReady && user && user.emailVerified && (isAdmin || isDefaultAdminEmail(user.email))
    );
    if (!canListenAdminOrders) {
      setAdminOrders([]);
      setAdminOrdersLoading(false);
      setAdminOrdersError(null);
      seenAdminOrderIdsRef.current = null;
      return;
    }

    setAdminOrdersLoading(true);
    setAdminOrdersError(null);
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(150));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>));
        if (seenAdminOrderIdsRef.current === null) {
          seenAdminOrderIdsRef.current = new Set(list.map((o) => o.id));
        } else {
          const freshUnread = list.filter(
            (o) => o.isRead === false && !seenAdminOrderIdsRef.current!.has(o.id)
          );
          if (freshUnread.length > 0) {
            const latest = freshUnread[0];
            showToast(
              freshUnread.length === 1
                ? `New order #${latest.orderNumber} from ${latest.customerName || 'Customer'}`
                : `${freshUnread.length} new orders received!`,
              'info'
            );
          }
          list.forEach((o) => seenAdminOrderIdsRef.current!.add(o.id));
        }
        setAdminOrders(list);
        setAdminOrdersLoading(false);
        setAdminOrdersError(null);
      },
      (err) => {
        console.error('[PLANTIFY Admin Orders] Listener error:', err);
        setAdminOrdersError(
          err.message.includes('permission')
            ? 'You do not have permission to view store orders. Ensure your admin email is verified and Firestore rules are deployed.'
            : 'Could not sync live orders right now. Please check your connection and try again.'
        );
        setAdminOrdersLoading(false);
      }
    );
    return () => unsub();
  }, [authReady, user, isAdmin, mapOrderDoc, showToast]);

  // Auth listener + hydrate cloud records
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      setAdminStatusChecked(false);
      await verifyAdminWithServer(fbUser);

      if (!fbUser) return;

      try {
        const uid = fbUser.uid;
        // Load profile if exists
        const profileRef = doc(db, 'users', uid);
        const profileSnap = await getDoc(profileRef);
        if (profileSnap.exists()) {
          const data = profileSnap.data();
          if (typeof data.defaultLocation === 'string' && data.defaultLocation) {
            setDeliveryLocationState(data.defaultLocation);
          }
          if (data.themePreference === 'dark' || data.themePreference === 'light') {
            setTheme(data.themePreference);
          }
        } else if (fbUser.emailVerified) {
          await setDoc(profileRef, {
            uid,
            displayName: (fbUser.displayName || fbUser.email?.split('@')[0] || 'Plant Lover').slice(0, 100),
            email: (fbUser.email || '').slice(0, 200),
            photoURL: (fbUser.photoURL || '').slice(0, 2000),
            defaultLocation: deliveryLocation.slice(0, 120),
            themePreference: theme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Load user subcollections in parallel with strict owner where/limit bounds
        const [cartSnap, wishSnap, addrSnap, orderSnap, scanSnap, careSnap, notifSnap] = await Promise.all([
          getDocs(query(collection(db, 'users', uid, 'cart'), where('uid', '==', uid), limit(50))),
          getDocs(query(collection(db, 'users', uid, 'wishlist'), where('uid', '==', uid), limit(80))),
          getDocs(query(collection(db, 'users', uid, 'addresses'), where('uid', '==', uid), limit(20))),
          getDocs(query(collection(db, 'users', uid, 'orders'), where('uid', '==', uid), limit(40))),
          getDocs(query(collection(db, 'users', uid, 'scans'), where('uid', '==', uid), limit(30))),
          getDocs(query(collection(db, 'users', uid, 'carePlants'), where('uid', '==', uid), limit(50))),
          getDocs(query(collection(db, 'users', uid, 'notifications'), where('uid', '==', uid), limit(30))),
        ]);

        if (!cartSnap.empty) {
          setCart(cartSnap.docs.map((d) => ({ productId: d.data().productId, quantity: d.data().quantity })));
        }
        if (!wishSnap.empty) {
          setWishlist(wishSnap.docs.map((d) => d.data().productId));
        }
        if (!addrSnap.empty) {
          setAddresses(
            addrSnap.docs.map((d) => ({
              id: d.id,
              uid: d.data().uid,
              label: d.data().label,
              fullName: d.data().fullName,
              phone: d.data().phone,
              street: d.data().street,
              city: d.data().city,
              state: d.data().state,
              postalCode: d.data().postalCode,
              isDefault: Boolean(d.data().isDefault),
              createdAt: toIsoString(d.data().createdAt),
            }))
          );
        }
        if (!orderSnap.empty) {
          setOrders(
            orderSnap.docs
              .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
          );
        }
        if (!scanSnap.empty) {
          setScans(
            scanSnap.docs
              .map((d) => ({
                id: d.id,
                isClear: Boolean(d.data().isClear),
                identifiedPlant: d.data().identifiedPlant,
                scientificName: d.data().scientificName || '',
                isHealthy: Boolean(d.data().isHealthy),
                possibleDisease: d.data().possibleDisease,
                confidenceScore: Number(d.data().confidenceScore) || 0,
                symptoms: d.data().symptoms || [],
                possibleCauses: d.data().possibleCauses || [],
                treatment: d.data().treatment || [],
                prevention: d.data().prevention || [],
                matchedProductIds: d.data().matchedProductIds || [],
                disclaimer: d.data().disclaimer || '',
                thumbnailDataUrl: d.data().thumbnailDataUrl,
                createdAt: toIsoString(d.data().createdAt),
              }))
              .sort((a, b) => ((b.createdAt || '') > (a.createdAt || '') ? 1 : -1))
          );
        }
        if (!careSnap.empty) {
          setCarePlants(
            careSnap.docs.map((d) => ({
              id: d.id,
              uid: d.data().uid,
              nickname: d.data().nickname,
              species: d.data().species,
              location: d.data().location,
              imageThumb: d.data().imageThumb,
              wateringIntervalDays: Number(d.data().wateringIntervalDays) || 7,
              fertilizerIntervalDays: Number(d.data().fertilizerIntervalDays) || 30,
              lastWateredDate: d.data().lastWateredDate,
              lastFertilizedDate: d.data().lastFertilizedDate,
              notes: d.data().notes || '',
              growthLogs: Array.isArray(d.data().growthLogs) ? d.data().growthLogs : [],
              createdAt: toIsoString(d.data().createdAt),
              updatedAt: toIsoString(d.data().updatedAt),
            }))
          );
        }
        if (!notifSnap.empty) {
          setNotifications(
            notifSnap.docs.map((d) => ({
              id: d.id,
              title: d.data().title,
              body: d.data().body,
              type: d.data().type || 'system',
              read: Boolean(d.data().read),
              createdAt: toIsoString(d.data().createdAt),
            }))
          );
        }
      } catch (err) {
        console.warn('Cloud sync warning (guest state kept):', err);
      }
    });
    return unsub;
  }, [verifyAdminWithServer]);

  const canCloudWrite = useCallback(() => Boolean(auth.currentUser && auth.currentUser.emailVerified), []);

  const navigate = useCallback(
    (next: RouteView, opts?: { productId?: string; category?: CategoryId | 'all'; subCategory?: string }) => {
      if (opts?.productId) setSelectedProductId(opts.productId);
      if (opts?.category !== undefined) setSelectedCategory(opts.category);
      if (opts?.subCategory !== undefined) setSelectedSubCategory(opts.subCategory);
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const openProduct = useCallback((productId: string) => {
    setSelectedProductId(productId);
    setRecentlyViewedIds((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 12));
    setRoute('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const setCategoryFilter = useCallback((cat: CategoryId | 'all', sub = 'All') => {
    setSelectedCategory(cat);
    setSelectedSubCategory(sub);
    setRoute('categories');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (canCloudWrite() && auth.currentUser) {
        updateDoc(doc(db, 'users', auth.currentUser.uid), {
          themePreference: next,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return next;
    });
  }, [canCloudWrite]);

  const setDeliveryLocation = useCallback(
    (loc: string) => {
      const clean = loc.trim().slice(0, 120);
      if (!clean) return;
      setDeliveryLocationState(clean);
      if (canCloudWrite() && auth.currentUser) {
        updateDoc(doc(db, 'users', auth.currentUser.uid), {
          defaultLocation: clean,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      showToast(`Delivery location updated to ${clean}`, 'info');
    },
    [canCloudWrite, showToast]
  );

  const openAuthModal = useCallback((tab: 'login' | 'register' | 'reset' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const signInWithGoogle = useCallback(async () => {
    await setPersistence(auth, browserLocalPersistence);
    const res = await signInWithPopup(auth, googleProvider);
    showToast(`Welcome back, ${res.user.displayName || 'friend'}!`);
    setAuthModalOpen(false);
  }, [showToast]);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
      }
      await sendEmailVerification(cred.user);
      showToast('Account created! Please verify your email to enable cloud sync.', 'info');
      setAuthModalOpen(false);
    },
    [showToast]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      showToast(`Signed in as ${cred.user.displayName || cred.user.email}`);
      setAuthModalOpen(false);
    },
    [showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Verification link sent to your inbox.', 'info');
  }, [showToast]);

  const sendPasswordReset = useCallback(
    async (email: string) => {
      await sendPasswordResetEmail(auth, email.trim());
      showToast('Password reset link sent to your email.', 'info');
    },
    [showToast]
  );

  const refreshUserAuth = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    await verifyAdminWithServer(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      showToast('Email verified! Cloud sync is now active.');
    } else {
      showToast('Email is not verified yet. Please check your inbox.', 'info');
    }
  }, [showToast, verifyAdminWithServer]);

  const logout = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out of Plantify.', 'info');
  }, [showToast]);

  const updateUserDisplayProfile = useCallback(
    async (displayName: string, photoURL?: string) => {
      if (!auth.currentUser) return;
      const cleanName = displayName.trim().slice(0, 100);
      const cleanPhoto = photoURL?.trim().slice(0, 2000) || auth.currentUser.photoURL || '';
      await updateProfile(auth.currentUser, { displayName: cleanName, photoURL: cleanPhoto || undefined });
      if (canCloudWrite()) {
        try {
          await updateDoc(doc(db, 'users', auth.currentUser.uid), {
            displayName: cleanName,
            photoURL: cleanPhoto,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
        }
      }
      showToast('Profile updated.');
    },
    [canCloudWrite, showToast]
  );

  const addRecentSearch = useCallback((q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setRecentSearches((prev) => [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 8));
  }, []);

  const clearRecentSearches = useCallback(() => setRecentSearches([]), []);

  // Admin Catalog Mutations (verified by server /api/admin/validate-product + enforced by Firestore rules)
  const adminSaveProduct = useCallback(
    async (
      item: Partial<Product> & {
        id: string;
        name: string;
        category: CategoryId;
        subCategory: string;
        price: number;
        originalPrice: number;
        stockCount: number;
        inStock: boolean;
        description: string;
      },
      isCustom = false
    ) => {
      if (!auth.currentUser || !isAdmin) {
        throw new Error('Administrator authentication is required.');
      }
      const token = await auth.currentUser.getIdToken(true);
      const safeId = sanitizeId(item.id);
      let clean: Record<string, unknown> | null = null;
      try {
        const valData = await fetchJson<{ sanitized: Record<string, unknown> }>(
          '/api/admin/validate-product',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              action: 'save',
              ...item,
              id: safeId,
              imageUrl: item.imageUrl ?? '',
            }),
          },
          20000
        );
        clean = valData.sanitized as Record<string, unknown>;
      } catch (err) {
        const fe = err as { status?: number; code?: string };
        const isStaticMissing =
          fe.status === 0 ||
          fe.status === 404 ||
          fe.status === 405 ||
          fe.code === 'EMPTY_RESPONSE' ||
          fe.code === 'INVALID_JSON' ||
          fe.code === 'NETWORK_ERROR';
        if (!isStaticMissing) {
          throw err;
        }
        console.warn('[PLANTIFY Admin] Validation endpoint unavailable, validating locally (enforced by Firestore rules).', err);
        clean = {
          name: item.name.trim().slice(0, 140),
          brand: (item.brand || 'Plantify Nursery').trim().slice(0, 80),
          category: item.category,
          subCategory: (item.subCategory || 'General').trim().slice(0, 80),
          description: (item.description || `${item.name} curated by Plantify.`).trim().slice(0, 2000),
          price: Math.max(1, Math.round(Number(item.price))),
          originalPrice: Math.max(Math.round(Number(item.price)), Math.round(Number(item.originalPrice ?? item.price))),
          stockCount: Math.max(0, Math.round(Number(item.stockCount ?? 0))),
          inStock: Boolean(item.inStock) && Math.round(Number(item.stockCount ?? 0)) > 0,
          imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '',
          visualKey: (item.visualKey || 'monstera').trim().slice(0, 60),
          isLivePlant: Boolean(item.isLivePlant),
          deliveryDays: Math.max(1, Math.min(30, Math.round(Number(item.deliveryDays ?? 4)))),
          tags: Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15) : [],
          sections: Array.isArray(item.sections) ? item.sections.map((s) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 10) : ['recommended'],
          ...(item.plantInfo ? { plantInfo: item.plantInfo } : {}),
        };
      }

      const seedExists = PRODUCTS.some((p) => p.id === safeId);
      const payload: Record<string, unknown> = {
        id: safeId,
        name: clean.name,
        brand: clean.brand,
        category: clean.category,
        subCategory: clean.subCategory,
        price: clean.price,
        originalPrice: clean.originalPrice,
        inStock: clean.inStock,
        stockCount: clean.stockCount,
        description: clean.description,
        imageUrl: typeof clean.imageUrl === 'string' ? clean.imageUrl : '',
        visualKey: clean.visualKey,
        isLivePlant: Boolean(clean.isLivePlant),
        isCustom: isCustom || !seedExists,
        isDeleted: false,
        deliveryDays: Number(clean.deliveryDays) || 4,
        rating: Number(item.rating) || 4.7,
        reviewCount: Math.max(0, Math.round(Number(item.reviewCount) || 0)),
        tags: Array.isArray(clean.tags) ? clean.tags : [],
        sections: Array.isArray(clean.sections) ? clean.sections : ['recommended'],
        updatedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      };
      if (clean.plantInfo && typeof clean.plantInfo === 'object') {
        payload.plantInfo = clean.plantInfo;
      }

      try {
        await setDoc(doc(db, 'catalogProducts', safeId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `catalogProducts/${safeId}`);
      }
      showToast(`${clean.name} saved to marketplace.`);
    },
    [isAdmin, showToast]
  );

  const adminDeleteProduct = useCallback(
    async (productId: string) => {
      if (!auth.currentUser || !isAdmin) {
        throw new Error('Administrator authentication is required.');
      }
      const token = await auth.currentUser.getIdToken(true);
      const safeId = sanitizeId(productId);
      try {
        await fetchJson(
          '/api/admin/validate-product',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'delete', id: safeId }),
          },
          15000
        );
      } catch (err) {
        const fe = err as { status?: number; code?: string };
        const isStaticMissing =
          fe.status === 0 ||
          fe.status === 404 ||
          fe.status === 405 ||
          fe.code === 'EMPTY_RESPONSE' ||
          fe.code === 'INVALID_JSON' ||
          fe.code === 'NETWORK_ERROR';
        if (!isStaticMissing) {
          throw err;
        }
      }

      const seed = PRODUCTS.find((p) => p.id === safeId);
      try {
        if (!seed) {
          await deleteDoc(doc(db, 'catalogProducts', safeId));
        } else {
          await setDoc(doc(db, 'catalogProducts', safeId), {
            id: safeId,
            name: seed.name.slice(0, 140),
            brand: (seed.brand || 'Plantify Nursery').slice(0, 80),
            category: seed.category,
            subCategory: seed.subCategory.slice(0, 80),
            price: seed.price,
            originalPrice: seed.originalPrice,
            inStock: false,
            stockCount: 0,
            description: seed.description.slice(0, 2000),
            imageUrl: seed.imageUrl || '',
            visualKey: seed.visualKey,
            isLivePlant: Boolean(seed.isLivePlant),
            isCustom: false,
            isDeleted: true,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `catalogProducts/${safeId}`);
      }
      showToast('Listing removed from marketplace.', 'info');
    },
    [isAdmin, showToast]
  );

  const adminRestoreProduct = useCallback(
    async (productId: string) => {
      if (!auth.currentUser || !isAdmin) {
        throw new Error('Administrator authentication is required.');
      }
      const token = await auth.currentUser.getIdToken(true);
      const safeId = sanitizeId(productId);
      try {
        await fetchJson(
          '/api/admin/validate-product',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'reset', id: safeId }),
          },
          15000
        );
      } catch (err) {
        const fe = err as { status?: number; code?: string };
        const isStaticMissing =
          fe.status === 0 ||
          fe.status === 404 ||
          fe.status === 405 ||
          fe.code === 'EMPTY_RESPONSE' ||
          fe.code === 'INVALID_JSON' ||
          fe.code === 'NETWORK_ERROR';
        if (!isStaticMissing) {
          throw err;
        }
      }
      try {
        await deleteDoc(doc(db, 'catalogProducts', safeId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `catalogProducts/${safeId}`);
      }
      showToast('Product restored to default listing.');
    },
    [isAdmin, showToast]
  );

  const adminResetProduct = adminRestoreProduct;

  // Cart calculations (always reflects live catalog prices & stock)
  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const p = products.find((pr) => pr.id === item.productId);
      return sum + (p ? p.price * item.quantity : 0);
    }, 0);
  }, [cart, products]);
  const cartOriginalTotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const p = products.find((pr) => pr.id === item.productId);
      return sum + (p ? p.originalPrice * item.quantity : 0);
    }, 0);
  }, [cart, products]);
  const cartDeliveryFee = useMemo(() => (cartSubtotal === 0 || cartSubtotal >= 799 ? 0 : 79), [cartSubtotal]);
  const cartTotal = cartSubtotal + cartDeliveryFee;

  const addToCart = useCallback(
    async (productId: string, qty = 1) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      if (!product.inStock) {
        showToast('This item is currently out of stock.', 'info');
        return;
      }
      let nextQty = qty;
      setCart((prev) => {
        const existing = prev.find((c) => c.productId === productId);
        if (existing) {
          nextQty = Math.min(50, existing.quantity + qty);
          return prev.map((c) => (c.productId === productId ? { ...c, quantity: nextQty } : c));
        }
        return [...prev, { productId, quantity: Math.min(50, qty) }];
      });
      showToast(`Added ${product.name.split('(')[0].trim()} to cart`);

      if (canCloudWrite() && auth.currentUser) {
        const uid = auth.currentUser.uid;
        const pid = sanitizeId(productId);
        const ref = doc(db, 'users', uid, 'cart', pid);
        try {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, { quantity: nextQty, updatedAt: serverTimestamp() });
          } else {
            await setDoc(ref, {
              uid,
              productId: pid,
              quantity: nextQty,
              addedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}/cart/${pid}`);
        }
      }
    },
    [products, canCloudWrite, showToast]
  );

  const updateCartQty = useCallback(
    async (productId: string, qty: number) => {
      if (qty <= 0) {
        setCart((prev) => prev.filter((c) => c.productId !== productId));
        if (canCloudWrite() && auth.currentUser) {
          await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'cart', sanitizeId(productId))).catch(() => {});
        }
        return;
      }
      const bounded = Math.min(50, Math.max(1, Math.round(qty)));
      setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, quantity: bounded } : c)));
      if (canCloudWrite() && auth.currentUser) {
        await updateDoc(doc(db, 'users', auth.currentUser.uid, 'cart', sanitizeId(productId)), {
          quantity: bounded,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [canCloudWrite]
  );

  const removeFromCart = useCallback(
    async (productId: string) => {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      if (canCloudWrite() && auth.currentUser) {
        await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'cart', sanitizeId(productId))).catch(() => {});
      }
      showToast('Removed item from cart', 'info');
    },
    [canCloudWrite, showToast]
  );

  const clearCart = useCallback(async () => {
    const ids = cart.map((c) => c.productId);
    setCart([]);
    if (canCloudWrite() && auth.currentUser) {
      const uid = auth.currentUser.uid;
      await Promise.all(ids.map((id) => deleteDoc(doc(db, 'users', uid, 'cart', sanitizeId(id))).catch(() => {})));
    }
  }, [cart, canCloudWrite]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlist.includes(productId);
      setWishlist((prev) => (exists ? prev.filter((id) => id !== productId) : [productId, ...prev]));
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'info');
      if (canCloudWrite() && auth.currentUser) {
        const uid = auth.currentUser.uid;
        const pid = sanitizeId(productId);
        const ref = doc(db, 'users', uid, 'wishlist', pid);
        try {
          if (exists) {
            await deleteDoc(ref);
          } else {
            await setDoc(ref, { uid, productId: pid, addedAt: serverTimestamp() });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}/wishlist/${pid}`);
        }
      }
    },
    [wishlist, canCloudWrite, showToast]
  );

  const isWishlisted = useCallback((productId: string) => wishlist.includes(productId), [wishlist]);

  // Addresses
  const addAddress = useCallback(
    async (addr: Omit<Address, 'id' | 'uid' | 'createdAt'>) => {
      const id = sanitizeId(`addr_${Date.now()}`);
      const uid = auth.currentUser?.uid || 'local';
      const newAddr: Address = { ...addr, id, uid, createdAt: new Date().toISOString() };
      setAddresses((prev) => {
        const next = addr.isDefault ? prev.map((a) => ({ ...a, isDefault: false })) : prev;
        return [newAddr, ...next];
      });
      if (canCloudWrite() && auth.currentUser) {
        try {
          await setDoc(doc(db, 'users', auth.currentUser.uid, 'addresses', id), {
            uid: auth.currentUser.uid,
            label: addr.label.slice(0, 40),
            fullName: addr.fullName.slice(0, 100),
            phone: addr.phone.slice(0, 20),
            street: addr.street.slice(0, 240),
            city: addr.city.slice(0, 80),
            state: addr.state.slice(0, 80),
            postalCode: addr.postalCode.slice(0, 20),
            isDefault: Boolean(addr.isDefault),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${auth.currentUser.uid}/addresses/${id}`);
        }
      }
      showToast('Delivery address saved.');
    },
    [canCloudWrite, showToast]
  );

  const deleteAddress = useCallback(
    async (id: string) => {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      if (canCloudWrite() && auth.currentUser) {
        await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'addresses', sanitizeId(id))).catch(() => {});
      }
      showToast('Address removed.', 'info');
    },
    [canCloudWrite, showToast]
  );

  const setDefaultAddress = useCallback(
    async (id: string) => {
      setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
      if (canCloudWrite() && auth.currentUser) {
        await updateDoc(doc(db, 'users', auth.currentUser.uid, 'addresses', sanitizeId(id)), { isDefault: true }).catch(() => {});
      }
    },
    [canCloudWrite]
  );

  // Orders (atomic writeBatch commits to both customer history and central /orders ledger; never clears cart on failure)
  const placeOrder = useCallback(
    async (paymentMethod: 'COD' | 'UPI' | 'CARD', address: Address): Promise<Order> => {
      if (!auth.currentUser) {
        throw new Error('Please sign in to place an order.');
      }
      if (!auth.currentUser.emailVerified) {
        throw new Error('Please verify your email address before placing an order.');
      }
      if (cart.length === 0) {
        throw new Error('Your cart is empty.');
      }

      const uid = auth.currentUser.uid;
      const randomHex = Math.random().toString(36).slice(2, 8);
      const id = sanitizeId(`ord_${Date.now()}_${randomHex}`);
      const orderNumber = `PLF-${String(Math.floor(100000 + Math.random() * 900000))}`;
      const items = cart
        .map((c) => {
          const p = products.find((pr) => pr.id === c.productId);
          if (!p) return null;
          const safeImg =
            typeof p.imageUrl === 'string' &&
            p.imageUrl.length <= 900 &&
            (p.imageUrl.startsWith('https://') || (p.imageUrl.startsWith('/') && !p.imageUrl.startsWith('//')))
              ? p.imageUrl
              : undefined;
          return {
            productId: p.id,
            name: p.name.slice(0, 140),
            price: Math.max(0, Number(p.price) || 0),
            quantity: Math.max(1, Math.min(50, Math.round(c.quantity))),
            ...(safeImg ? { imageUrl: safeImg } : {}),
            visualKey: (p.visualKey || 'monstera').slice(0, 60),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (items.length === 0) {
        throw new Error('No valid products found in your cart.');
      }

      const shippingAddress = {
        label: (address.label || 'Home').trim().slice(0, 40),
        fullName: (address.fullName || '').trim().slice(0, 100),
        phone: (address.phone || '').trim().slice(0, 20),
        street: (address.street || '').trim().slice(0, 240),
        city: (address.city || '').trim().slice(0, 80),
        state: (address.state || '').trim().slice(0, 80),
        postalCode: (address.postalCode || '').trim().slice(0, 20),
      };

      if (
        !shippingAddress.fullName ||
        shippingAddress.phone.length < 5 ||
        shippingAddress.street.length < 3 ||
        !shippingAddress.city ||
        !shippingAddress.state ||
        shippingAddress.postalCode.length < 3
      ) {
        throw new Error('Please provide a complete delivery address including phone number and PIN code.');
      }

      const paymentStatus: OrderPaymentStatus = paymentMethod === 'COD' ? 'pending' : 'paid';
      const customerEmail = (auth.currentUser.email || '').trim().slice(0, 200);
      const baseRecord = {
        id,
        uid,
        orderNumber,
        items,
        subtotal: Math.max(0, Number(cartSubtotal) || 0),
        discount: Math.max(0, Number(cartOriginalTotal - cartSubtotal) || 0),
        deliveryFee: Math.max(0, Number(cartDeliveryFee) || 0),
        total: Math.max(0, Number(cartTotal) || 0),
        paymentMethod,
        paymentStatus,
        shippingAddress,
        customerName: shippingAddress.fullName,
        customerPhone: shippingAddress.phone,
        customerEmail,
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const notifId = sanitizeId(`notif_${Date.now()}_${randomHex}`);
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid, 'orders', id), baseRecord);
      batch.set(doc(db, 'orders', id), {
        ...baseRecord,
        isRead: false,
      });
      batch.set(doc(db, 'users', uid, 'notifications', notifId), {
        uid,
        title: `Order ${orderNumber} placed`,
        body: `Received ${items.length} item(s) for delivery to ${shippingAddress.city}.`,
        type: 'order',
        read: false,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        console.error('[PLANTIFY Checkout] Atomic order commit failed:', err);
        handleFirestoreError(err, OperationType.CREATE, `orders/${id}`);
      }

      const nowIso = new Date().toISOString();
      const order: Order = {
        id,
        uid,
        orderNumber,
        items,
        subtotal: baseRecord.subtotal,
        discount: baseRecord.discount,
        deliveryFee: baseRecord.deliveryFee,
        total: baseRecord.total,
        paymentMethod,
        paymentStatus,
        shippingAddress,
        customerName: shippingAddress.fullName,
        customerPhone: shippingAddress.phone,
        customerEmail,
        status: 'pending',
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setOrders((prev) => (prev.some((o) => o.id === id) ? prev : [order, ...prev]));
      setNotifications((prev) => [
        {
          id: notifId,
          title: `Order ${orderNumber} placed`,
          body: `Received ${items.length} item(s) for delivery to ${shippingAddress.city}.`,
          type: 'order',
          read: false,
          createdAt: nowIso,
        },
        ...prev,
      ]);

      await clearCart();
      showToast(`Order ${orderNumber} placed successfully!`);
      return order;
    },
    [cart, products, cartSubtotal, cartOriginalTotal, cartDeliveryFee, cartTotal, clearCart, showToast]
  );

  const cancelOrder = useCallback(
    async (orderId: string) => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        showToast('Please sign in with a verified account to cancel this order.', 'error');
        return;
      }
      const uid = auth.currentUser.uid;
      const safeId = sanitizeId(orderId);
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, 'orders', safeId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'orders', safeId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        setOrders((prev) =>
          prev.map((o) =>
            o.id === safeId && o.status !== 'delivered'
              ? { ...o, status: 'cancelled', updatedAt: new Date().toISOString() }
              : o
          )
        );
        showToast('Order cancelled.', 'info');
      } catch (err) {
        console.error('[PLANTIFY CancelOrder] Failed:', err);
        showToast('Could not cancel this order. It may already be delivered or processed.', 'error');
      }
    },
    [showToast]
  );

  const adminUpdateOrderStatus = useCallback(
    async (order: Order, nextStatus: OrderStatus) => {
      if (!auth.currentUser || !auth.currentUser.emailVerified || (!isAdmin && !isDefaultAdminEmail(auth.currentUser.email))) {
        throw new Error('Administrator authentication is required.');
      }
      const safeOrderId = sanitizeId(order.id);
      const safeUid = sanitizeId(order.uid);
      if (!safeOrderId || !safeUid) {
        throw new Error('Invalid order record.');
      }

      let nextPaymentStatus: OrderPaymentStatus = order.paymentStatus || (order.paymentMethod === 'COD' ? 'pending' : 'paid');
      if (nextStatus === 'delivered' && order.paymentMethod === 'COD') {
        nextPaymentStatus = 'paid';
      } else if (nextStatus === 'cancelled' && nextPaymentStatus === 'paid') {
        nextPaymentStatus = 'refunded';
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', safeOrderId), {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        isRead: true,
        readAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', safeUid, 'orders', safeOrderId), {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        console.error('[PLANTIFY Admin Order Status] Update failed:', err);
        handleFirestoreError(err, OperationType.UPDATE, `orders/${safeOrderId}`);
      }

      showToast(`Order #${order.orderNumber} marked as ${nextStatus}.`);
    },
    [isAdmin, showToast]
  );

  const adminMarkOrderRead = useCallback(
    async (orderId: string) => {
      if (!auth.currentUser || !auth.currentUser.emailVerified || (!isAdmin && !isDefaultAdminEmail(auth.currentUser.email))) {
        throw new Error('Administrator authentication is required.');
      }
      const safeOrderId = sanitizeId(orderId);
      try {
        await updateDoc(doc(db, 'orders', safeOrderId), {
          isRead: true,
          readAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('[PLANTIFY Admin MarkRead] Failed:', err);
        handleFirestoreError(err, OperationType.UPDATE, `orders/${safeOrderId}`);
      }
    },
    [isAdmin]
  );

  const adminMarkAllOrdersRead = useCallback(
    async () => {
      if (!auth.currentUser || !auth.currentUser.emailVerified || (!isAdmin && !isDefaultAdminEmail(auth.currentUser.email))) {
        throw new Error('Administrator authentication is required.');
      }
      const unread = adminOrders.filter((o) => o.isRead === false);
      if (unread.length === 0) return;

      const batch = writeBatch(db);
      unread.slice(0, 100).forEach((o) => {
        batch.update(doc(db, 'orders', sanitizeId(o.id)), {
          isRead: true,
          readAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      try {
        await batch.commit();
        showToast(`Marked ${Math.min(unread.length, 100)} order(s) as read.`);
      } catch (err) {
        console.error('[PLANTIFY Admin MarkAllRead] Failed:', err);
        handleFirestoreError(err, OperationType.UPDATE, 'orders');
      }
    },
    [adminOrders, isAdmin, showToast]
  );

  // Scans
  const saveScan = useCallback(
    async (scan: PlantDiagnosis) => {
      const id = sanitizeId(`scan_${Date.now()}`);
      const thumb = scan.thumbnailDataUrl && scan.thumbnailDataUrl.length < 110000 ? scan.thumbnailDataUrl : undefined;
      const saved: PlantDiagnosis = { ...scan, id, thumbnailDataUrl: thumb, createdAt: new Date().toISOString() };
      setScans((prev) => [saved, ...prev].slice(0, 30));

      if (canCloudWrite() && auth.currentUser) {
        const uid = auth.currentUser.uid;
        try {
          const payload: Record<string, unknown> = {
            uid,
            identifiedPlant: (scan.identifiedPlant || 'Unidentified plant').slice(0, 160),
            scientificName: (scan.scientificName || '').slice(0, 160),
            isClear: Boolean(scan.isClear),
            isHealthy: Boolean(scan.isHealthy),
            possibleDisease: (scan.possibleDisease || 'None detected').slice(0, 200),
            confidenceScore: Math.max(0, Math.min(100, Number(scan.confidenceScore) || 0)),
            symptoms: (scan.symptoms || []).slice(0, 15),
            possibleCauses: (scan.possibleCauses || []).slice(0, 15),
            treatment: (scan.treatment || []).slice(0, 15),
            prevention: (scan.prevention || []).slice(0, 15),
            matchedProductIds: (scan.matchedProductIds || []).slice(0, 10),
            disclaimer: (scan.disclaimer || 'Preliminary AI analysis. Consult an expert for severe issues.').slice(0, 500),
            createdAt: serverTimestamp(),
          };
          if (thumb) payload.thumbnailDataUrl = thumb;
          await setDoc(doc(db, 'users', uid, 'scans', id), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}/scans/${id}`);
        }
      }
      showToast('Scan saved to your Plant Doctor history.');
    },
    [canCloudWrite, showToast]
  );

  const deleteScan = useCallback(
    async (scanId: string) => {
      setScans((prev) => prev.filter((s) => s.id !== scanId));
      if (canCloudWrite() && auth.currentUser) {
        await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'scans', sanitizeId(scanId))).catch(() => {});
      }
      showToast('Scan removed.', 'info');
    },
    [canCloudWrite, showToast]
  );

  // Care Plants
  const addCarePlant = useCallback(
    async (plant: Omit<CarePlant, 'id' | 'uid' | 'growthLogs' | 'createdAt' | 'updatedAt'>) => {
      const id = sanitizeId(`plant_${Date.now()}`);
      const thumb = plant.imageThumb && plant.imageThumb.length < 110000 ? plant.imageThumb : undefined;
      const newPlant: CarePlant = {
        ...plant,
        id,
        uid: auth.currentUser?.uid || 'local',
        imageThumb: thumb,
        growthLogs: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setCarePlants((prev) => [newPlant, ...prev]);

      if (canCloudWrite() && auth.currentUser) {
        const uid = auth.currentUser.uid;
        try {
          const payload: Record<string, unknown> = {
            uid,
            nickname: plant.nickname.slice(0, 80),
            species: plant.species.slice(0, 120),
            location: plant.location.slice(0, 80),
            wateringIntervalDays: Math.max(1, Math.min(90, Math.round(plant.wateringIntervalDays))),
            fertilizerIntervalDays: Math.max(7, Math.min(365, Math.round(plant.fertilizerIntervalDays))),
            lastWateredDate: plant.lastWateredDate.slice(0, 30),
            lastFertilizedDate: plant.lastFertilizedDate.slice(0, 30),
            notes: (plant.notes || '').slice(0, 800),
            growthLogs: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (thumb) payload.imageThumb = thumb;
          await setDoc(doc(db, 'users', uid, 'carePlants', id), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}/carePlants/${id}`);
        }
      }
      showToast(`${plant.nickname} added to your care dashboard.`);
    },
    [canCloudWrite, showToast]
  );

  const updateCarePlant = useCallback(
    async (plantId: string, patch: Partial<CarePlant>) => {
      setCarePlants((prev) =>
        prev.map((p) => (p.id === plantId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p))
      );
      if (canCloudWrite() && auth.currentUser && !plantId.startsWith('sample-')) {
        const uid = auth.currentUser.uid;
        const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.nickname !== undefined) cleanPatch.nickname = patch.nickname.slice(0, 80);
        if (patch.species !== undefined) cleanPatch.species = patch.species.slice(0, 120);
        if (patch.location !== undefined) cleanPatch.location = patch.location.slice(0, 80);
        if (patch.wateringIntervalDays !== undefined) cleanPatch.wateringIntervalDays = patch.wateringIntervalDays;
        if (patch.fertilizerIntervalDays !== undefined) cleanPatch.fertilizerIntervalDays = patch.fertilizerIntervalDays;
        if (patch.lastWateredDate !== undefined) cleanPatch.lastWateredDate = patch.lastWateredDate;
        if (patch.lastFertilizedDate !== undefined) cleanPatch.lastFertilizedDate = patch.lastFertilizedDate;
        if (patch.notes !== undefined) cleanPatch.notes = patch.notes.slice(0, 800);
        if (patch.growthLogs !== undefined) cleanPatch.growthLogs = patch.growthLogs.slice(0, 30);
        await updateDoc(doc(db, 'users', uid, 'carePlants', sanitizeId(plantId)), cleanPatch).catch(() => {});
      }
    },
    [canCloudWrite]
  );

  const deleteCarePlant = useCallback(
    async (plantId: string) => {
      setCarePlants((prev) => prev.filter((p) => p.id !== plantId));
      if (canCloudWrite() && auth.currentUser && !plantId.startsWith('sample-')) {
        await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'carePlants', sanitizeId(plantId))).catch(() => {});
      }
      showToast('Plant removed from collection.', 'info');
    },
    [canCloudWrite, showToast]
  );

  const markWatered = useCallback(
    async (plantId: string) => {
      const today = new Date().toISOString().slice(0, 10);
      await updateCarePlant(plantId, { lastWateredDate: today });
      showToast('Watering recorded for today!');
    },
    [updateCarePlant, showToast]
  );

  const markFertilized = useCallback(
    async (plantId: string) => {
      const today = new Date().toISOString().slice(0, 10);
      await updateCarePlant(plantId, { lastFertilizedDate: today });
      showToast('Fertilizer session recorded!');
    },
    [updateCarePlant, showToast]
  );

  const addGrowthLog = useCallback(
    async (plantId: string, heightCm: number, note: string) => {
      const target = carePlants.find((p) => p.id === plantId);
      if (!target) return;
      const entry: GrowthLog = {
        id: `log_${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        heightCm: Math.max(1, Math.round(heightCm)),
        note: note.trim().slice(0, 240),
      };
      const nextLogs = [entry, ...target.growthLogs].slice(0, 30);
      await updateCarePlant(plantId, { growthLogs: nextLogs });
      showToast('Growth milestone logged.');
    },
    [carePlants, updateCarePlant, showToast]
  );

  // Reviews
  const loadProductReviews = useCallback(async (productId: string): Promise<Review[]> => {
    const seeded = INITIAL_SEED_REVIEWS.filter((r) => r.productId === productId);
    try {
      const q = query(
        collection(db, 'reviews'),
        where('productId', '==', productId),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      const snap = await getDocs(q);
      const cloud = snap.docs.map((d) => ({
        id: d.id,
        uid: d.data().uid,
        productId: d.data().productId,
        authorName: d.data().authorName,
        rating: Number(d.data().rating) || 5,
        title: d.data().title,
        comment: d.data().comment,
        verifiedPurchase: Boolean(d.data().verifiedPurchase),
        createdAt: toIsoString(d.data().createdAt),
      }));
      return [...cloud, ...seeded];
    } catch {
      return seeded;
    }
  }, []);

  const submitReview = useCallback(
    async (productId: string, rating: number, title: string, comment: string): Promise<Review> => {
      const uid = auth.currentUser?.uid;
      if (!uid || !auth.currentUser?.emailVerified) {
        throw new Error('Please sign in with a verified email to post a review.');
      }
      const id = sanitizeId(`rev_${Date.now()}`);
      const authorName = (auth.currentUser.displayName || auth.currentUser.email?.split('@')[0] || 'Customer').slice(0, 80);
      const verifiedPurchase = orders.some((o) => o.items.some((i) => i.productId === productId));
      try {
        await setDoc(doc(db, 'reviews', id), {
          uid,
          productId: sanitizeId(productId),
          authorName,
          rating: Math.max(1, Math.min(5, Math.round(rating))),
          title: title.trim().slice(0, 120),
          comment: comment.trim().slice(0, 1200),
          verifiedPurchase,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
      }
      showToast('Thank you for reviewing this item!');
      return {
        id,
        uid,
        productId,
        authorName,
        rating,
        title,
        comment,
        verifiedPurchase,
        createdAt: new Date().toISOString(),
      };
    },
    [orders, showToast]
  );

  // Notifications
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (canCloudWrite() && auth.currentUser) {
      const uid = auth.currentUser.uid;
      const unread = notifications.filter((n) => !n.read && !n.id.startsWith('welcome-') && !n.id.startsWith('care-'));
      await Promise.all(
        unread.map((n) => updateDoc(doc(db, 'users', uid, 'notifications', sanitizeId(n.id)), { read: true }).catch(() => {}))
      );
    }
  }, [canCloudWrite, notifications]);

  const value: AppContextValue = {
    route,
    navigate,
    selectedProductId,
    selectedCategory,
    selectedSubCategory,
    setCategoryFilter,
    searchResult,
    setSearchResult,
    openProduct,
    theme,
    toggleTheme,
    deliveryLocation,
    setDeliveryLocation,
    user,
    authReady,
    isEmailVerified: Boolean(user?.emailVerified),
    isAdmin,
    adminStatusChecked,
    getIdToken,
    authModalOpen,
    openAuthModal,
    closeAuthModal,
    authModalTab,
    signInWithGoogle,
    registerWithEmail,
    loginWithEmail,
    resendVerificationEmail,
    sendPasswordReset,
    refreshUserAuth,
    logout,
    updateUserDisplayProfile,
    products,
    allCatalogItems,
    catalogLoaded,
    adminSaveProduct,
    adminDeleteProduct,
    adminRestoreProduct,
    adminResetProduct,
    recentlyViewedIds,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    cart,
    cartCount,
    cartSubtotal,
    cartOriginalTotal,
    cartDeliveryFee,
    cartTotal,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    wishlist,
    toggleWishlist,
    isWishlisted,
    addresses,
    addAddress,
    deleteAddress,
    setDefaultAddress,
    orders,
    adminOrders,
    adminOrdersLoading,
    adminOrdersError,
    unreadOrderCount,
    placeOrder,
    cancelOrder,
    adminUpdateOrderStatus,
    adminMarkOrderRead,
    adminMarkAllOrdersRead,
    scans,
    saveScan,
    deleteScan,
    carePlants,
    addCarePlant,
    updateCarePlant,
    deleteCarePlant,
    markWatered,
    markFertilized,
    addGrowthLog,
    loadProductReviews,
    submitReview,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    toast,
    showToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
