import { executeSql, queryAll, queryOne } from './db.ts';
import type { MarketRecord } from './types.ts';

// Official Open Government Data (data.gov.in) AGMARKNET resource ID:
// "Current Daily Price of Various Commodities from Various Markets (Mandi)"
const AGMARKNET_RESOURCE_URL = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';

interface TrackedCommoditySpec {
  cropName: string;
  category: string;
  unit: 'kg' | 'quintal';
  aliases: string[];
}

const TRACKED_COMMODITIES: TrackedCommoditySpec[] = [
  { cropName: 'Tomato', category: 'Vegetables', unit: 'kg', aliases: ['tomato'] },
  { cropName: 'Red Onion', category: 'Vegetables', unit: 'kg', aliases: ['onion', 'red onion'] },
  { cropName: 'Potato', category: 'Vegetables', unit: 'kg', aliases: ['potato'] },
  {
    cropName: 'Finger Millet (Ragi)',
    category: 'Grains & Millets',
    unit: 'quintal',
    aliases: ['ragi', 'finger millet'],
  },
  {
    cropName: 'Sona Masoori Rice',
    category: 'Grains & Millets',
    unit: 'quintal',
    aliases: ['rice', 'paddy', 'sona masoori'],
  },
  {
    cropName: 'Toor Dal',
    category: 'Pulses',
    unit: 'kg',
    aliases: ['arhar', 'tur', 'toor', 'red gram'],
  },
  {
    cropName: 'Byadagi Chilli',
    category: 'Spices & Coffee',
    unit: 'kg',
    aliases: ['dry chillies', 'byadagi', 'chilli red'],
  },
  {
    cropName: 'Yelakki Banana',
    category: 'Fruits',
    unit: 'kg',
    aliases: ['banana', 'yelakki'],
  },
  {
    cropName: 'Green Chilli',
    category: 'Vegetables',
    unit: 'kg',
    aliases: ['green chilli', 'chilli green'],
  },
];

const DISTRICT_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru Urban',
  bengaluru: 'Bengaluru Urban',
  mysore: 'Mysuru',
  mysuru: 'Mysuru',
  belgaum: 'Belagavi',
  belagavi: 'Belagavi',
  hubli: 'Dharwad',
  hubballi: 'Dharwad',
  dharwad: 'Dharwad',
  shimoga: 'Shivamogga',
  shivamogga: 'Shivamogga',
  tumkur: 'Tumakuru',
  tumakuru: 'Tumakuru',
  gulbarga: 'Kalaburagi',
  kalaburagi: 'Kalaburagi',
  davanagere: 'Davanagere',
  davangere: 'Davanagere',
  kolar: 'Kolar',
  mandya: 'Mandya',
  hassan: 'Hassan',
  haveri: 'Haveri',
  byadagi: 'Haveri',
  byadgi: 'Haveri',
};

function matchCommodity(raw: string): TrackedCommoditySpec | null {
  const lower = raw.toLowerCase().trim();
  if (!lower) return null;
  for (const spec of TRACKED_COMMODITIES) {
    if (spec.aliases.some((alias) => lower.includes(alias))) {
      return spec;
    }
  }
  return null;
}

function matchMarket(
  rawMarket: string,
  rawDistrict: string,
  markets: MarketRecord[]
): MarketRecord | null {
  const marketLower = rawMarket.toLowerCase().trim();
  const distLower = rawDistrict.toLowerCase().trim();

  // Direct substring match against market name
  for (const m of markets) {
    const mName = m.name.toLowerCase();
    const firstWord = mName.split(' ')[0];
    if (marketLower && (mName.includes(marketLower) || marketLower.includes(firstWord))) {
      return m;
    }
  }

  // District alias match
  for (const [alias, canonicalDistrict] of Object.entries(DISTRICT_ALIASES)) {
    if (distLower.includes(alias) || marketLower.includes(alias)) {
      const hit = markets.find((m) => m.district === canonicalDistrict);
      if (hit) return hit;
    }
  }

  return null;
}

function parseAgmarknetDate(raw: unknown): string {
  if (typeof raw !== 'string') return new Date().toISOString().slice(0, 10);
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ddmmyyyy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export async function recordSyncMeta(
  source: string,
  recordsSynced: number,
  lastError = ''
): Promise<void> {
  const now = new Date().toISOString();
  await executeSql(
    `INSERT INTO apmc_sync_meta (id, source, last_synced_at, records_synced, last_error)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       source = excluded.source,
       last_synced_at = excluded.last_synced_at,
       records_synced = excluded.records_synced,
       last_error = excluded.last_error`,
    [source, now, recordsSynced, lastError]
  );
}

export async function upsertMarketPriceRow(params: {
  marketId: number;
  cropName: string;
  category: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  unit: string;
  recordedDate: string;
  isLive: number;
}): Promise<void> {
  await executeSql(
    `DELETE FROM market_prices WHERE market_id = ? AND crop_name = ? AND recorded_date = ?`,
    [params.marketId, params.cropName, params.recordedDate]
  );
  await executeSql(
    `INSERT INTO market_prices (market_id, crop_name, category, min_price, max_price, modal_price, unit, recorded_date, is_live)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.marketId,
      params.cropName,
      params.category,
      params.minPrice,
      Math.max(params.minPrice, params.maxPrice),
      params.modalPrice,
      params.unit,
      params.recordedDate,
      params.isLive,
    ]
  );
}

export interface SyncLiveResult {
  ok: boolean;
  recordsSynced: number;
  errorCode?: string;
  message?: string;
}

export async function syncLiveApmcFromDataGov(): Promise<SyncLiveResult> {
  const apiKey = process.env.DATA_GOV_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      recordsSynced: 0,
      errorCode: 'AGMARKNET_KEY_MISSING',
      message: 'DATA_GOV_API_KEY is not configured on the server.',
    };
  }

  const url = new URL(AGMARKNET_RESOURCE_URL);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '500');
  url.searchParams.set('filters[state.keyword]', 'Karnataka');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const resp = await fetch(url.toString(), { signal: controller.signal });
    if (!resp.ok) {
      const msg = `AGMARKNET API responded with status ${resp.status}.`;
      await recordSyncMeta('agmarknet_data_gov', 0, msg);
      return { ok: false, recordsSynced: 0, errorCode: 'AGMARKNET_UPSTREAM_ERROR', message: msg };
    }

    const json = (await resp.json()) as {
      records?: Array<Record<string, unknown>>;
    };
    const records = Array.isArray(json.records) ? json.records : [];
    const markets = await queryAll<MarketRecord>('SELECT * FROM markets');

    let synced = 0;
    for (const rec of records) {
      const rawCommodity = String(rec.commodity ?? rec.Commodity ?? '');
      const spec = matchCommodity(rawCommodity);
      if (!spec) continue;

      const rawMarket = String(rec.market ?? rec.Market ?? '');
      const rawDistrict = String(rec.district ?? rec.District ?? '');
      const market = matchMarket(rawMarket, rawDistrict, markets);
      if (!market) continue;

      const minQ = Number(rec.min_price ?? rec.Min_Price ?? 0);
      const maxQ = Number(rec.max_price ?? rec.Max_Price ?? 0);
      const modalQ = Number(rec.modal_price ?? rec.Modal_Price ?? 0);
      if (!modalQ || Number.isNaN(modalQ) || modalQ <= 0) continue;

      const divisor = spec.unit === 'kg' ? 100 : 1;
      const roundPrice = (n: number) => Math.max(1, Math.round((n / divisor) * 10) / 10);

      const minPrice = roundPrice(minQ > 0 ? minQ : modalQ * 0.9);
      const maxPrice = roundPrice(maxQ > 0 ? maxQ : modalQ * 1.1);
      const modalPrice = roundPrice(modalQ);
      const recordedDate = parseAgmarknetDate(rec.arrival_date ?? rec.Arrival_Date);

      await upsertMarketPriceRow({
        marketId: Number(market.id),
        cropName: spec.cropName,
        category: spec.category,
        minPrice,
        modalPrice,
        maxPrice,
        unit: spec.unit,
        recordedDate,
        isLive: 1,
      });
      synced += 1;
    }

    await recordSyncMeta('agmarknet_data_gov', synced, '');
    return { ok: true, recordsSynced: synced };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AGMARKNET fetch failed';
    await recordSyncMeta('agmarknet_data_gov', 0, msg).catch(() => {});
    return { ok: false, recordsSynced: 0, errorCode: 'AGMARKNET_UPSTREAM_ERROR', message: msg };
  } finally {
    clearTimeout(timeout);
  }
}

export async function maybeAutoSyncApmcOnStartup(): Promise<void> {
  if (!process.env.DATA_GOV_API_KEY?.trim()) return;
  const today = new Date().toISOString().slice(0, 10);
  const existingToday = await queryOne<{ id: number }>(
    'SELECT id FROM market_prices WHERE recorded_date = ? AND is_live = 1 LIMIT 1',
    [today]
  );
  if (existingToday) return;
  await syncLiveApmcFromDataGov().catch(() => {});
}
