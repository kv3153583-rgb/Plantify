import React, { useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Plus,
  Search,
  Image as ImageIcon,
  Pencil,
  Trash2,
  RotateCcw,
  Upload,
  Check,
  X,
  Loader2,
  IndianRupee,
  PackageCheck,
  PackageX,
  Layers,
  ExternalLink,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { AdminCatalogItem, CategoryId, PlantCareInfo } from '../types';
import { formatINR } from '../data/catalog';
import { BotanicalVisual } from '../components/BotanicalVisual';
import { AdminOrdersSection } from '../components/AdminOrdersSection';
import { isDefaultAdminEmail } from '../lib/firebase';

const CATEGORY_OPTIONS: Array<{ id: CategoryId; label: string }> = [
  { id: 'plants', label: 'Live Plants' },
  { id: 'seeds', label: 'Seeds' },
  { id: 'fertilizers', label: 'Fertilizers' },
  { id: 'medicines', label: 'Plant Medicines' },
  { id: 'pots', label: 'Pots & Planters' },
  { id: 'equipment', label: 'Tools & Accessories' },
];

const DEFAULT_SUBCATEGORIES: Record<CategoryId, string> = {
  plants: 'Indoor Plants',
  seeds: 'Flower Seeds',
  fertilizers: 'Organic Fertilizers',
  medicines: 'Pest Control',
  pots: 'Ceramic Pots',
  equipment: 'Gardening Tools',
};

const DEFAULT_VISUAL_KEYS: Record<CategoryId, string> = {
  plants: 'monstera',
  seeds: 'seeds',
  fertilizers: 'fertilizer',
  medicines: 'medicine',
  pots: 'ceramic-pots',
  equipment: 'tools',
};

async function compressUploadImage(file: File, maxDim = 900, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a JPEG, PNG, or WebP image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a valid image.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let result = canvas.toDataURL('image/jpeg', quality);
        // Ensure strictly under Firestore's 600KB rule limit for inline data URLs
        if (result.length > 480000) {
          result = canvas.toDataURL('image/jpeg', 0.58);
        }
        if (result.length > 520000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.max(1, Math.round(canvas.width * 0.7));
          smallCanvas.height = Math.max(1, Math.round(canvas.height * 0.7));
          const sCtx = smallCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            result = smallCanvas.toDataURL('image/jpeg', 0.65);
          }
        }
        if (result.length > 580000) {
          reject(new Error('Compressed image is still too large. Please choose a smaller photo.'));
          return;
        }
        resolve(result);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function isAllowedClientImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.startsWith('https://')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return true;
  return false;
}

interface ProductFormState {
  isNew: boolean;
  id: string;
  name: string;
  brand: string;
  category: CategoryId;
  subCategory: string;
  price: string;
  originalPrice: string;
  stockCount: string;
  inStock: boolean;
  description: string;
  imageUrl: string;
  visualKey: string;
  isLivePlant: boolean;
  deliveryDays: string;
  scientificName: string;
  sunlight: string;
  watering: string;
  soil: string;
  temperature: string;
  height: string;
  difficulty: 'Easy' | 'Moderate' | 'Expert';
  suitability: 'Indoor' | 'Outdoor' | 'Indoor & Outdoor';
  careInstructions: string;
}

function buildFormFromItem(item?: AdminCatalogItem): ProductFormState {
  if (!item) {
    return {
      isNew: true,
      id: `plant_${Date.now().toString(36)}`,
      name: '',
      brand: 'Plantify Nursery',
      category: 'plants',
      subCategory: 'Indoor Plants',
      price: '499',
      originalPrice: '649',
      stockCount: '25',
      inStock: true,
      description: '',
      imageUrl: '',
      visualKey: 'monstera',
      isLivePlant: true,
      deliveryDays: '4',
      scientificName: '',
      sunlight: 'Bright indirect sunlight',
      watering: 'Water when top 2 inches of soil feel dry',
      soil: 'Well-draining potting mix with perlite',
      temperature: '18°C – 30°C',
      height: '30 – 45 cm',
      difficulty: 'Easy',
      suitability: 'Indoor',
      careInstructions: '',
    };
  }
  return {
    isNew: false,
    id: item.id,
    name: item.name,
    brand: item.brand || 'Plantify Nursery',
    category: item.category,
    subCategory: item.subCategory || DEFAULT_SUBCATEGORIES[item.category],
    price: String(item.price),
    originalPrice: String(item.originalPrice || item.price),
    stockCount: String(item.stockCount),
    inStock: item.inStock,
    description: item.description,
    imageUrl: item.imageUrl || '',
    visualKey: item.visualKey || DEFAULT_VISUAL_KEYS[item.category],
    isLivePlant: Boolean(item.isLivePlant ?? item.category === 'plants'),
    deliveryDays: String(item.deliveryDays || 4),
    scientificName: item.plantInfo?.scientificName || '',
    sunlight: item.plantInfo?.sunlight || 'Bright indirect sunlight',
    watering: item.plantInfo?.watering || 'Water when top 2 inches of soil feel dry',
    soil: item.plantInfo?.soil || 'Well-draining potting mix',
    temperature: item.plantInfo?.temperature || '18°C – 30°C',
    height: item.plantInfo?.height || '30 – 45 cm',
    difficulty: item.plantInfo?.difficulty || 'Easy',
    suitability: item.plantInfo?.suitability || 'Indoor',
    careInstructions: item.plantInfo?.careInstructions || '',
  };
}

export const AdminDashboardPage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    adminStatusChecked,
    openAuthModal,
    resendVerificationEmail,
    refreshUserAuth,
    allCatalogItems,
    adminSaveProduct,
    adminDeleteProduct,
    adminRestoreProduct,
    adminResetProduct,
    adminOrders,
    unreadOrderCount,
    openProduct,
    navigate,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'orders' | 'products'>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'unavailable' | 'deleted'>('all');

  // Inline quick price edit state
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [quickPrice, setQuickPrice] = useState('');
  const [quickOriginalPrice, setQuickOriginalPrice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add / Edit Product Modal
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(() => buildFormFromItem());
  const [formError, setFormError] = useState('');
  const [formSaving, setFormSaving] = useState(false);
  const formFileRef = useRef<HTMLInputElement>(null);

  // Photo Manager Modal
  const [photoTarget, setPhotoTarget] = useState<AdminCatalogItem | null>(null);
  const [photoDraft, setPhotoDraft] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  const photoFileRef = useRef<HTMLInputElement>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<AdminCatalogItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const stats = useMemo(() => {
    const active = allCatalogItems.filter((p) => !p.isDeleted);
    const available = active.filter((p) => p.inStock && p.stockCount > 0).length;
    const unavailable = active.length - available;
    const removed = allCatalogItems.filter((p) => p.isDeleted).length;
    return { total: active.length, available, unavailable, removed };
  }, [allCatalogItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCatalogItems.filter((item) => {
      if (statusFilter === 'deleted' && !item.isDeleted) return false;
      if (statusFilter === 'all' && item.isDeleted) return false;
      if (statusFilter === 'available' && (item.isDeleted || !item.inStock || item.stockCount <= 0)) return false;
      if (statusFilter === 'unavailable' && (item.isDeleted || (item.inStock && item.stockCount > 0))) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subCategory.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q)
      );
    });
  }, [allCatalogItems, searchQuery, categoryFilter, statusFilter]);

  // --- Access Control Gates ---
  const isDefaultAdmin = isDefaultAdminEmail(user?.email);
  const hasAdminAccess = isAdmin || Boolean(isDefaultAdmin && user?.emailVerified);

  if (!authReady || (user && !isDefaultAdmin && !adminStatusChecked)) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center space-y-3">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#174E38]" />
        <p className="text-sm text-[#5B685C] dark:text-[#98A89C]">Verifying administrator permissions...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 pb-28">
        <div className="rounded-3xl border border-[#DCE8D9] dark:border-[#25352B] bg-white dark:bg-[#161E19] p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2F7F1] dark:bg-[#1D2B22] text-[#174E38] dark:text-[#86C493]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            Administrator Sign-In Required
          </h1>
          <p className="text-sm text-[#5B685C] dark:text-[#98A89C] leading-relaxed">
            This management area is private and restricted to the authorized Plantify administrator account.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#113C2B]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-5 py-2.5 text-sm font-medium"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isDefaultAdmin && !user.emailVerified) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 pb-28">
        <div className="rounded-3xl border border-amber-200 dark:border-amber-900 bg-white dark:bg-[#161E19] p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            Verify Your Email to Continue
          </h1>
          <p className="text-sm text-[#5B685C] dark:text-[#98A89C] leading-relaxed">
            Your administrator account ({user.email}) is recognized, but Firebase requires email verification before saving catalog changes. Verify your email or sign in with Google to unlock full controls.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={resendVerificationEmail}
              className="rounded-xl bg-[#174E38] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#113C2B]"
            >
              Resend Verification
            </button>
            <button
              type="button"
              onClick={refreshUserAuth}
              className="rounded-xl border border-[#174E38] px-4 py-2.5 text-sm font-medium text-[#174E38] dark:text-[#86C493]"
            >
              Refresh Status
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!hasAdminAccess) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 pb-28">
        <div className="rounded-3xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#161E19] p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            Access Denied
          </h1>
          <p className="text-sm text-[#5B685C] dark:text-[#98A89C] leading-relaxed">
            Your account ({user.email}) does not have administrator permissions to modify Plantify prices, photos, or listings.
          </p>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#113C2B]"
          >
            Back to Marketplace
          </button>
        </div>
      </div>
    );
  }

  // --- Handlers ---
  const handleStartQuickPrice = (item: AdminCatalogItem) => {
    setEditingPriceId(item.id);
    setQuickPrice(String(item.price));
    setQuickOriginalPrice(String(item.originalPrice || item.price));
  };

  const handleSaveQuickPrice = async (item: AdminCatalogItem) => {
    const nextPrice = Number(quickPrice);
    const nextOrig = Number(quickOriginalPrice || nextPrice);
    if (!Number.isFinite(nextPrice) || nextPrice < 1) {
      showToast('Enter a valid price greater than ₹0.', 'error');
      return;
    }
    setBusyId(item.id);
    try {
      await adminSaveProduct(
        {
          ...item,
          price: Math.round(nextPrice),
          originalPrice: Math.max(Math.round(nextPrice), Math.round(nextOrig || nextPrice)),
        },
        item.isCustom
      );
      setEditingPriceId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save price.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStock = async (item: AdminCatalogItem) => {
    const nextInStock = !(item.inStock && item.stockCount > 0);
    setBusyId(item.id);
    try {
      await adminSaveProduct(
        {
          ...item,
          inStock: nextInStock,
          stockCount: nextInStock ? Math.max(10, item.stockCount || 10) : 0,
        },
        item.isCustom
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update stock.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openPhotoManager = (item: AdminCatalogItem) => {
    setPhotoTarget(item);
    setPhotoDraft(item.imageUrl || '');
    setPhotoError('');
  };

  const handlePhotoFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setPhotoError('');
    try {
      const dataUrl = await compressUploadImage(file);
      setPhotoDraft(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Failed to process photograph.');
    }
  };

  const handleSavePhoto = async () => {
    if (!photoTarget) return;
    const clean = photoDraft.trim();
    if (!isAllowedClientImageUrl(clean)) {
      setPhotoError('Use a valid https:// image URL, local asset path, or upload a photo file.');
      return;
    }
    setPhotoSaving(true);
    setPhotoError('');
    try {
      await adminSaveProduct(
        {
          ...photoTarget,
          imageUrl: clean,
        },
        photoTarget.isCustom
      );
      setPhotoTarget(null);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Failed to save photograph.');
    } finally {
      setPhotoSaving(false);
    }
  };

  const openAddProduct = () => {
    setForm(buildFormFromItem());
    setFormError('');
    setFormOpen(true);
  };

  const openEditProduct = (item: AdminCatalogItem) => {
    setForm(buildFormFromItem(item));
    setFormError('');
    setFormOpen(true);
  };

  const handleFormFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setFormError('');
    try {
      const dataUrl = await compressUploadImage(file);
      setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const name = form.name.trim();
    const price = Number(form.price);
    const originalPrice = Number(form.originalPrice || price);
    const stockCount = Math.max(0, Math.round(Number(form.stockCount) || 0));

    if (name.length < 2) {
      setFormError('Please enter a product name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(price) || price < 1) {
      setFormError('Please enter a valid selling price.');
      return;
    }
    if (!isAllowedClientImageUrl(form.imageUrl)) {
      setFormError('Image must be an https:// URL, local asset path, or uploaded JPEG/PNG/WebP photo.');
      return;
    }

    const plantInfo: PlantCareInfo | undefined = form.isLivePlant
      ? {
          commonName: name,
          scientificName: form.scientificName.trim(),
          sunlight: form.sunlight.trim() || 'Bright indirect sunlight',
          watering: form.watering.trim() || 'Water when top 2 inches feel dry',
          soil: form.soil.trim() || 'Well-draining potting mix',
          temperature: form.temperature.trim() || '18°C – 30°C',
          height: form.height.trim() || '30 – 45 cm',
          difficulty: form.difficulty,
          suitability: form.suitability,
          careInstructions: form.careInstructions.trim() || `Place your ${name} in ${form.sunlight.toLowerCase()} and avoid soggy soil.`,
        }
      : undefined;

    setFormSaving(true);
    try {
      await adminSaveProduct(
        {
          id: form.id,
          name,
          brand: form.brand.trim() || 'Plantify Nursery',
          category: form.category,
          subCategory: form.subCategory.trim() || DEFAULT_SUBCATEGORIES[form.category],
          price: Math.round(price),
          originalPrice: Math.max(Math.round(price), Math.round(originalPrice || price)),
          stockCount,
          inStock: form.inStock && stockCount > 0,
          description: form.description.trim() || `${name} curated by Plantify.`,
          imageUrl: form.imageUrl.trim(),
          visualKey: form.visualKey || DEFAULT_VISUAL_KEYS[form.category],
          isLivePlant: form.isLivePlant,
          deliveryDays: Math.max(1, Math.min(30, Math.round(Number(form.deliveryDays) || 4))),
          tags: [form.category, form.subCategory.toLowerCase(), form.isLivePlant ? 'live plant' : 'care'],
          sections: ['recommended', ...(form.isNew ? ['new-arrivals'] : [])],
          plantInfo,
        },
        form.isNew
      );
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setFormSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await adminDeleteProduct(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete listing.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleRestoreOrReset = async (item: AdminCatalogItem) => {
    setBusyId(item.id);
    try {
      if (item.isDeleted) {
        await adminRestoreProduct(item.id);
      } else {
        await adminResetProduct(item.id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F8A5B]">
            <ShieldCheck className="h-3.5 w-3.5" /> Verified Administrator · {user.email}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            Store Management Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#5B685C] dark:text-[#98A89C]">
            Changes to prices, photographs, stock, and details reflect immediately in the live Plantify marketplace.
          </p>
        </div>

        {activeTab === 'products' && (
          <button
            type="button"
            onClick={openAddProduct}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#174E38] px-5 text-sm font-semibold text-white hover:bg-[#113C2B] shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-4.5 w-4.5" />
            Add New Plant / Item
          </button>
        )}
      </div>

      {/* Top-Level Section Tabs */}
      <div className="flex gap-2 border-b border-[#E3ECE1] dark:border-[#233028] overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'orders'
              ? 'border-[#174E38] text-[#174E38] dark:text-[#86C493]'
              : 'border-transparent text-[#617062] hover:text-[#242824] dark:hover:text-[#EDF3EE]'
          }`}
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Orders ({adminOrders.length})</span>
          {unreadOrderCount > 0 && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white tabular-nums">
              {unreadOrderCount > 99 ? '99+' : unreadOrderCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'products'
              ? 'border-[#174E38] text-[#174E38] dark:text-[#86C493]'
              : 'border-transparent text-[#617062] hover:text-[#242824] dark:hover:text-[#EDF3EE]'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Products &amp; Stock ({stats.total})</span>
        </button>
      </div>

      {activeTab === 'orders' ? (
        <AdminOrdersSection />
      ) : (
        <>
          {/* Overview KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5B685C] dark:text-[#98A89C]">
            <Layers className="h-4 w-4 text-[#174E38] dark:text-[#86C493]" />
            Total Listed Products
          </div>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE]">
            {stats.total}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5B685C] dark:text-[#98A89C]">
            <PackageCheck className="h-4 w-4 text-[#174E38] dark:text-[#86C493]" />
            Available (In Stock)
          </div>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#174E38] dark:text-[#86C493]">
            {stats.available}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5B685C] dark:text-[#98A89C]">
            <PackageX className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            Unavailable (Out of Stock)
          </div>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {stats.unavailable}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5B685C] dark:text-[#98A89C]">
            <Trash2 className="h-4 w-4 text-[#6B776C]" />
            Removed Listings
          </div>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#4C594D] dark:text-[#A9B9AC]">
            {stats.removed}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B776C]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by plant name, category, brand, or ID..."
            className="w-full h-11 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] pl-10 pr-4 text-sm focus:border-[#174E38] focus:outline-none"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as CategoryId | 'all')}
            aria-label="Filter by category"
            className="h-11 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] px-3 text-sm focus:border-[#174E38] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="Filter by stock status"
            className="h-11 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] px-3 text-sm focus:border-[#174E38] focus:outline-none"
          >
            <option value="all">Active Listings</option>
            <option value="available">Available Only</option>
            <option value="unavailable">Out of Stock</option>
            <option value="deleted">Removed ({stats.removed})</option>
          </select>
        </div>
      </section>

      {/* Listings Table / Responsive Cards */}
      <section className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#617062]">
            No products match your current filters.
          </div>
        ) : (
          <div className="divide-y divide-[#EDF3EC] dark:divide-[#202C24]">
            {filteredItems.map((item) => {
              const isBusy = busyId === item.id;
              const isEditingPrice = editingPriceId === item.id;

              return (
                <article
                  key={item.id}
                  className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4 ${
                    item.isDeleted ? 'opacity-65 bg-[#F8FAF7] dark:bg-[#121915]' : ''
                  }`}
                >
                  {/* Thumbnail + Title */}
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openPhotoManager(item)}
                      disabled={item.isDeleted}
                      title="Manage photograph"
                      className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#DCE8D9] dark:border-[#25352B] group"
                    >
                      <BotanicalVisual
                        imageUrl={item.imageUrl}
                        visualKey={item.visualKey}
                        alt={item.name}
                        className="h-full w-full"
                      />
                      {!item.isDeleted && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                          <ImageIcon className="h-4 w-4" />
                        </span>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm sm:text-base font-semibold text-[#242824] dark:text-[#EDF3EE] truncate">
                          {item.name}
                        </h2>
                        {!item.isDeleted && (
                          <button
                            type="button"
                            onClick={() => openProduct(item.id)}
                            title="View in marketplace"
                            className="text-[#6B776C] hover:text-[#174E38] shrink-0"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#617062] dark:text-[#8E9F92] truncate">
                        {item.subCategory} · {item.brand}
                        {item.isCustom ? ' · Custom listing' : item.isModified && !item.isDeleted ? ' · Edited' : ''}
                        {item.isDeleted ? ' · Removed' : ''}
                      </p>
                      <p className="text-[11px] text-[#7C897D] font-mono truncate">ID: {item.id}</p>
                    </div>
                  </div>

                  {/* Quick Price Editor */}
                  <div className="flex items-center gap-3 shrink-0">
                    {isEditingPrice ? (
                      <div className="flex items-center gap-1.5">
                        <div className="flex flex-col gap-1">
                          <input
                            type="number"
                            min={1}
                            value={quickPrice}
                            onChange={(e) => setQuickPrice(e.target.value)}
                            aria-label="Selling price"
                            placeholder="Price"
                            className="w-24 rounded-lg border border-[#174E38] bg-white dark:bg-[#0F1411] px-2 py-1 text-xs font-semibold tabular-nums"
                          />
                          <input
                            type="number"
                            min={1}
                            value={quickOriginalPrice}
                            onChange={(e) => setQuickOriginalPrice(e.target.value)}
                            aria-label="Original MRP"
                            placeholder="MRP"
                            className="w-24 rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#0F1411] px-2 py-1 text-[11px] tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveQuickPrice(item)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#174E38] text-white"
                          title="Save price"
                        >
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPriceId(null)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4E0D1] dark:border-[#2B3830]"
                          title="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={item.isDeleted}
                        onClick={() => handleStartQuickPrice(item)}
                        title="Click to edit price"
                        className="text-left rounded-xl border border-transparent hover:border-[#D4E0D1] dark:hover:border-[#2B3830] hover:bg-[#F7FAF6] dark:hover:bg-[#1A241E] px-2.5 py-1.5 transition-colors disabled:pointer-events-none"
                      >
                        <p className="text-sm font-bold tabular-nums text-[#242824] dark:text-[#EDF3EE] inline-flex items-center gap-0.5">
                          <IndianRupee className="h-3.5 w-3.5 text-[#4F8A5B]" />
                          {item.price.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] tabular-nums text-[#7C897D]">
                          MRP {formatINR(item.originalPrice)}
                        </p>
                      </button>
                    )}

                    {/* Stock Toggle */}
                    {!item.isDeleted && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleStock(item)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                          item.inStock && item.stockCount > 0
                            ? 'border-[#CFE0CC] bg-[#F2F7F1] text-[#174E38] dark:border-[#2B4333] dark:bg-[#1B2C21] dark:text-[#8BC997]'
                            : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                        }`}
                      >
                        {item.inStock && item.stockCount > 0 ? `In Stock (${item.stockCount})` : 'Out of Stock'}
                      </button>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.isDeleted ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRestoreOrReset(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#174E38] px-3 text-xs font-medium text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openPhotoManager(item)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 text-xs font-medium hover:border-[#174E38] hover:text-[#174E38] dark:hover:text-[#86C493]"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProduct(item)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 text-xs font-medium hover:border-[#174E38] hover:text-[#174E38] dark:hover:text-[#86C493]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {item.isModified && !item.isCustom && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRestoreOrReset(item)}
                            title="Reset to original default listing"
                            className="inline-flex h-9 items-center justify-center rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-2.5 text-xs text-[#5B685C] hover:text-[#174E38]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex h-9 items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900 px-2.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label={`Delete ${item.name}`}
                          title="Delete listing"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}

      {/* ================== PHOTO MANAGER MODAL ================== */}
      {photoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                  Manage Photograph
                </h2>
                <p className="text-xs text-[#5B685C] dark:text-[#98A89C] truncate">{photoTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F2F7F1] dark:hover:bg-[#223028]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE8D9] dark:border-[#25352B]">
              <BotanicalVisual
                imageUrl={photoDraft.trim() || undefined}
                visualKey={photoTarget.visualKey}
                alt={photoTarget.name}
                className="h-full w-full"
              />
            </div>

            <input
              ref={photoFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoFilePick}
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => photoFileRef.current?.click()}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-[#174E38] text-xs font-semibold text-[#174E38] dark:text-[#86C493] hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
              >
                <Upload className="h-4 w-4" />
                Upload New Photo
              </button>
              <button
                type="button"
                onClick={() => setPhotoDraft('')}
                className="flex h-10 items-center justify-center rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                Remove
              </button>
            </div>

            <label className="block text-xs text-[#5B685C] dark:text-[#98A89C]">
              Or paste image URL (https://...)
              <input
                type="text"
                value={photoDraft.startsWith('data:') ? '' : photoDraft}
                onChange={(e) => setPhotoDraft(e.target.value)}
                placeholder={photoDraft.startsWith('data:') ? 'Uploaded photograph ready to save' : 'https://...'}
                className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-xs text-[#242824] dark:text-[#EDF3EE] focus:border-[#174E38] focus:outline-none"
              />
            </label>

            {photoError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{photoError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPhotoTarget(null)}
                className="rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={photoSaving}
                onClick={handleSavePhoto}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#174E38] px-5 py-2 text-sm font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
              >
                {photoSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Photograph
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================== ADD / EDIT PRODUCT MODAL ================== */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overflow-y-auto">
          <form
            onSubmit={handleFormSubmit}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-6 sm:p-7 shadow-2xl space-y-5 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                  {form.isNew ? 'Add New Plant / Product' : 'Edit Product Details'}
                </h2>
                <p className="text-xs text-[#5B685C] dark:text-[#98A89C]">
                  Updates save permanently and appear immediately across the storefront.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F2F7F1] dark:hover:bg-[#223028]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <label className="block sm:col-span-2">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Product Name *</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Fiddle Leaf Fig (Medium Indoor Plant)"
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm text-[#242824] dark:text-[#EDF3EE]"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Category *</span>
                <select
                  value={form.category}
                  onChange={(e) => {
                    const cat = e.target.value as CategoryId;
                    setForm((p) => ({
                      ...p,
                      category: cat,
                      subCategory: DEFAULT_SUBCATEGORIES[cat],
                      visualKey: DEFAULT_VISUAL_KEYS[cat],
                      isLivePlant: cat === 'plants',
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#0F1411] px-3 py-2 text-sm"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Subcategory *</span>
                <input
                  required
                  value={form.subCategory}
                  onChange={(e) => setForm((p) => ({ ...p, subCategory: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Brand / Nursery</span>
                <input
                  value={form.brand}
                  onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Delivery Days</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={form.deliveryDays}
                  onChange={(e) => setForm((p) => ({ ...p, deliveryDays: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Selling Price (₹) *</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Original MRP (₹)</span>
                <input
                  type="number"
                  min={1}
                  value={form.originalPrice}
                  onChange={(e) => setForm((p) => ({ ...p, originalPrice: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Stock Count *</span>
                <input
                  required
                  type="number"
                  min={0}
                  value={form.stockCount}
                  onChange={(e) => {
                    const v = e.target.value;
                    setForm((p) => ({ ...p, stockCount: v, inStock: Number(v) > 0 }));
                  }}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </label>

              <label className="flex items-center gap-2.5 pt-5 text-sm font-medium text-[#242824] dark:text-[#EDF3EE]">
                <input
                  type="checkbox"
                  checked={form.inStock}
                  onChange={(e) => setForm((p) => ({ ...p, inStock: e.target.checked }))}
                  className="h-4 w-4 accent-[#174E38]"
                />
                Available for purchase
              </label>

              <label className="block sm:col-span-2">
                <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Description *</span>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Highlight size, leaf beauty, pot inclusion, and benefits..."
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
                />
              </label>

              {/* Photo Preview + Upload inside full form */}
              <div className="sm:col-span-2 space-y-2 rounded-2xl border border-[#E3ECE1] dark:border-[#233028] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Product Photograph</span>
                  <div className="flex gap-2">
                    <input
                      ref={formFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFormFilePick}
                    />
                    <button
                      type="button"
                      onClick={() => formFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#174E38] px-2.5 py-1 text-xs font-medium text-[#174E38] dark:text-[#86C493]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload
                    </button>
                    {form.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, imageUrl: '' }))}
                        className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] px-2.5 py-1 text-xs text-rose-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-[#DCE8D9] dark:border-[#25352B]">
                    <BotanicalVisual
                      imageUrl={form.imageUrl.trim() || undefined}
                      visualKey={form.visualKey}
                      alt={form.name || 'Preview'}
                      className="h-full w-full"
                    />
                  </div>
                  <input
                    type="text"
                    value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                    onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder={form.imageUrl.startsWith('data:') ? 'Uploaded photo attached' : 'Or paste https:// image URL'}
                    className="flex-1 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {form.isLivePlant && (
                <>
                  <label className="block">
                    <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Scientific Name</span>
                    <input
                      value={form.scientificName}
                      onChange={(e) => setForm((p) => ({ ...p, scientificName: e.target.value }))}
                      placeholder="e.g., Ficus lyrata"
                      className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Sunlight</span>
                    <input
                      value={form.sunlight}
                      onChange={(e) => setForm((p) => ({ ...p, sunlight: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Watering</span>
                    <input
                      value={form.watering}
                      onChange={(e) => setForm((p) => ({ ...p, watering: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#4C594D] dark:text-[#A9B9AC]">Difficulty</span>
                    <select
                      value={form.difficulty}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, difficulty: e.target.value as ProductFormState['difficulty'] }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#0F1411] px-3 py-2 text-sm"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </label>
                </>
              )}
            </div>

            {formError && (
              <p className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E3ECE1] dark:border-[#233028]">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#174E38] px-5 py-2 text-sm font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
              >
                {formSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                {form.isNew ? 'Publish Listing' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================== DELETE CONFIRMATION MODAL ================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-6 shadow-2xl space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
              Remove listing?
            </h2>
            <p className="text-sm text-[#5B685C] dark:text-[#98A89C] leading-relaxed">
              <strong>{deleteTarget.name}</strong> will be immediately removed from the public Plantify marketplace.
              {deleteTarget.isCustom
                ? ' Custom listings are deleted permanently.'
                : ' Built-in listings can be restored later from the Removed filter.'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleteBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete Listing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
