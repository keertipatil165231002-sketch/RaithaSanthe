export type UserRole = 'FARMER' | 'CUSTOMER' | 'ADMIN';

export type CropCategory =
  | 'Vegetables'
  | 'Fruits'
  | 'Grains & Millets'
  | 'Pulses'
  | 'Spices & Coffee'
  | 'Oilseeds';

export type CropUnit = 'kg' | 'quintal' | 'dozen' | 'bundle' | 'crate';

export type CropStatus = 'AVAILABLE' | 'LOW_STOCK' | 'SOLD_OUT';

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  phone: string;
  district: string;
  village: string;
  active: number;
  created_at: string;
}

export interface SafeUser {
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

export interface CropRecord {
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
}

export interface MarketRecord {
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

export interface MarketPriceRecord {
  id: number;
  market_id: number;
  crop_name: string;
  category: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  unit: string;
  recorded_date: string;
  is_live?: number;
  market_name?: string;
  market_name_kn?: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  maps_url?: string;
  distance_km?: number | null;
}

export type InquiryStatus = 'New' | 'Contacted' | 'Closed';

export interface InquiryRecord {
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
}

export interface PriceTrendPoint {
  recorded_date: string;
  avg_modal_price: number;
  min_price: number;
  max_price: number;
}

