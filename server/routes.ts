import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router, type NextFunction, type RequestHandler, type Response } from 'express';
import type { InValue } from '@libsql/client';
import {
  attachUser,
  clearSessionCookie,
  createRateLimiter,
  createSession,
  deleteSession,
  extractToken,
  isAdminNeedsSetup, 
  requireAuth,
  requireRole,
  setSessionCookie,
  toSafeUser,
  type AuthenticatedRequest,
} from './auth.ts';
import { recordSyncMeta, syncLiveApmcFromDataGov, upsertMarketPriceRow } from './apmcSync.ts';
import { executeSql, haversineKm, isTurso, KARNATAKA_DISTRICTS, queryAll, queryOne } from './db.ts';
import type {
  CropCategory,
  CropRecord,
  CropStatus,
  CropUnit,
  InquiryRecord,
  InquiryStatus,
  MarketPriceRecord,
  MarketRecord,
  PriceTrendPoint,
  UserRecord,
  UserRole,
} from './types.ts';

const VALID_CATEGORIES: CropCategory[] = [
  'Vegetables',
  'Fruits',
  'Grains & Millets',
  'Pulses',
  'Spices & Coffee',
  'Oilseeds',
];
const VALID_UNITS: CropUnit[] = ['kg', 'quintal', 'dozen', 'bundle', 'crate'];
const VALID_STATUSES: CropStatus[] = ['AVAILABLE', 'LOW_STOCK', 'SOLD_OUT'];
const VALID_INQUIRY_STATUSES: InquiryStatus[] = ['New', 'Contacted', 'Closed'];

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    fn(req as AuthenticatedRequest, res, next).catch(next);
  };
}

function isValidIndianPhone(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const cleaned = raw.replace(/[\s()-]/g, '');
  return /^(\+91)?[6-9]\d{9}$/.test(cleaned);
}

function validateImageUrl(raw: unknown): { ok: true; value: string } | { ok: false } {
  if (raw === undefined || raw === null) return { ok: true, value: '' };
  if (typeof raw !== 'string') return { ok: false };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > 1000) return { ok: false };
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return { ok: true, value: trimmed };
  }
  if (/^\/api\/media\/\d+$/.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false };
  }
}

function detectImageMime(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const inquiryLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 8,
  message: 'Too many purchase inquiries submitted. Please wait a few minutes before sending another.',
});

export const apiRouter = Router();
apiRouter.use(attachUser);

// Health check
apiRouter.get('/health', (_req, res: Response) => {
  res.json({
    status: 'ok',
    database: isTurso ? 'turso' : 'sqlite-local',
    region: 'Karnataka',
  });
});

// Karnataka Districts Metadata (all 31 districts)
apiRouter.get('/meta/districts', (_req, res: Response) => {
  const districts = Object.entries(KARNATAKA_DISTRICTS)
    .map(([name, coords]) => ({ name, ...coords }))
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json({ districts });
});

// Public Live Stats Summary
apiRouter.get(
  '/meta/stats',
  asyncHandler(async (_req, res: Response) => {
    const [totalCropsRow, availableCropsRow, totalMarketsRow, totalPricesRow] = await Promise.all([
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM crops'),
      queryOne<{ count: number }>("SELECT COUNT(*) as count FROM crops WHERE status != 'SOLD_OUT'"),
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM markets'),
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM market_prices'),
    ]);

    res.json({
      totalCrops: Number(totalCropsRow?.count ?? 0),
      availableCrops: Number(availableCropsRow?.count ?? 0),
      totalMarkets: Number(totalMarketsRow?.count ?? 0),
      totalDistricts: Object.keys(KARNATAKA_DISTRICTS).length,
      totalPrices: Number(totalPricesRow?.count ?? 0),
    });
  })
);

// ---------------- AUTH ----------------

apiRouter.get(
  '/auth/status',
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const adminNeedsSetup = await isAdminNeedsSetup();
    const requiresSetupToken = Boolean(process.env.ADMIN_SETUP_TOKEN?.trim());
    res.json({ adminNeedsSetup, requiresSetupToken });
  })
);

apiRouter.post(
  '/auth/admin-setup',
  authLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const needsSetup = await isAdminNeedsSetup();
    if (!needsSetup) {
      res.status(403).json({
        error: 'Administrator password is already configured.',
        code: 'ADMIN_ALREADY_CONFIGURED',
      });
      return;
    }

    const expectedToken = process.env.ADMIN_SETUP_TOKEN?.trim();
    if (expectedToken) {
      const providedToken = typeof req.body?.setupToken === 'string' ? req.body.setupToken.trim() : '';
      const a = Buffer.from(providedToken, 'utf8');
      const b = Buffer.from(expectedToken, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({
          error: 'Valid administrator setup token is required.',
          code: 'INVALID_SETUP_TOKEN',
        });
        return;
      }
    }

    const { password } = req.body || {};
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({
        error: 'Administrator password must be at least 8 characters.',
        code: 'ADMIN_PASSWORD_SHORT',
      });
      return;
    }

    const hash = bcrypt.hashSync(password, 10);
    await executeSql(
      "UPDATE users SET password_hash = ?, admin_claimed = 1, active = 1 WHERE email = 'admin@farmermarket.com' AND role = 'ADMIN'",
      [hash]
    );

    const adminRow = await queryOne<UserRecord>(
      "SELECT * FROM users WHERE email = 'admin@farmermarket.com' AND role = 'ADMIN'"
    );
    if (!adminRow) {
      res.status(500).json({ error: 'Administrator account not found.', code: 'ADMIN_NOT_FOUND' });
      return;
    }

    const token = await createSession(Number(adminRow.id));
    setSessionCookie(res, token);
    res.status(201).json({ user: toSafeUser(adminRow), token });
  })
);

apiRouter.post(
  '/auth/register',
  authLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { name, email, password, role, phone, district, village } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.', field: 'name' });
      return;
    }
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.', field: 'email' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.', field: 'password' });
      return;
    }
    // Public registration strictly allows ONLY FARMER or CUSTOMER; ADMIN or anything else is ignored.
    const requestedRole: UserRole = role === 'FARMER' ? 'FARMER' : 'CUSTOMER';
    if (!isValidIndianPhone(phone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (optional +91).', field: 'phone' });
      return;
    }
    if (!district || typeof district !== 'string' || !KARNATAKA_DISTRICTS[district]) {
      res.status(400).json({ error: 'Please select a valid Karnataka district.', field: 'district' });
      return;
    }

    const existing = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists.',
        field: 'email',
        code: 'EMAIL_EXISTS',
      });
      return;
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = await executeSql(
      `INSERT INTO users (name, email, password_hash, role, phone, district, village, active, admin_claimed)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)`,
      [
        name.trim(),
        normalizedEmail,
        passwordHash,
        requestedRole,
        String(phone).trim(),
        district,
        typeof village === 'string' ? village.trim() : '',
      ]
    );

    const userRow = await queryOne<UserRecord>('SELECT * FROM users WHERE id = ?', [Number(result.lastInsertRowid)]);
    if (!userRow) {
      res.status(500).json({ error: 'Failed to load created user.' });
      return;
    }
    const token = await createSession(Number(userRow.id));
    setSessionCookie(res, token);

    res.status(201).json({ user: toSafeUser(userRow), token });
  })
);

apiRouter.post(
  '/auth/login',
  
  authLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Email and password are required.', code: 'EMAIL_PASSWORD_REQUIRED' });
      return;
    }

    const userRow = await queryOne<UserRecord>('SELECT * FROM users WHERE email = ?', [normalizedEmail]);
    if (!userRow) {
      res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }

    if (userRow.role === 'ADMIN' && (await isAdminNeedsSetup())) {
      res.status(403).json({
        error: 'Administrator password is not configured yet. Please complete first-time admin setup.',
        code: 'ADMIN_SETUP_REQUIRED',
      });
      return;
    }

    if (!userRow.password_hash || !bcrypt.compareSync(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }
    if (!userRow.active) {
      res.status(403).json({
        error: 'Your account has been deactivated by an administrator.',
        code: 'ACCOUNT_DISABLED',
      });
      return;
    }

    const token = await createSession(Number(userRow.id));
    setSessionCookie(res, token);
    res.json({ user: toSafeUser(userRow), token });
  })
);

apiRouter.post(
  '/auth/logout',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { token } = extractToken(req);
    if (token) {
      await deleteSession(token);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  })
);

apiRouter.get('/auth/me', (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user || null });
});

apiRouter.put(
  '/auth/profile',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const existing = await queryOne<UserRecord>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (!existing) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const { name, phone, district, village, currentPassword, newPassword } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.', field: 'name' });
      return;
    }
    if (!isValidIndianPhone(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (optional +91).', field: 'phone' });
      return;
    }
    if (!district || typeof district !== 'string' || !KARNATAKA_DISTRICTS[district]) {
      res.status(400).json({ error: 'Please select a valid Karnataka district.', field: 'district' });
      return;
    }

    let nextHash = existing.password_hash;
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.', field: 'newPassword' });
        return;
      }
      if (
        typeof currentPassword !== 'string' ||
        !existing.password_hash ||
        !bcrypt.compareSync(currentPassword, existing.password_hash)
      ) {
        res.status(400).json({
          error: 'Current password is incorrect.',
          field: 'currentPassword',
          code: 'CURRENT_PASSWORD_INCORRECT',
        });
        return;
      }
      nextHash = bcrypt.hashSync(newPassword, 10);
    }

    await executeSql(
      'UPDATE users SET name = ?, phone = ?, district = ?, village = ?, password_hash = ? WHERE id = ?',
      [
        name.trim(),
        String(phone).trim(),
        district,
        typeof village === 'string' ? village.trim() : existing.village,
        nextHash,
        req.user!.id,
      ]
    );

    const updated = await queryOne<UserRecord>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    res.json({ user: updated ? toSafeUser(updated) : null });
  })
);

// ---------------- APMC BENCHMARK HELPER ----------------

const APMC_CROP_KEYWORDS: Array<{ cropName: string; keywords: string[] }> = [
  { cropName: 'Tomato', keywords: ['tomato'] },
  { cropName: 'Red Onion', keywords: ['onion'] },
  { cropName: 'Potato', keywords: ['potato'] },
  { cropName: 'Finger Millet (Ragi)', keywords: ['ragi', 'finger millet'] },
  { cropName: 'Sona Masoori Rice', keywords: ['sona masoori', 'rice', 'paddy'] },
  { cropName: 'Toor Dal', keywords: ['toor', 'tur', 'arhar'] },
  { cropName: 'Byadagi Chilli', keywords: ['byadagi', 'byadgi'] },
  { cropName: 'Yelakki Banana', keywords: ['banana', 'yelakki'] },
  { cropName: 'Green Chilli', keywords: ['green chilli'] },
];

async function getLatestApmcAverages(): Promise<Map<string, { avgModal: number; unit: string }>> {
  const rows = await queryAll<{ crop_name: string; avg_modal: number; unit: string }>(
    `SELECT p.crop_name, ROUND(AVG(p.modal_price), 1) as avg_modal, p.unit
     FROM market_prices p
     WHERE p.recorded_date = (
       SELECT MAX(m2.recorded_date) FROM market_prices m2 WHERE m2.crop_name = p.crop_name
     )
     GROUP BY p.crop_name, p.unit`
  );
  const map = new Map<string, { avgModal: number; unit: string }>();
  for (const r of rows) {
    map.set(r.crop_name, { avgModal: Number(r.avg_modal), unit: r.unit });
  }
  return map;
}

function attachApmcBenchmarkToCrop<T extends { crop_name: string; price: number; unit: string }>(
  crop: T,
  apmcMap: Map<string, { avgModal: number; unit: string }>
): T & { apmc_modal_price: number | null; apmc_diff_pct: number | null } {
  const lower = crop.crop_name.toLowerCase();
  const matched = APMC_CROP_KEYWORDS.find((spec) => spec.keywords.some((kw) => lower.includes(kw)));
  if (!matched) return { ...crop, apmc_modal_price: null, apmc_diff_pct: null };

  const ref = apmcMap.get(matched.cropName);
  if (!ref || ref.avgModal <= 0) return { ...crop, apmc_modal_price: null, apmc_diff_pct: null };

  let normalizedRef: number | null = null;
  if (crop.unit === ref.unit) {
    normalizedRef = ref.avgModal;
  } else if (crop.unit === 'kg' && ref.unit === 'quintal') {
    normalizedRef = Math.round((ref.avgModal / 100) * 10) / 10;
  } else if (crop.unit === 'quintal' && ref.unit === 'kg') {
    normalizedRef = Math.round(ref.avgModal * 100);
  }

  if (!normalizedRef || normalizedRef <= 0) {
    return { ...crop, apmc_modal_price: null, apmc_diff_pct: null };
  }

  const diffPct = Math.round(((Number(crop.price) - normalizedRef) / normalizedRef) * 100);
  return { ...crop, apmc_modal_price: normalizedRef, apmc_diff_pct: diffPct };
}

// ---------------- CROPS ----------------

apiRouter.get(
  '/crops/featured',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const favIds = new Set<number>();
    if (req.user) {
      const favRows = await queryAll<{ crop_id: number }>('SELECT crop_id FROM favourites WHERE customer_id = ?', [
        req.user.id,
      ]);
      for (const r of favRows) favIds.add(Number(r.crop_id));
    }

    const [rows, apmcMap] = await Promise.all([
      queryAll<CropRecord>(
        `SELECT c.*, u.name as farmer_name, u.phone as farmer_phone, u.email as farmer_email
         FROM crops c
         JOIN users u ON u.id = c.farmer_id
         WHERE c.status != 'SOLD_OUT' AND u.active = 1
         ORDER BY c.id DESC
         LIMIT 6`
      ),
      getLatestApmcAverages(),
    ]);

    res.json({
      crops: rows.map((r) => ({
        ...attachApmcBenchmarkToCrop(r, apmcMap),
        farmer_email: req.user ? r.farmer_email : undefined,
        is_favourite: favIds.has(Number(r.id)),
      })),
    });
  })
);

apiRouter.get(
  '/crops',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const farmerId = req.query.farmerId ? Number(req.query.farmerId) : null;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const lat = req.query.lat ? Number(req.query.lat) : null;
    const lng = req.query.lng ? Number(req.query.lng) : null;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 12));

    const conditions: string[] = ['u.active = 1'];
    const params: InValue[] = [];

    if (search) {
      conditions.push(
        '(LOWER(c.crop_name) LIKE ? OR LOWER(c.crop_name_kn) LIKE ? OR LOWER(c.village) LIKE ? OR LOWER(c.district) LIKE ?)'
      );
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (category && category !== 'ALL') {
      conditions.push('c.category = ?');
      params.push(category);
    }
    if (district && district !== 'ALL') {
      conditions.push('c.district = ?');
      params.push(district);
    }
    if (status && status !== 'ALL') {
      conditions.push('c.status = ?');
      params.push(status);
    }
    if (maxPrice !== null && !Number.isNaN(maxPrice) && maxPrice > 0) {
      conditions.push('c.price <= ?');
      params.push(maxPrice);
    }
    if (farmerId !== null && !Number.isNaN(farmerId)) {
      conditions.push('c.farmer_id = ?');
      params.push(farmerId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows, apmcMap] = await Promise.all([
      queryAll<CropRecord>(
        `SELECT c.*, u.name as farmer_name, u.phone as farmer_phone, u.email as farmer_email
         FROM crops c
         JOIN users u ON u.id = c.farmer_id
         ${whereClause}`,
        params
      ),
      getLatestApmcAverages(),
    ]);

    const favIds = new Set<number>();
    if (req.user) {
      const favRows = await queryAll<{ crop_id: number }>('SELECT crop_id FROM favourites WHERE customer_id = ?', [
        req.user.id,
      ]);
      for (const r of favRows) favIds.add(Number(r.crop_id));
    }

    const hasCoords = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng);

    const enriched = rows.map((row) => ({
      ...attachApmcBenchmarkToCrop(row, apmcMap),
      farmer_email: req.user ? row.farmer_email : undefined,
      is_favourite: favIds.has(Number(row.id)),
      distance_km: hasCoords ? haversineKm(lat!, lng!, Number(row.latitude), Number(row.longitude)) : null,
    }));

    enriched.sort((a, b) => {
      if (sort === 'distance' && hasCoords) {
        return (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
      }
      if (sort === 'price_asc') return Number(a.price) - Number(b.price);
      if (sort === 'price_desc') return Number(b.price) - Number(a.price);
      if (sort === 'name_asc') return a.crop_name.localeCompare(b.crop_name);
      return Number(b.id) - Number(a.id);
    });

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;
    const items = enriched.slice(offset, offset + limit);

    res.json({
      items,
      total,
      page: safePage,
      limit,
      totalPages,
    });
  })
);

apiRouter.get(
  '/crops/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'Invalid crop ID', code: 'INVALID_CROP_ID' });
      return;
    }

    const row = await queryOne<CropRecord>(
      `SELECT c.*, u.name as farmer_name, u.phone as farmer_phone, u.email as farmer_email
       FROM crops c
       JOIN users u ON u.id = c.farmer_id
       WHERE c.id = ?`,
      [id]
    );

    if (!row) {
      res.status(404).json({ error: 'Crop listing not found', code: 'CROP_NOT_FOUND' });
      return;
    }

    let isFav = false;
    if (req.user) {
      const fav = await queryOne<{ id: number }>(
        'SELECT id FROM favourites WHERE customer_id = ? AND crop_id = ?',
        [req.user.id, id]
      );
      isFav = Boolean(fav);
    }

    const apmcMap = await getLatestApmcAverages();
    res.json({
      crop: {
        ...attachApmcBenchmarkToCrop(row, apmcMap),
        farmer_email: req.user ? row.farmer_email : undefined,
        is_favourite: isFav,
      },
    });
  })
);

// ---------------- SAFE CROP PHOTO UPLOAD ----------------

apiRouter.post(
  '/media',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const raw = typeof req.body?.base64 === 'string' ? req.body.base64.trim() : '';
    const cleaned = raw.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
    if (!cleaned || cleaned.length > 520_000) {
      res.status(400).json({
        error: 'Image must be JPEG, PNG, or WebP under 350 KB.',
        code: 'INVALID_IMAGE_FILE',
      });
      return;
    }

    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length === 0 || buffer.length > 360_000) {
      res.status(400).json({
        error: 'Image must be JPEG, PNG, or WebP under 350 KB.',
        code: 'INVALID_IMAGE_FILE',
      });
      return;
    }

    const mime = detectImageMime(buffer);
    if (!mime) {
      res.status(400).json({
        error: 'Only JPEG, PNG, and WebP images are supported.',
        code: 'INVALID_IMAGE_TYPE',
      });
      return;
    }

    const result = await executeSql(
      'INSERT INTO crop_media (uploader_id, mime_type, data_base64) VALUES (?, ?, ?)',
      [req.user!.id, mime, buffer.toString('base64')]
    );

    const mediaId = Number(result.lastInsertRowid);
    res.status(201).json({ url: `/api/media/${mediaId}` });
  })
);

apiRouter.get(
  '/media/:id',
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (Number.isNaN(id) || id <= 0) {
      res.status(404).end();
      return;
    }
    const row = await queryOne<{ mime_type: string; data_base64: string }>(
      'SELECT mime_type, data_base64 FROM crop_media WHERE id = ?',
      [id]
    );
    if (!row) {
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(row.data_base64, 'base64');
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  })
);

apiRouter.post(
  '/crops',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const {
      crop_name,
      crop_name_kn,
      category,
      quantity,
      unit,
      price,
      district,
      village,
      harvest_date,
      status,
      description,
      image_url,
      farmer_id,
    } = req.body || {};

    if (!crop_name || typeof crop_name !== 'string' || crop_name.trim().length < 2) {
      res.status(400).json({ error: 'Crop name is required (at least 2 characters).', field: 'crop_name' });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Invalid crop category.', field: 'category' });
      return;
    }
    const numQty = Number(quantity);
    if (Number.isNaN(numQty) || numQty <= 0) {
      res.status(400).json({ error: 'Quantity must be greater than zero.', field: 'quantity' });
      return;
    }
    if (!VALID_UNITS.includes(unit)) {
      res.status(400).json({ error: 'Invalid unit selected.', field: 'unit' });
      return;
    }
    const numPrice = Number(price);
    if (Number.isNaN(numPrice) || numPrice <= 0) {
      res.status(400).json({ error: 'Price must be greater than zero.', field: 'price' });
      return;
    }
    if (!district || !KARNATAKA_DISTRICTS[district]) {
      res.status(400).json({ error: 'Please select a valid Karnataka district.', field: 'district' });
      return;
    }
    if (!village || typeof village !== 'string' || village.trim().length < 2) {
      res.status(400).json({ error: 'Village or town name is required.', field: 'village' });
      return;
    }
    const imageCheck = validateImageUrl(image_url);
    if (!imageCheck.ok) {
      res.status(400).json({ error: 'Photo URL must start with http:// or https://', field: 'image_url' });
      return;
    }

    const safeStatus: CropStatus = VALID_STATUSES.includes(status) ? status : 'AVAILABLE';
    const safeDate =
      typeof harvest_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(harvest_date)
        ? harvest_date
        : new Date().toISOString().slice(0, 10);

    let ownerId = req.user!.id;
    if (req.user!.role === 'ADMIN' && farmer_id) {
      const targetFarmer = await queryOne<{ id: number }>('SELECT id FROM users WHERE id = ?', [Number(farmer_id)]);
      if (targetFarmer) ownerId = Number(targetFarmer.id);
    }

    const coords = KARNATAKA_DISTRICTS[district];

    const result = await executeSql(
      `INSERT INTO crops (
        farmer_id, crop_name, crop_name_kn, category, quantity, unit, price,
        district, village, latitude, longitude, harvest_date, status, description, image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ownerId,
        crop_name.trim(),
        typeof crop_name_kn === 'string' ? crop_name_kn.trim() : '',
        category,
        numQty,
        unit,
        numPrice,
        district,
        village.trim(),
        coords.lat,
        coords.lng,
        safeDate,
        safeStatus,
        typeof description === 'string' ? description.trim() : '',
        imageCheck.value,
      ]
    );

    const created = await queryOne<CropRecord>(
      `SELECT c.*, u.name as farmer_name, u.phone as farmer_phone, u.email as farmer_email
       FROM crops c JOIN users u ON u.id = c.farmer_id WHERE c.id = ?`,
      [Number(result.lastInsertRowid)]
    );

    res.status(201).json({ crop: created });
  })
);

apiRouter.put(
  '/crops/:id',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = await queryOne<CropRecord>('SELECT * FROM crops WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Crop listing not found.' });
      return;
    }
    if (req.user!.role !== 'ADMIN' && Number(existing.farmer_id) !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit your own crop listings.' });
      return;
    }

    const body = req.body || {};

    if (body.crop_name !== undefined && (typeof body.crop_name !== 'string' || body.crop_name.trim().length < 2)) {
      res.status(400).json({ error: 'Crop name is required (at least 2 characters).', field: 'crop_name' });
      return;
    }
    if (body.quantity !== undefined && (Number.isNaN(Number(body.quantity)) || Number(body.quantity) <= 0)) {
      res.status(400).json({ error: 'Quantity must be greater than zero.', field: 'quantity' });
      return;
    }
    if (body.price !== undefined && (Number.isNaN(Number(body.price)) || Number(body.price) <= 0)) {
      res.status(400).json({ error: 'Price must be greater than zero.', field: 'price' });
      return;
    }
    if (body.village !== undefined && (typeof body.village !== 'string' || body.village.trim().length < 2)) {
      res.status(400).json({ error: 'Village or town name is required.', field: 'village' });
      return;
    }

    let nextImageUrl = existing.image_url;
    if (body.image_url !== undefined) {
      const imageCheck = validateImageUrl(body.image_url);
      if (!imageCheck.ok) {
        res.status(400).json({ error: 'Photo URL must start with http:// or https://', field: 'image_url' });
        return;
      }
      nextImageUrl = imageCheck.value;
    }

    const crop_name = typeof body.crop_name === 'string' ? body.crop_name.trim() : existing.crop_name;
    const crop_name_kn = typeof body.crop_name_kn === 'string' ? body.crop_name_kn.trim() : existing.crop_name_kn;
    const category = VALID_CATEGORIES.includes(body.category) ? body.category : existing.category;
    const quantity = body.quantity !== undefined ? Number(body.quantity) : Number(existing.quantity);
    const unit = VALID_UNITS.includes(body.unit) ? body.unit : existing.unit;
    const price = body.price !== undefined ? Number(body.price) : Number(existing.price);
    const district = body.district && KARNATAKA_DISTRICTS[body.district] ? body.district : existing.district;
    const village = typeof body.village === 'string' ? body.village.trim() : existing.village;
    const harvest_date =
      typeof body.harvest_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.harvest_date)
        ? body.harvest_date
        : existing.harvest_date;
    const status = VALID_STATUSES.includes(body.status) ? body.status : existing.status;
    const description = typeof body.description === 'string' ? body.description.trim() : existing.description;

    const coords = KARNATAKA_DISTRICTS[district] || {
      lat: Number(existing.latitude),
      lng: Number(existing.longitude),
    };

    await executeSql(
      `UPDATE crops SET
        crop_name = ?, crop_name_kn = ?, category = ?, quantity = ?, unit = ?, price = ?,
        district = ?, village = ?, latitude = ?, longitude = ?, harvest_date = ?, status = ?, description = ?, image_url = ?
       WHERE id = ?`,
      [
        crop_name,
        crop_name_kn,
        category,
        quantity,
        unit,
        price,
        district,
        village,
        coords.lat,
        coords.lng,
        harvest_date,
        status,
        description,
        nextImageUrl,
        id,
      ]
    );

    const updated = await queryOne<CropRecord>(
      `SELECT c.*, u.name as farmer_name, u.phone as farmer_phone, u.email as farmer_email
       FROM crops c JOIN users u ON u.id = c.farmer_id WHERE c.id = ?`,
      [id]
    );

    res.json({ crop: updated });
  })
);

apiRouter.delete(
  '/crops/:id',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = await queryOne<CropRecord>('SELECT * FROM crops WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Crop listing not found.' });
      return;
    }
    if (req.user!.role !== 'ADMIN' && Number(existing.farmer_id) !== req.user!.id) {
      res.status(403).json({ error: 'You can only delete your own crop listings.' });
      return;
    }

    await executeSql('DELETE FROM crops WHERE id = ?', [id]);
    res.json({ ok: true });
  })
);

// ---------------- PURCHASE INQUIRIES ----------------

async function handleCreateInquiry(req: AuthenticatedRequest, res: Response): Promise<void> {
  const cropIdParam = req.params.id ? Number(req.params.id) : Number(req.body?.crop_id);
  if (Number.isNaN(cropIdParam) || cropIdParam <= 0) {
    res.status(400).json({ error: 'Valid crop ID is required.' });
    return;
  }

  const crop = await queryOne<{ id: number; farmer_id: number; status: string }>(
    'SELECT id, farmer_id, status FROM crops WHERE id = ?',
    [cropIdParam]
  );
  if (!crop) {
    res.status(404).json({ error: 'Crop listing not found.' });
    return;
  }

  const { buyer_name, buyer_phone, needed_quantity, message } = req.body || {};
  if (!buyer_name || typeof buyer_name !== 'string' || buyer_name.trim().length < 2) {
    res.status(400).json({ error: 'Buyer name must be at least 2 characters.', field: 'buyer_name' });
    return;
  }
  if (!isValidIndianPhone(buyer_phone)) {
    res.status(400).json({
      error: 'Please enter a valid 10-digit Indian mobile number (optional +91).',
      field: 'buyer_phone',
    });
    return;
  }
  const qty = Number(needed_quantity);
  if (Number.isNaN(qty) || qty <= 0) {
    res.status(400).json({ error: 'Needed quantity must be greater than zero.', field: 'needed_quantity' });
    return;
  }
  const cleanMsg = typeof message === 'string' ? message.trim().slice(0, 500) : '';

  const result = await executeSql(
    `INSERT INTO inquiries (crop_id, farmer_id, buyer_user_id, buyer_name, buyer_phone, needed_quantity, message, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'New')`,
    [
      crop.id,
      crop.farmer_id,
      req.user?.id ?? null,
      buyer_name.trim(),
      String(buyer_phone).trim(),
      qty,
      cleanMsg,
    ]
  );

  const created = await queryOne<InquiryRecord>(
    `SELECT i.*, c.crop_name, c.crop_name_kn, c.unit as crop_unit
     FROM inquiries i JOIN crops c ON c.id = i.crop_id
     WHERE i.id = ?`,
    [Number(result.lastInsertRowid)]
  );

  res.status(201).json({ inquiry: created });
}

apiRouter.post('/inquiries', inquiryLimiter, asyncHandler(handleCreateInquiry));
apiRouter.post('/crops/:id/inquiries', inquiryLimiter, asyncHandler(handleCreateInquiry));

apiRouter.get(
  '/farmer/inquiries',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rows = await queryAll<InquiryRecord>(
      `SELECT i.*, c.crop_name, c.crop_name_kn, c.unit as crop_unit
       FROM inquiries i
       JOIN crops c ON c.id = i.crop_id
       WHERE i.farmer_id = ?
       ORDER BY i.id DESC`,
      [req.user!.id]
    );
    res.json({ inquiries: rows });
  })
);

apiRouter.get(
  '/customer/inquiries',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rows = await queryAll<InquiryRecord & { farmer_name?: string; crop_district?: string; crop_village?: string }>(
      `SELECT i.*, c.crop_name, c.crop_name_kn, c.unit as crop_unit,
              c.district as crop_district, c.village as crop_village, u.name as farmer_name
       FROM inquiries i
       JOIN crops c ON c.id = i.crop_id
       JOIN users u ON u.id = i.farmer_id
       WHERE i.buyer_user_id = ?
       ORDER BY i.id DESC`,
      [req.user!.id]
    );
    res.json({ inquiries: rows });
  })
);

async function handleUpdateInquiryStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: 'Invalid inquiry ID.' });
    return;
  }

  const existing = await queryOne<InquiryRecord>('SELECT * FROM inquiries WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Inquiry not found.' });
    return;
  }
  if (req.user!.role !== 'ADMIN' && Number(existing.farmer_id) !== req.user!.id) {
    res.status(403).json({ error: 'You can only update inquiries for your own crops.' });
    return;
  }

  const nextStatus = req.body?.status;
  if (!VALID_INQUIRY_STATUSES.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid inquiry status.' });
    return;
  }

  await executeSql('UPDATE inquiries SET status = ? WHERE id = ?', [nextStatus, id]);
  const updated = await queryOne<InquiryRecord>(
    `SELECT i.*, c.crop_name, c.crop_name_kn, c.unit as crop_unit
     FROM inquiries i JOIN crops c ON c.id = i.crop_id
     WHERE i.id = ?`,
    [id]
  );
  res.json({ inquiry: updated });
}

apiRouter.patch(
  '/farmer/inquiries/:id',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(handleUpdateInquiryStatus)
);
apiRouter.put(
  '/farmer/inquiries/:id',
  requireAuth,
  requireRole('FARMER', 'ADMIN'),
  asyncHandler(handleUpdateInquiryStatus)
);

// ---------------- FAVOURITES ----------------

apiRouter.get(
  '/favourites',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const [rows, apmcMap] = await Promise.all([
      queryAll<CropRecord>(
        `SELECT c.*, u.name as farmer_name, u.phone as farmer_phone, u.email as farmer_email
         FROM favourites f
         JOIN crops c ON c.id = f.crop_id
         JOIN users u ON u.id = c.farmer_id
         WHERE f.customer_id = ?
         ORDER BY f.created_at DESC`,
        [req.user!.id]
      ),
      getLatestApmcAverages(),
    ]);

    res.json({
      items: rows.map((r) => ({
        ...attachApmcBenchmarkToCrop(r, apmcMap),
        is_favourite: true,
      })),
    });
  })
);

apiRouter.post(
  '/favourites/:cropId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const cropId = Number(req.params.cropId);
    const crop = await queryOne<{ id: number }>('SELECT id FROM crops WHERE id = ?', [cropId]);
    if (!crop) {
      res.status(404).json({ error: 'Crop not found' });
      return;
    }
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM favourites WHERE customer_id = ? AND crop_id = ?',
      [req.user!.id, cropId]
    );

    if (existing) {
      await executeSql('DELETE FROM favourites WHERE customer_id = ? AND crop_id = ?', [req.user!.id, cropId]);
      res.json({ is_favourite: false });
    } else {
      await executeSql('INSERT INTO favourites (customer_id, crop_id) VALUES (?, ?)', [req.user!.id, cropId]);
      res.json({ is_favourite: true });
    }
  })
);

// ---------------- MARKETS & PRICE COMPARISON ----------------

apiRouter.get(
  '/markets',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const lat = req.query.lat ? Number(req.query.lat) : null;
    const lng = req.query.lng ? Number(req.query.lng) : null;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'name';

    const conditions: string[] = [];
    const params: InValue[] = [];

    if (district && district !== 'ALL') {
      conditions.push('district = ?');
      params.push(district);
    }
    if (search) {
      conditions.push('(LOWER(name) LIKE ? OR LOWER(name_kn) LIKE ? OR LOWER(district) LIKE ? OR LOWER(address) LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await queryAll<MarketRecord>(`SELECT * FROM markets ${whereClause}`, params);
    const hasCoords = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng);

    const enriched = rows.map((m) => ({
      ...m,
      distance_km: hasCoords ? haversineKm(lat!, lng!, Number(m.latitude), Number(m.longitude)) : null,
    }));

    enriched.sort((a, b) => {
      if (sort === 'distance' && hasCoords) {
        return (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
      }
      return a.name.localeCompare(b.name);
    });

    res.json({ markets: enriched });
  })
);

apiRouter.get(
  '/markets/:id/prices',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const marketId = Number(req.params.id);
    if (Number.isNaN(marketId) || marketId <= 0) {
      res.status(400).json({ error: 'Invalid market ID.' });
      return;
    }

    const market = await queryOne<MarketRecord>('SELECT * FROM markets WHERE id = ?', [marketId]);
    if (!market) {
      res.status(404).json({ error: 'Market not found.' });
      return;
    }

    const prices = await queryAll<MarketPriceRecord>(
      `SELECT p.*
       FROM market_prices p
       WHERE p.market_id = ?
         AND p.recorded_date = (
           SELECT MAX(p2.recorded_date)
           FROM market_prices p2
           WHERE p2.market_id = p.market_id AND p2.crop_name = p.crop_name
         )
       ORDER BY p.crop_name ASC`,
      [marketId]
    );

    res.json({ market, prices });
  })
);

apiRouter.get(
  '/prices/crops',
  asyncHandler(async (_req, res: Response) => {
    const [rows, farmerRows] = await Promise.all([
      queryAll<{ crop_name: string; category: string; unit: string }>(
        'SELECT DISTINCT crop_name, category, unit FROM market_prices ORDER BY crop_name ASC'
      ),
      queryAll<{ crop_name: string; crop_name_kn: string; category: string; unit: string }>(
        `SELECT DISTINCT c.crop_name, c.crop_name_kn, c.category, c.unit
         FROM crops c
         JOIN users u ON u.id = c.farmer_id
         WHERE c.status != 'SOLD_OUT' AND u.active = 1
         ORDER BY c.crop_name ASC`
      ),
    ]);
    res.json({ crops: rows, farmerCrops: farmerRows });
  })
);

const PRICE_QUERY_ALIASES: Record<string, string> = {
  'ಟೊಮೆಟೊ': 'Tomato',
  'ನಾಟಿ ಟೊಮೆಟೊ': 'Tomato',
  'ಈರುಳ್ಳಿ': 'Red Onion',
  'ಕೆಂಪು ಈರುಳ್ಳಿ': 'Red Onion',
  'ಆಲೂಗಡ್ಡೆ': 'Potato',
  'ರಾಗಿ': 'Finger Millet (Ragi)',
  'ಅಕ್ಕಿ': 'Sona Masoori Rice',
  'ಸೋನಾ ಮಸೂರಿ ಅಕ್ಕಿ': 'Sona Masoori Rice',
  'ತೊಗರಿ': 'Toor Dal',
  'ತೊಗರಿ ಬೇಳೆ': 'Toor Dal',
  'ಬ್ಯಾಡಗಿ': 'Byadagi Chilli',
  'ಬ್ಯಾಡಗಿ ಮೆಣಸಿನಕಾಯಿ': 'Byadagi Chilli',
  'ಏಲಕ್ಕಿ ಬಾಳೆಹಣ್ಣು': 'Yelakki Banana',
  'ಬಾಳೆಹಣ್ಣು': 'Yelakki Banana',
  'ಹಸಿ ಮೆಣಸಿನಕಾಯಿ': 'Green Chilli',
};

apiRouter.get(
  '/prices/compare',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rawCropQuery = typeof req.query.crop === 'string' ? req.query.crop.trim() : '';
    const lat = req.query.lat ? Number(req.query.lat) : null;
    const lng = req.query.lng ? Number(req.query.lng) : null;

    if (!rawCropQuery) {
      res.status(400).json({ error: 'Please select or enter a crop to compare prices.' });
      return;
    }

    // Resolve typed crop query (supports exact, Kannada alias, or case-insensitive partial match against APMC crops)
    const distinctApmc = await queryAll<{ crop_name: string }>(
      'SELECT DISTINCT crop_name FROM market_prices ORDER BY crop_name ASC'
    );
    const qLower = rawCropQuery.toLowerCase();
    let resolvedApmcCrop: string | null = null;

    const exactHit = distinctApmc.find((c) => c.crop_name.toLowerCase() === qLower);
    if (exactHit) {
      resolvedApmcCrop = exactHit.crop_name;
    } else if (PRICE_QUERY_ALIASES[rawCropQuery]) {
      resolvedApmcCrop = PRICE_QUERY_ALIASES[rawCropQuery];
    } else {
      const partialAlias = Object.entries(PRICE_QUERY_ALIASES).find(
        ([kn]) => kn.includes(rawCropQuery) || rawCropQuery.includes(kn)
      );
      if (partialAlias) {
        resolvedApmcCrop = partialAlias[1];
      } else {
        const partialHit = distinctApmc.find(
          (c) =>
            c.crop_name.toLowerCase().includes(qLower) ||
            qLower.includes(c.crop_name.toLowerCase().split(' ')[0])
        );
        if (partialHit) {
          resolvedApmcCrop = partialHit.crop_name;
        }
      }
    }

    const apmcTarget = resolvedApmcCrop || rawCropQuery;

    // Fetch 7-day trend first so we also know the latest recorded_date
    const trendDesc = await queryAll<PriceTrendPoint>(
      `SELECT recorded_date,
              ROUND(AVG(modal_price), 2) as avg_modal_price,
              ROUND(MIN(min_price), 2) as min_price,
              ROUND(MAX(max_price), 2) as max_price
       FROM market_prices
       WHERE LOWER(crop_name) = LOWER(?)
       GROUP BY recorded_date
       ORDER BY recorded_date DESC
       LIMIT 7`,
      [apmcTarget]
    );
    const trend = [...trendDesc].reverse();
    const latestDate = trendDesc[0]?.recorded_date || null;

    // Fetch latest date's prices per market for the bar chart & table
    const rows = latestDate
      ? await queryAll<MarketPriceRecord>(
          `SELECT p.*, m.name as market_name, m.name_kn as market_name_kn, m.district, m.latitude, m.longitude, m.maps_url
           FROM market_prices p
           JOIN markets m ON m.id = p.market_id
           WHERE LOWER(p.crop_name) = LOWER(?) AND p.recorded_date = ?
           ORDER BY p.modal_price ASC`,
          [apmcTarget, latestDate]
        )
      : [];

    const hasCoords = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng);
    const minModal = rows.length > 0 ? Math.min(...rows.map((r) => Number(r.modal_price))) : null;

    const comparisons = rows.map((r) => ({
      ...r,
      is_cheapest: minModal !== null && Number(r.modal_price) === minModal,
      distance_km:
        hasCoords && r.latitude !== undefined && r.longitude !== undefined
          ? haversineKm(lat!, lng!, Number(r.latitude), Number(r.longitude))
          : null,
    }));

    // Compute "Best Time to Sell" recommendation
    let recommendation: {
      signal: 'GOOD_TO_SELL' | 'WAIT' | 'NORMAL';
      todayAvg: number;
      sevenDayAvg: number;
      diffPct: number;
      latestDate: string | null;
    } | null = null;

    if (trend.length > 0) {
      const todayAvg = Number(trend[trend.length - 1].avg_modal_price);
      const sum7d = trend.reduce((acc, pt) => acc + Number(pt.avg_modal_price), 0);
      const sevenDayAvg = Math.round((sum7d / trend.length) * 100) / 100;
      const diffPct = sevenDayAvg > 0 ? Math.round(((todayAvg - sevenDayAvg) / sevenDayAvg) * 1000) / 10 : 0;
      const signal = diffPct >= 5 ? 'GOOD_TO_SELL' : diffPct <= -5 ? 'WAIT' : 'NORMAL';
      recommendation = { signal, todayAvg, sevenDayAvg, diffPct, latestDate };
    }

    const hasLiveRow = rows.some((r) => Number(r.is_live ?? 0) === 1);
    const syncMeta = await queryOne<{ source: string; last_synced_at: string }>(
      'SELECT source, last_synced_at FROM apmc_sync_meta WHERE id = 1'
    );
    const priceSource = !hasLiveRow
      ? 'sample'
      : syncMeta?.source === 'agmarknet_data_gov'
      ? 'agmarknet'
      : 'admin_updated';

    // Compute live Farmer Marketplace average benchmark & matching listings for ANY typed crop
    const CROP_KEYWORDS: Record<string, string[]> = {
      Tomato: ['tomato'],
      'Red Onion': ['onion'],
      Potato: ['potato'],
      'Finger Millet (Ragi)': ['ragi', 'finger millet'],
      'Sona Masoori Rice': ['sona masoori', 'rice', 'paddy'],
      'Toor Dal': ['toor', 'tur', 'arhar'],
      'Byadagi Chilli': ['byadagi', 'byadgi'],
      'Yelakki Banana': ['banana', 'yelakki'],
      'Green Chilli': ['green chilli'],
    };
    const keywords = resolvedApmcCrop
      ? CROP_KEYWORDS[resolvedApmcCrop] || [resolvedApmcCrop.toLowerCase(), qLower]
      : [qLower];

    const activeListings = await queryAll<{
      id: number;
      crop_name: string;
      crop_name_kn: string;
      price: number;
      unit: string;
      district: string;
      village: string;
      farmer_name: string;
    }>(
      `SELECT c.id, c.crop_name, c.crop_name_kn, c.price, c.unit, c.district, c.village, u.name as farmer_name
       FROM crops c
       JOIN users u ON u.id = c.farmer_id
       WHERE c.status != 'SOLD_OUT' AND u.active = 1
       ORDER BY c.price ASC`
    );

    const matchedListings = activeListings.filter((item) => {
      const lower = item.crop_name.toLowerCase();
      const lowerKn = (item.crop_name_kn || '').toLowerCase();
      return keywords.some((kw) => lower.includes(kw) || lowerKn.includes(kw));
    });

    const targetUnit = rows[0]?.unit || matchedListings[0]?.unit || 'kg';
    const matchingFarmerPrices: number[] = [];
    for (const item of matchedListings) {
      const rawPrice = Number(item.price);
      if (!rawPrice || Number.isNaN(rawPrice) || rawPrice <= 0) continue;

      if (item.unit === targetUnit) {
        matchingFarmerPrices.push(rawPrice);
      } else if (item.unit === 'quintal' && targetUnit === 'kg') {
        matchingFarmerPrices.push(Math.round((rawPrice / 100) * 10) / 10);
      } else if (item.unit === 'kg' && targetUnit === 'quintal') {
        matchingFarmerPrices.push(Math.round(rawPrice * 100));
      }
    }

    const farmerBenchmark =
      matchingFarmerPrices.length > 0
        ? {
            count: matchingFarmerPrices.length,
            avgPrice:
              Math.round(
                (matchingFarmerPrices.reduce((a, b) => a + b, 0) / matchingFarmerPrices.length) * 10
              ) / 10,
            minPrice: Math.min(...matchingFarmerPrices),
            maxPrice: Math.max(...matchingFarmerPrices),
            unit: targetUnit,
          }
        : null;

    res.json({
      crop: resolvedApmcCrop || rawCropQuery,
      query: rawCropQuery,
      comparisons,
      trend,
      recommendation,
      farmerBenchmark,
      matchingFarmerCrops: matchedListings.slice(0, 6),
      isSampleData: !hasLiveRow,
      priceSource,
      lastSyncedAt: syncMeta?.last_synced_at || null,
    });
  })
);

// ---------------- ADMIN ----------------

apiRouter.get(
  '/admin/stats',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const [
      totalUsersRow,
      totalFarmersRow,
      totalCustomersRow,
      totalCropsRow,
      availableCropsRow,
      totalMarketsRow,
      totalPricesRow,
      totalInquiriesRow,
      byCategory,
      byDistrict,
    ] = await Promise.all([
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM users'),
      queryOne<{ count: number }>("SELECT COUNT(*) as count FROM users WHERE role = 'FARMER'"),
      queryOne<{ count: number }>("SELECT COUNT(*) as count FROM users WHERE role = 'CUSTOMER'"),
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM crops'),
      queryOne<{ count: number }>("SELECT COUNT(*) as count FROM crops WHERE status = 'AVAILABLE'"),
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM markets'),
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM market_prices'),
      queryOne<{ count: number }>('SELECT COUNT(*) as count FROM inquiries'),
      queryAll<{ category: string; count: number }>(
        'SELECT category, COUNT(*) as count FROM crops GROUP BY category ORDER BY count DESC'
      ),
      queryAll<{ district: string; count: number }>(
        'SELECT district, COUNT(*) as count FROM crops GROUP BY district ORDER BY count DESC LIMIT 8'
      ),
    ]);

    res.json({
      stats: {
        totalUsers: Number(totalUsersRow?.count ?? 0),
        totalFarmers: Number(totalFarmersRow?.count ?? 0),
        totalCustomers: Number(totalCustomersRow?.count ?? 0),
        totalCrops: Number(totalCropsRow?.count ?? 0),
        availableCrops: Number(availableCropsRow?.count ?? 0),
        totalMarkets: Number(totalMarketsRow?.count ?? 0),
        totalPrices: Number(totalPricesRow?.count ?? 0),
        totalInquiries: Number(totalInquiriesRow?.count ?? 0),
      },
      byCategory,
      byDistrict,
    });
  })
);

apiRouter.get(
  '/admin/users',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const rows = await queryAll<UserRecord>('SELECT * FROM users ORDER BY id DESC');
    res.json({ users: rows.map(toSafeUser) });
  })
);

apiRouter.post(
  '/admin/users',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { name, email, password, role, phone, district, village } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!isValidIndianPhone(phone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (optional +91).' });
      return;
    }
    const validRole: UserRole = role === 'ADMIN' || role === 'FARMER' || role === 'CUSTOMER' ? role : 'CUSTOMER';
    const existing = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      res.status(409).json({ error: 'Email already registered.' });
      return;
    }

    const hash = bcrypt.hashSync(password, 10);
    const result = await executeSql(
      `INSERT INTO users (name, email, password_hash, role, phone, district, village, active, admin_claimed)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        name.trim(),
        normalizedEmail,
        hash,
        validRole,
        String(phone).trim(),
        district && KARNATAKA_DISTRICTS[district] ? district : 'Bengaluru Urban',
        String(village || '').trim(),
        validRole === 'ADMIN' ? 1 : 0,
      ]
    );

    const created = await queryOne<UserRecord>('SELECT * FROM users WHERE id = ?', [Number(result.lastInsertRowid)]);
    res.status(201).json({ user: created ? toSafeUser(created) : null });
  })
);

apiRouter.put(
  '/admin/users/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = await queryOne<UserRecord>('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = req.body || {};
    if (body.phone !== undefined && !isValidIndianPhone(body.phone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (optional +91).' });
      return;
    }
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
    const role: UserRole =
      body.role === 'ADMIN' || body.role === 'FARMER' || body.role === 'CUSTOMER' ? body.role : existing.role;
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : existing.phone;
    const district = body.district && KARNATAKA_DISTRICTS[body.district] ? body.district : existing.district;
    const village = typeof body.village === 'string' ? body.village.trim() : existing.village;
    const active = body.active !== undefined ? (body.active ? 1 : 0) : Number(existing.active);
    const passwordHash =
      typeof body.password === 'string' && body.password.length >= 6
        ? bcrypt.hashSync(body.password, 10)
        : existing.password_hash;

    await executeSql(
      'UPDATE users SET name = ?, role = ?, phone = ?, district = ?, village = ?, active = ?, password_hash = ? WHERE id = ?',
      [name, role, phone, district, village, active, passwordHash, id]
    );

    const updated = await queryOne<UserRecord>('SELECT * FROM users WHERE id = ?', [id]);
    res.json({ user: updated ? toSafeUser(updated) : null });
  })
);

apiRouter.delete(
  '/admin/users/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (id === req.user!.id) {
      res.status(400).json({ error: 'You cannot delete your own active admin account.' });
      return;
    }
    const result = await executeSql('DELETE FROM users WHERE id = ?', [id]);
    if (result.rowsAffected === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// Admin Markets CRUD
apiRouter.post(
  '/admin/markets',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { name, name_kn, address, district, market_days, hours, phone, latitude, longitude } = req.body || {};
    if (!name || !address || !district || !KARNATAKA_DISTRICTS[district]) {
      res.status(400).json({ error: 'Market name, address, and valid district are required.' });
      return;
    }
    if (phone && !isValidIndianPhone(phone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian phone number (optional +91).' });
      return;
    }
    const coords = KARNATAKA_DISTRICTS[district];
    const lat = latitude !== undefined && !Number.isNaN(Number(latitude)) ? Number(latitude) : coords.lat;
    const lng = longitude !== undefined && !Number.isNaN(Number(longitude)) ? Number(longitude) : coords.lng;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

    const result = await executeSql(
      `INSERT INTO markets (name, name_kn, address, district, market_days, hours, phone, latitude, longitude, maps_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(name).trim(),
        String(name_kn || '').trim(),
        String(address).trim(),
        district,
        String(market_days || 'Mon - Sat').trim(),
        String(hours || '06:00 AM - 06:00 PM').trim(),
        String(phone || '+91 80000 00099').trim(),
        lat,
        lng,
        mapsUrl,
      ]
    );

    const created = await queryOne<MarketRecord>('SELECT * FROM markets WHERE id = ?', [Number(result.lastInsertRowid)]);
    res.status(201).json({ market: created });
  })
);

apiRouter.put(
  '/admin/markets/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = await queryOne<MarketRecord>('SELECT * FROM markets WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Market not found.' });
      return;
    }

    const b = req.body || {};
    if (b.phone !== undefined && !isValidIndianPhone(b.phone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian phone number (optional +91).' });
      return;
    }
    const district = b.district && KARNATAKA_DISTRICTS[b.district] ? b.district : existing.district;
    const lat =
      b.latitude !== undefined && !Number.isNaN(Number(b.latitude)) ? Number(b.latitude) : Number(existing.latitude);
    const lng =
      b.longitude !== undefined && !Number.isNaN(Number(b.longitude)) ? Number(b.longitude) : Number(existing.longitude);
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

    await executeSql(
      `UPDATE markets SET name = ?, name_kn = ?, address = ?, district = ?, market_days = ?, hours = ?, phone = ?, latitude = ?, longitude = ?, maps_url = ?
       WHERE id = ?`,
      [
        typeof b.name === 'string' && b.name.trim() ? b.name.trim() : existing.name,
        typeof b.name_kn === 'string' ? b.name_kn.trim() : existing.name_kn,
        typeof b.address === 'string' && b.address.trim() ? b.address.trim() : existing.address,
        district,
        typeof b.market_days === 'string' && b.market_days.trim() ? b.market_days.trim() : existing.market_days,
        typeof b.hours === 'string' && b.hours.trim() ? b.hours.trim() : existing.hours,
        typeof b.phone === 'string' && b.phone.trim() ? b.phone.trim() : existing.phone,
        lat,
        lng,
        mapsUrl,
        id,
      ]
    );

    const updated = await queryOne<MarketRecord>('SELECT * FROM markets WHERE id = ?', [id]);
    res.json({ market: updated });
  })
);

apiRouter.delete(
  '/admin/markets/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM markets WHERE id = ?', [id]);
    if (result.rowsAffected === 0) {
      res.status(404).json({ error: 'Market not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// Admin Prices CRUD
apiRouter.get(
  '/admin/prices',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const rows = await queryAll<MarketPriceRecord>(
      `SELECT p.*, m.name as market_name, m.district
       FROM market_prices p
       JOIN markets m ON m.id = p.market_id
       ORDER BY p.recorded_date DESC, p.id DESC
       LIMIT 200`
    );
    res.json({ prices: rows });
  })
);

// Admin Prices Sync, Clone & Bulk CSV
apiRouter.get(
  '/admin/prices/sync-status',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const meta = await queryOne<{
      source: string;
      last_synced_at: string;
      records_synced: number;
      last_error: string;
    }>('SELECT source, last_synced_at, records_synced, last_error FROM apmc_sync_meta WHERE id = 1');
    res.json({
      hasApiKey: Boolean(process.env.DATA_GOV_API_KEY?.trim()),
      meta: meta || null,
    });
  })
);

apiRouter.post(
  '/admin/prices/sync-live',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const result = await syncLiveApmcFromDataGov();
    if (!result.ok) {
      const status = result.errorCode === 'AGMARKNET_KEY_MISSING' ? 400 : 502;
      res.status(status).json({ error: result.message || 'Live sync failed.', code: result.errorCode });
      return;
    }
    res.json({ ok: true, recordsSynced: result.recordsSynced });
  })
);

apiRouter.post(
  '/admin/prices/clone-latest',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const requestedDate = req.body?.target_date;
    const targetDate =
      typeof requestedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
        ? requestedDate
        : new Date().toISOString().slice(0, 10);

    const latestRow = await queryOne<{ recorded_date: string }>(
      'SELECT MAX(recorded_date) as recorded_date FROM market_prices'
    );
    const sourceDate = latestRow?.recorded_date;
    if (!sourceDate) {
      res.status(400).json({ error: 'No existing price records to copy.', code: 'NO_PRICES_TO_CLONE' });
      return;
    }

    const sourceRows = await queryAll<MarketPriceRecord>(
      'SELECT * FROM market_prices WHERE recorded_date = ?',
      [sourceDate]
    );
    const existingTarget = await queryAll<{ market_id: number; crop_name: string }>(
      'SELECT market_id, crop_name FROM market_prices WHERE recorded_date = ?',
      [targetDate]
    );
    const existingSet = new Set(existingTarget.map((r) => `${r.market_id}::${r.crop_name}`));

    let clonedCount = 0;
    for (const r of sourceRows) {
      const key = `${r.market_id}::${r.crop_name}`;
      if (existingSet.has(key)) continue;
      await executeSql(
        `INSERT INTO market_prices (market_id, crop_name, category, min_price, max_price, modal_price, unit, recorded_date, is_live)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          Number(r.market_id),
          r.crop_name,
          r.category,
          Number(r.min_price),
          Number(r.max_price),
          Number(r.modal_price),
          r.unit,
          targetDate,
        ]
      );
      clonedCount += 1;
    }

    if (clonedCount > 0) {
      await recordSyncMeta('admin_cloned', clonedCount);
    }

    res.json({ ok: true, clonedCount, sourceDate, targetDate });
  })
);

apiRouter.post(
  '/admin/prices/bulk-csv',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const csvText: string = typeof req.body?.csv === 'string' ? req.body.csv : '';
    if (!csvText.trim() || Buffer.byteLength(csvText, 'utf8') > 200 * 1024) {
      res.status(400).json({ error: 'CSV content is required (max 200 KB).', code: 'INVALID_CSV' });
      return;
    }

    const rawLines: string[] = csvText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter((l: string) => l.length > 0);

    if (rawLines.length === 0 || rawLines.length > 505) {
      res.status(400).json({ error: 'CSV must contain 1 to 500 price rows.', code: 'INVALID_CSV' });
      return;
    }

    const markets = await queryAll<MarketRecord>('SELECT * FROM markets');
    const today = new Date().toISOString().slice(0, 10);

    const firstCols: string[] = rawLines[0].toLowerCase().split(',').map((s: string) => s.trim());
    const hasHeader =
      firstCols.some((c: string) => c.includes('market') || c.includes('crop') || c.includes('modal'));
    const dataLines = hasHeader ? rawLines.slice(1) : rawLines;

    let importedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < dataLines.length; i += 1) {
      const cols: string[] = dataLines[i].split(',').map((s: string) => s.trim().replace(/^"|"$/g, ''));
      if (cols.length < 5) {
        skippedCount += 1;
        errors.push(`Row ${i + 1}: expected at least 5 columns (market,crop,min,modal,max).`);
        continue;
      }

      const [marketInput, cropInput, minStr, modalStr, maxStr, unitInput, dateInput] = cols;
      const mLower = marketInput.toLowerCase();
      const matchedMarket = markets.find(
        (m) =>
          m.name.toLowerCase() === mLower ||
          m.name.toLowerCase().includes(mLower) ||
          m.district.toLowerCase() === mLower
      );
      if (!matchedMarket) {
        skippedCount += 1;
        errors.push(`Row ${i + 1}: unknown market "${marketInput}".`);
        continue;
      }

      const minP = Number(minStr);
      const modalP = Number(modalStr);
      const maxP = Number(maxStr);
      if (
        !cropInput ||
        Number.isNaN(minP) ||
        minP <= 0 ||
        Number.isNaN(modalP) ||
        modalP <= 0 ||
        Number.isNaN(maxP) ||
        maxP <= 0
      ) {
        skippedCount += 1;
        errors.push(`Row ${i + 1}: invalid crop name or non-positive price.`);
        continue;
      }

      const safeUnit = unitInput && ['kg', 'quintal', 'dozen', 'bundle', 'crate'].includes(unitInput) ? unitInput : 'kg';
      const safeDate = dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput) ? dateInput : today;

      await upsertMarketPriceRow({
        marketId: Number(matchedMarket.id),
        cropName: cropInput,
        category: 'Vegetables',
        minPrice: minP,
        modalPrice: modalP,
        maxPrice: maxP,
        unit: safeUnit,
        recordedDate: safeDate,
        isLive: 1,
      });
      importedCount += 1;
    }

    if (importedCount > 0) {
      await recordSyncMeta('admin_csv', importedCount);
    }

    res.json({
      ok: true,
      importedCount,
      skippedCount,
      errors: errors.slice(0, 5),
    });
  })
);

apiRouter.post(
  '/admin/prices',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { market_id, crop_name, category, min_price, max_price, modal_price, unit, recorded_date } = req.body || {};
    const mId = Number(market_id);
    const market = await queryOne<{ id: number }>('SELECT id FROM markets WHERE id = ?', [mId]);
    if (!market) {
      res.status(400).json({ error: 'Valid market is required.' });
      return;
    }
    const modalP = Number(modal_price);
    const minP = Number(min_price);
    const maxP = Number(max_price);
    if (!crop_name || Number.isNaN(modalP) || modalP <= 0 || Number.isNaN(minP) || minP <= 0 || Number.isNaN(maxP) || maxP <= 0) {
      res.status(400).json({ error: 'Crop name and positive min/modal/max prices are required.' });
      return;
    }

    const safeDate =
      typeof recorded_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(recorded_date)
        ? recorded_date
        : new Date().toISOString().slice(0, 10);

    const result = await executeSql(
      `INSERT INTO market_prices (market_id, crop_name, category, min_price, max_price, modal_price, unit, recorded_date, is_live)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        mId,
        String(crop_name).trim(),
        String(category || 'Vegetables').trim(),
        minP,
        Math.max(minP, maxP),
        modalP,
        String(unit || 'kg').trim(),
        safeDate,
      ]
    );
    await recordSyncMeta('admin_manual', 1);

    const created = await queryOne<MarketPriceRecord>(
      `SELECT p.*, m.name as market_name, m.district
       FROM market_prices p JOIN markets m ON m.id = p.market_id WHERE p.id = ?`,
      [Number(result.lastInsertRowid)]
    );
    res.status(201).json({ price: created });
  })
);

apiRouter.put(
  '/admin/prices/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = await queryOne<MarketPriceRecord>('SELECT * FROM market_prices WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Price record not found.' });
      return;
    }

    const b = req.body || {};
    const minP = b.min_price !== undefined ? Number(b.min_price) : Number(existing.min_price);
    const maxP = b.max_price !== undefined ? Number(b.max_price) : Number(existing.max_price);
    const modalP = b.modal_price !== undefined ? Number(b.modal_price) : Number(existing.modal_price);
    if (minP <= 0 || maxP <= 0 || modalP <= 0) {
      res.status(400).json({ error: 'Prices must be greater than zero.' });
      return;
    }

    await executeSql(
      `UPDATE market_prices
       SET market_id = ?, crop_name = ?, category = ?, min_price = ?, max_price = ?, modal_price = ?, unit = ?, recorded_date = ?, is_live = 1
       WHERE id = ?`,
      [
        b.market_id ? Number(b.market_id) : Number(existing.market_id),
        typeof b.crop_name === 'string' && b.crop_name.trim() ? b.crop_name.trim() : existing.crop_name,
        typeof b.category === 'string' && b.category.trim() ? b.category.trim() : existing.category,
        minP,
        maxP,
        modalP,
        typeof b.unit === 'string' && b.unit.trim() ? b.unit.trim() : existing.unit,
        typeof b.recorded_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.recorded_date)
          ? b.recorded_date
          : existing.recorded_date,
        id,
      ]
    );
    await recordSyncMeta('admin_manual', 1);

    const updated = await queryOne<MarketPriceRecord>(
      `SELECT p.*, m.name as market_name, m.district
       FROM market_prices p JOIN markets m ON m.id = p.market_id WHERE p.id = ?`,
      [id]
    );
    res.json({ price: updated });
  })
);

apiRouter.delete(
  '/admin/prices/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM market_prices WHERE id = ?', [id]);
    if (result.rowsAffected === 0) {
      res.status(404).json({ error: 'Price record not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// Admin Inquiries Moderation
apiRouter.get(
  '/admin/inquiries',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const inquiries = await queryAll<
      InquiryRecord & { crop_district: string; crop_village: string; farmer_name: string }
    >(
      `SELECT i.*, c.crop_name, c.crop_name_kn, c.unit as crop_unit, c.district as crop_district, c.village as crop_village, f.name as farmer_name
       FROM inquiries i
       JOIN crops c ON c.id = i.crop_id
       JOIN users f ON f.id = i.farmer_id
       ORDER BY i.id DESC
       LIMIT 200`
    );
    res.json({ inquiries });
  })
);

apiRouter.patch(
  '/admin/inquiries/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const inquiryId = Number(req.params.id);
    const nextStatus = req.body?.status;
    if (!VALID_INQUIRY_STATUSES.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid inquiry status.' });
      return;
    }
    const result = await executeSql('UPDATE inquiries SET status = ? WHERE id = ?', [nextStatus, inquiryId]);
    if (result.rowsAffected === 0) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const updated = await queryOne<
      InquiryRecord & { crop_district: string; crop_village: string; farmer_name: string }
    >(
      `SELECT i.*, c.crop_name, c.crop_name_kn, c.unit as crop_unit, c.district as crop_district, c.village as crop_village, f.name as farmer_name
       FROM inquiries i
       JOIN crops c ON c.id = i.crop_id
       JOIN users f ON f.id = i.farmer_id
       WHERE i.id = ?`,
      [inquiryId]
    );
    res.json({ inquiry: updated });
  })
);

