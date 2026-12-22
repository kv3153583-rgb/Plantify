export type CategoryId =
  | 'plants'
  | 'seeds'
  | 'fertilizers'
  | 'medicines'
  | 'pots'
  | 'equipment';

export type RouteView =
  | 'home'
  | 'categories'
  | 'search'
  | 'product'
  | 'doctor'
  | 'care'
  | 'cart'
  | 'profile'
  | 'admin';

export interface PlantCareInfo {
  commonName: string;
  scientificName: string;
  sunlight: string;
  watering: string;
  soil: string;
  temperature: string;
  height: string;
  difficulty: 'Easy' | 'Moderate' | 'Expert';
  suitability: 'Indoor' | 'Outdoor' | 'Indoor & Outdoor';
  careInstructions: string;
  airPurifying?: boolean;
  petFriendly?: boolean;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: CategoryId;
  subCategory: string;
  price: number;
  originalPrice: number;
  rating: number;
  reviewCount: number;
  inStock: boolean;
  stockCount: number;
  description: string;
  specs: Record<string, string>;
  tags: string[];
  /** Either a real generated asset URL under /src/assets/images/... or null (falls back to art-directed BotanicalVisual) */
  imageUrl?: string;
  /** Visual variant key for BotanicalVisual SVG/CSS artwork when imageUrl is not set or as gallery alternates */
  visualKey: string;
  accentHue?: string;
  isLivePlant?: boolean;
  plantInfo?: PlantCareInfo;
  badges?: string[];
  sections: string[];
  deliveryDays: number;
}

export interface Review {
  id: string;
  uid: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface CartEntry {
  productId: string;
  quantity: number;
}

export interface Address {
  id: string;
  uid: string;
  label: string;
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
  createdAt?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  visualKey: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type OrderPaymentStatus = 'pending' | 'paid' | 'refunded';

export interface Order {
  id: string;
  uid: string;
  orderNumber: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'COD' | 'UPI' | 'CARD';
  paymentStatus: OrderPaymentStatus;
  shippingAddress: Omit<Address, 'id' | 'uid' | 'isDefault' | 'createdAt'>;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  status: OrderStatus;
  isRead?: boolean;
  readAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PlantDiagnosis {
  id?: string;
  isClear: boolean;
  clarityNote?: string;
  identifiedPlant: string;
  scientificName: string;
  isHealthy: boolean;
  possibleDisease: string;
  confidenceScore: number;
  symptoms: string[];
  possibleCauses: string[];
  treatment: string[];
  prevention: string[];
  matchedProductIds: string[];
  disclaimer: string;
  thumbnailDataUrl?: string;
  createdAt?: string;
}

export interface GrowthLog {
  id: string;
  date: string;
  heightCm: number;
  note: string;
}

export interface CarePlant {
  id: string;
  uid: string;
  nickname: string;
  species: string;
  location: string;
  imageThumb?: string;
  wateringIntervalDays: number;
  fertilizerIntervalDays: number;
  lastWateredDate: string;
  lastFertilizedDate: string;
  notes?: string;
  growthLogs: GrowthLog[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: 'order' | 'care' | 'system';
  read: boolean;
  createdAt: string;
}

export interface SmartSearchResponse {
  query: string;
  mode: 'text' | 'ai' | 'camera' | 'voice';
  intent?: 'shopping' | 'gardening_advice' | 'hybrid';
  assistantMessage?: string;
  gardeningTip?: string;
  identifiedItem?: string;
  confidenceScore?: number;
  matchedProductIds: string[];
  suggestedCategory?: string;
  maxPriceDetected?: number;
  suggestedFollowUps?: string[];
  previewImageUrl?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  defaultLocation: string;
  themePreference: 'light' | 'dark';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  mimeType?: string;
  identifiedPlant?: string;
  isUnclearImage?: boolean;
  matchedProductIds?: string[];
  suggestedFollowUps?: string[];
  createdAt: string;
  isError?: boolean;
}

export interface CatalogProductOverride {
  id: string;
  name: string;
  brand?: string;
  category: CategoryId;
  subCategory: string;
  price: number;
  originalPrice: number;
  inStock: boolean;
  stockCount: number;
  description: string;
  imageUrl?: string;
  visualKey?: string;
  isLivePlant?: boolean;
  isCustom?: boolean;
  isDeleted: boolean;
  deliveryDays?: number;
  rating?: number;
  reviewCount?: number;
  tags?: string[];
  sections?: string[];
  plantInfo?: PlantCareInfo;
  updatedBy?: string;
  updatedAt?: string;
}

export interface AdminCatalogItem extends Product {
  isCustom?: boolean;
  isModified?: boolean;
  isDeleted?: boolean;
}

