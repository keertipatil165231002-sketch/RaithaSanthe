export type UserRole = 'FARMER' | 'CUSTOMER' | 'ADMIN';
export type Language = 'en' | 'kn';

export type CropCategory =
  | 'Vegetables'
  | 'Fruits'
  | 'Grains & Millets'
  | 'Pulses'
  | 'Spices & Coffee'
  | 'Oilseeds';

export type CropUnit = 'kg' | 'quintal' | 'dozen' | 'bundle' | 'crate';
export type CropStatus = 'AVAILABLE' | 'LOW_STOCK' | 'SOLD_OUT';
export type InquiryStatus = 'New' | 'Contacted' | 'Closed';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  district: string;
  village: string;
  active: boolean;
  created_at: string;
}

export interface DistrictCoord {
  name: string;
  lat: number;
  lng: number;
}

export interface Crop {
  id: number;
  farmer_id: number;
  crop_name: string;
  crop_name_kn: string;
  category: CropCategory;
  quantity: number;
  unit: CropUnit;
  price: number;
  district: string;
  village: string;
  latitude: number;
  longitude: number;
  harvest_date: string;
  status: CropStatus;
  description: string;
  image_url: string;
  created_at: string;
  farmer_name?: string;
  farmer_phone?: string;
  farmer_email?: string;
  is_favourite?: boolean;
  distance_km?: number | null;
  apmc_modal_price?: number | null;
  apmc_diff_pct?: number | null;
}

export interface Inquiry {
  id: number;
  crop_id: number;
  farmer_id: number;
  buyer_user_id: number | null;
  buyer_name: string;
  buyer_phone: string;
  needed_quantity: number;
  message: string;
  status: InquiryStatus;
  created_at: string;
  crop_name?: string;
  crop_name_kn?: string;
  crop_unit?: CropUnit;
  crop_district?: string;
  crop_village?: string;
  farmer_name?: string;
}

export interface Market {
  id: number;
  name: string;
  name_kn: string;
  address: string;
  district: string;
  market_days: string;
  hours: string;
  phone: string;
  latitude: number;
  longitude: number;
  maps_url: string;
  distance_km?: number | null;
}

export interface MarketPriceComparison {
  id: number;
  market_id: number;
  crop_name: string;
  category: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  unit: string;
  recorded_date: string;
  market_name: string;
  market_name_kn: string;
  district: string;
  latitude: number;
  longitude: number;
  maps_url: string;
  is_cheapest: boolean;
  distance_km: number | null;
}

export interface PriceTrendPoint {
  recorded_date: string;
  avg_modal_price: number;
  min_price: number;
  max_price: number;
}

export interface PriceRecommendation {
  signal: 'GOOD_TO_SELL' | 'WAIT' | 'NORMAL';
  todayAvg: number;
  sevenDayAvg: number;
  diffPct: number;
  latestDate: string | null;
}

export interface FarmerPriceBenchmark {
  count: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  unit: string;
}

export interface AdminStats {
  totalUsers: number;
  totalFarmers: number;
  totalCustomers: number;
  totalCrops: number;
  availableCrops: number;
  totalMarkets: number;
  totalPrices: number;
  totalInquiries?: number;
}

export type AppView =
  | 'home'
  | 'crops'
  | 'crop-detail'
  | 'compare'
  | 'markets'
  | 'favourites'
  | 'farmer-dashboard'
  | 'admin-dashboard'
  | 'login'
  | 'register'
  | 'profile'
  | 'forbidden'
  | 'not-found'
  | 'server-error';
