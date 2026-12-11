# RaithaSanthe — Local Farmer Market Information System (Karnataka)

A full-stack bilingual (**English & Kannada**) agricultural marketplace, APMC price comparison platform, and installable **Progressive Web App (PWA)** built for Karnataka, India.

---

## Technology Stack

- **Frontend:** React 19 (TSX), TypeScript, Tailwind CSS v4, Chart.js 4, Lucide React, Motion
- **Backend:** Node.js, Express 4, TypeScript (`tsx`), `bcryptjs`
- **Database:** SQL via Turso Cloud (`@libsql/client`) or automatic local SQLite (`./data/farmer_market.db`) fallback
- **PWA / Offline:** `vite-plugin-pwa` (Workbox Service Worker + Web App Manifest)
- **External Data (Optional):** India Open Government Data (`data.gov.in` / AGMARKNET) Karnataka daily mandi prices API

---

## Project Folder Structure

```text
├── index.html                  # HTML5 entry shell, fonts (Plus Jakarta Sans, Noto Sans Kannada), PWA meta
├── package.json                # Dependencies and npm scripts (dev, build, start, lint)
├── tsconfig.json               # TypeScript compiler settings
├── vite.config.ts              # Vite bundler, Tailwind CSS v4 plugin, Workbox PWA config
├── .env.example                # Environment variable template (no real secrets included)
├── server.ts                   # Main Express + Vite / static production server entry point (Port 3000)
├── server/
│   ├── db.ts                   # Database schema (9 tables), indexes, migrations, Haversine distance formula
│   ├── seed.ts                 # Initial Karnataka data seeding (31 districts, 12 APMC markets, 28+ crops, 7-day prices)
│   ├── auth.ts                 # Session cookies, Bearer token verification, RBAC role guards, rate limiting
│   ├── apmcSync.ts             # Optional live AGMARKNET (data.gov.in) commodity price fetcher
│   ├── routes.ts               # All REST API endpoints (/api/auth, /api/crops, /api/markets, /api/prices, /api/admin)
│   └── types.ts                # Backend TypeScript interfaces
├── public/                     # PWA icons, favicon, and downloadable project documentation
└── src/
    ├── App.tsx                 # Main SPA router, auth route guards, error boundary
    ├── main.tsx                # React root mount + Service Worker registration
    ├── index.css               # Tailwind CSS import and theme font setup
    ├── types.ts                # Frontend TypeScript interfaces
    ├── context/AppContext.tsx  # Global auth state, language state, GPS location, inquiry alerts, toast notifications
    ├── i18n/translations.ts    # Full English & Kannada translations dictionary
    ├── hooks/usePWAInstall.ts  # PWA install prompt & online/offline status hooks
    ├── utils/validation.ts     # Phone, URL, WhatsApp link, and client-side image compression helpers
    ├── components/             # Navbar, Footer, CropCard, LocationBanner, PWAInstallButton, CategoryIconPlaceholder
    └── pages/                  # HomePage, CropsPage, CropDetailPage, ComparePricesPage, MarketsPage,
                                # FavouritesPage, FarmerDashboardPage, AdminDashboardPage, ProfilePage, LoginPage, RegisterPage, ErrorPages
```

---

## How to Run Locally on Any Computer

### 1. Prerequisites
- **Node.js 20+** and **npm** installed ([https://nodejs.org](https://nodejs.org))

### 2. Setup Steps
```bash
# 1. Extract the project folder and open a terminal inside it
# 2. Install all frontend and backend dependencies
npm install

# 3. Copy .env.example to .env (optional: configure ADMIN_PASSWORD, TURSO_*, or DATA_GOV_API_KEY)
cp .env.example .env

# 4. Start the full-stack development server (Frontend + Backend on port 3000)
npm run dev
```
Open **http://localhost:3000** in your browser.
- If `TURSO_DATABASE_URL` is left empty, the app automatically creates a local SQLite database inside `./data/farmer_market.db` and seeds all 31 districts, 12 Karnataka APMC mandis, crops, and 7-day sample prices.
- If `ADMIN_PASSWORD` is unset on first run, the `/login` page shows a **First-Time Administrator Setup** box so you can set the password for `admin@farmermarket.com`.

### 3. Build & Run in Production Mode
```bash
npm run lint     # Type-check with TypeScript (tsc --noEmit)
npm run build    # Build optimized production bundle into dist/
npm start        # Run Express serving dist/ and /api/*
```
