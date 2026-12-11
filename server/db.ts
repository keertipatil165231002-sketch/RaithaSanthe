import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { createClient, type Client, type InValue, type ResultSet } from '@libsql/client';

const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
const tursoAuthToken = process.env.TURSO_AUTH_TOKEN?.trim();

export const isTurso = Boolean(tursoUrl);

let dbUrl: string;
if (tursoUrl) {
  dbUrl = tursoUrl;
} else {
  const DATA_DIR = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  dbUrl = `file:${path.join(DATA_DIR, 'farmer_market.db')}`;
}

export const db: Client = createClient({
  url: dbUrl,
  ...(tursoAuthToken ? { authToken: tursoAuthToken } : {}),
});

export async function queryAll<T>(sql: string, args: InValue[] = []): Promise<T[]> {
  const res = await db.execute({ sql, args });
  return res.rows as unknown as T[];
}

export async function queryOne<T>(sql: string, args: InValue[] = []): Promise<T | undefined> {
  const res = await db.execute({ sql, args });
  return res.rows[0] as unknown as T | undefined;
}

export async function executeSql(sql: string, args: InValue[] = []): Promise<ResultSet> {
  return db.execute({ sql, args });
}

export async function initDatabase(): Promise<void> {
  if (!isTurso) {
    await db.execute('PRAGMA journal_mode = WAL;');
  }
  await db.execute('PRAGMA foreign_keys = ON;');

  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('FARMER', 'CUSTOMER', 'ADMIN')),
      phone TEXT NOT NULL,
      district TEXT NOT NULL,
      village TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      crop_name TEXT NOT NULL,
      crop_name_kn TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL CHECK(category IN ('Vegetables', 'Fruits', 'Grains & Millets', 'Pulses', 'Spices & Coffee', 'Oilseeds')),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL CHECK(unit IN ('kg', 'quintal', 'dozen', 'bundle', 'crate')),
      price REAL NOT NULL,
      district TEXT NOT NULL,
      village TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      harvest_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('AVAILABLE', 'LOW_STOCK', 'SOLD_OUT')) DEFAULT 'AVAILABLE',
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS markets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_kn TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      district TEXT NOT NULL,
      market_days TEXT NOT NULL,
      hours TEXT NOT NULL,
      phone TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      maps_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      market_id INTEGER NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
      crop_name TEXT NOT NULL,
      category TEXT NOT NULL,
      min_price REAL NOT NULL,
      max_price REAL NOT NULL,
      modal_price REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'kg',
      recorded_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS favourites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      crop_id INTEGER NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, crop_id)
    );

    CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crop_id INTEGER NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      buyer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      buyer_name TEXT NOT NULL,
      buyer_phone TEXT NOT NULL,
      needed_quantity REAL NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('New', 'Contacted', 'Closed')) DEFAULT 'New',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crop_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uploader_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS apmc_sync_meta (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      source TEXT NOT NULL DEFAULT 'seed',
      last_synced_at TEXT NOT NULL DEFAULT '',
      records_synced INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_crops_district ON crops(district);
    CREATE INDEX IF NOT EXISTS idx_crops_category ON crops(category);
    CREATE INDEX IF NOT EXISTS idx_crops_farmer ON crops(farmer_id);
    CREATE INDEX IF NOT EXISTS idx_prices_crop ON market_prices(crop_name);
    CREATE INDEX IF NOT EXISTS idx_prices_market ON market_prices(market_id);
    CREATE INDEX IF NOT EXISTS idx_prices_date ON market_prices(recorded_date);
    CREATE INDEX IF NOT EXISTS idx_inquiries_farmer ON inquiries(farmer_id);
    CREATE INDEX IF NOT EXISTS idx_inquiries_crop ON inquiries(crop_id);
    CREATE INDEX IF NOT EXISTS idx_inquiries_buyer ON inquiries(buyer_user_id);
  `);

  // Additive column migrations (safe for existing Turso/SQLite databases)
  const userCols = await queryAll<{ name: string }>('PRAGMA table_info(users)');
  if (!userCols.some((col) => col.name === 'admin_claimed')) {
    await db.execute('ALTER TABLE users ADD COLUMN admin_claimed INTEGER NOT NULL DEFAULT 0;');
  }

  const priceCols = await queryAll<{ name: string }>('PRAGMA table_info(market_prices)');
  if (!priceCols.some((col) => col.name === 'is_live')) {
    await db.execute('ALTER TABLE market_prices ADD COLUMN is_live INTEGER NOT NULL DEFAULT 0;');
  }
}

export const KARNATAKA_DISTRICTS: Record<string, { lat: number; lng: number }> = {
  Bagalkote: { lat: 16.1691, lng: 75.6615 },
  Ballari: { lat: 15.1394, lng: 76.9214 },
  Belagavi: { lat: 15.8497, lng: 74.4977 },
  'Bengaluru Rural': { lat: 13.2846, lng: 77.6078 },
  'Bengaluru Urban': { lat: 12.9716, lng: 77.5946 },
  Bidar: { lat: 17.9104, lng: 77.5199 },
  Chamarajanagar: { lat: 11.9261, lng: 76.9437 },
  Chikkaballapur: { lat: 13.4355, lng: 77.7315 },
  Chikkamagaluru: { lat: 13.3161, lng: 75.772 },
  Chitradurga: { lat: 14.2251, lng: 76.398 },
  'Dakshina Kannada': { lat: 12.8438, lng: 75.2479 },
  Davanagere: { lat: 14.4644, lng: 75.9218 },
  Dharwad: { lat: 15.4589, lng: 75.0078 },
  Gadag: { lat: 15.4315, lng: 75.6355 },
  Hassan: { lat: 13.0033, lng: 76.1004 },
  Haveri: { lat: 14.7951, lng: 75.3991 },
  Kalaburagi: { lat: 17.3297, lng: 76.8343 },
  Kodagu: { lat: 12.3375, lng: 75.8069 },
  Kolar: { lat: 13.1362, lng: 78.1291 },
  Koppal: { lat: 15.3505, lng: 76.1548 },
  Mandya: { lat: 12.5218, lng: 76.8951 },
  Mysuru: { lat: 12.2958, lng: 76.6394 },
  Raichur: { lat: 16.212, lng: 77.3439 },
  Ramanagara: { lat: 12.715, lng: 77.2814 },
  Shivamogga: { lat: 13.9299, lng: 75.5681 },
  Tumakuru: { lat: 13.3379, lng: 77.1173 },
  Udupi: { lat: 13.3409, lng: 74.7421 },
  'Uttara Kannada': { lat: 14.7937, lng: 74.6869 },
  Vijayanagara: { lat: 15.2689, lng: 76.3909 },
  Vijayapura: { lat: 16.8302, lng: 75.71 },
  Yadgir: { lat: 16.7702, lng: 77.1376 },
};

/**
 * Computes great-circle distance in kilometers between two coordinates using the Haversine formula.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
