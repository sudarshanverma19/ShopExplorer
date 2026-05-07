# PROJECT_PPT_BRIEF.md
_Source: extracted directly from the BrowseCart codebase. Anything I am uncertain about is marked **[TODO]** and left for you to confirm — never invented._

## 1. Project Identity

| Field | Value |
|---|---|
| Project Title | **Smart Radius Shop Explorer** (codename: BrowseCart) |
| Team | Sudarshan Verma (22BCE7831), Kamasani Pavan Kumar (22BCE20269) |
| SDP-ID | 20251062 |
| School | SCOPE, VIT-AP University |
| Guide / Supervisor | Dr. Varunkumar K A, Assistant Professor, SCOPE |
| Semester / Review | Final Review, May 2026 |

## 2. Problem Statement (derived)

Local retail discovery in Indian neighbourhoods is fragmented. Customers don't know which nearby shops stock what they need, and small shopkeepers have no lightweight way to expose their inventory online or to plan re-stocking. Big e-commerce platforms ignore the hyper-local 1–2 km radius and don't help shopkeepers forecast demand. Existing tools either (a) are pure marketplaces with no inventory intelligence, or (b) require enterprise-grade POS systems out of reach for small vendors.

## 3. Motivation (derived)

- Empower neighbourhood shops with a low-friction web presence keyed to **geolocation** (2 km radius).
- Give shopkeepers **predictive analytics** — short-horizon demand forecasts and stock-out risk — without needing a data scientist.
- Reduce wasted trips for customers by surfacing item-level availability nearby.

## 4. Objectives (derived from features)

1. Build a geolocation-driven shop discovery web app where users can find shops and items within a configurable radius (default 2 km).
2. Provide shopkeepers a CRUD interface for shops and items (with bulk upload via Excel).
3. Track inventory transactions (sale / restock / return / adjustment) and produce real-time analytics: low-stock alerts, top items, transaction trends, shop health score.
4. Deliver a **demand-forecasting ML microservice** that ingests transaction history and returns per-item per-day predictions plus stock-out risk.
5. Deploy the full stack (frontend + backend + ML) so the app is production-usable.

## 5. Tech Stack (verified from `package.json`, `requirements.txt`, source)

### Frontend (`/`)
- **React 18.3** + **TypeScript 5.5** + **Vite 5.4** (`vite_react_shadcn_ts`)
- **TailwindCSS 3.4** + **shadcn/ui** (Radix primitives) for the component layer
- **React Router 6.26** for routing, **TanStack React Query 5.56** for server state
- **Recharts 2.12** for analytics dashboards, **Lucide React** for icons
- **React Hook Form 7.53** + **Zod 3.23** for form validation
- **Axios 1.10** for API calls (`src/services/api.ts`, `src/services/analyticsService.ts`)

### Backend (`/backend`)
- **Node.js + Express 4.18** (`shopexplore-backend`)
- **MongoDB + Mongoose 7.5** (with **2dsphere geospatial index** on `Shop.location`)
- **Multer 2.1** for Excel/CSV file uploads, **form-data 4.0** for relaying to ML service
- **CORS**, **dotenv** for config; **Axios** for service-to-service calls
- Auth: simple base64 hash (note: `auth.js` line 13–18 uses base64 — not bcrypt; documented as a limitation)

### ML Microservice (`/ml-service`)
- **Python 3** + **Flask 3** + **Flask-CORS 4**
- **scikit-learn 1.5** — RandomForestRegressor + LinearRegression
- **pandas 2.2**, **numpy 2.0**, **openpyxl 3.1**

## 6. System Architecture (derived)

```
┌────────────────────┐    HTTPS    ┌────────────────────────┐    HTTP    ┌──────────────────┐
│  React + Vite SPA  │──────────▶  │  Express API (Node)    │──────────▶ │  Flask ML Service │
│  shadcn/ui + Tail  │             │  /api/auth             │            │  /api/forecast    │
│  TanStack Query    │             │  /api/shops            │            │  RF(0.6)+LR(0.4)  │
│  Recharts          │             │  /api/transactions     │            │  pandas, sklearn  │
└────────────────────┘             │  /api/analytics        │            └──────────────────┘
                                   │  /api/forecast (proxy) │
                                   └─────────┬──────────────┘
                                             │ Mongoose
                                             ▼
                                   ┌────────────────────────┐
                                   │  MongoDB (Atlas)       │
                                   │  Users / Shops /       │
                                   │  Transactions /        │
                                   │  InventoryLogs         │
                                   │  2dsphere index        │
                                   └────────────────────────┘
```

The ML service is **stateless** — it does not touch MongoDB. The Express layer either proxies the user's uploaded Excel/CSV directly to it (`POST /api/forecast/upload`) or, in the analytics route, formats Mongo data and sends it. This keeps the ML service a pure compute box.

## 7. Database Schema (verified from `backend/models/*.js`)

| Collection | Key fields | Notes |
|---|---|---|
| `User` | email (unique), password (base64 hash), name, createdAt | Simple auth model |
| `Shop` | name, description, address, **location: GeoJSON Point [lng, lat]**, posterUrl, items[{name, quantity}], owner, phone, email, openingHours, category, createdBy, isOpen | **2dsphere index** on `location`; **text index** on name/description/category/items.name |
| `Transaction` | shopId (ref Shop), itemName, type ∈ {sale, restock, adjustment, return}, quantity, previousQuantity, newQuantity, unitPrice, totalAmount, performedBy, notes, timestamps | Compound indexes on (shopId, createdAt) and (itemName, createdAt) |
| `InventoryLog` | shopId (ref Shop), itemName, action ∈ {created, updated, deleted, stock_in, stock_out, adjustment}, quantityBefore, quantityAfter, quantityChanged, reason, performedBy, timestamps | Audit trail for any stock change |

## 8. Key Modules / Features (verified from source)

### 8.1 Auth (`backend/routes/auth.js`)
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/test`
- Email + password (≥ 6 chars) + name; base64-hashed password (limitation noted)

### 8.2 Shops (`backend/routes/shops.js`)
- `GET /api/shops` — list all shops
- `GET /api/shops/nearby?lat=&lng=&radius=2` — **2dsphere `$near` query** (radius in km → meters)
- `GET /api/shops/search?q=` — regex search across name/description/category/items.name
- `GET /api/shops/:id`, `POST /api/shops`, `PUT /api/shops/:id`, `DELETE /api/shops/:id`
- On every shop create/update, an **InventoryLog** row is written for every item-quantity diff

### 8.3 Transactions (`backend/routes/transactions.js`)
- Records sale / restock / return / adjustment events with before/after quantities

### 8.4 Analytics (`backend/routes/analytics.js`)
- `GET /api/analytics/alerts?threshold=5` — low-stock + out-of-stock list with severity
- `GET /api/analytics/inventory-summary` — per-shop health score = `(items - outOfStock) / items × 100`
- `GET /api/analytics/transaction-trends?days=30&shopId=` — daily aggregates by sale/restock/return
- `GET /api/analytics/top-items?limit=10&days=30` — Mongo aggregate pipeline with `$lookup` to shops
- `GET /api/analytics/item-history/:shopId/:itemName?days=90` — full timeline incl. quantityTimeline
- `GET /api/analytics/forecast-data?shopId=&itemName=&days=90` — Mongo data shaped for ML

### 8.5 Forecast Proxy (`backend/routes/forecast.js`)
- `POST /api/forecast/upload` — Multer in-memory → forwards Excel/CSV to Flask via `form-data`
- `GET /api/forecast/template` — proxied download of sample template
- `GET /api/forecast/health` — pings Flask `/api/forecast/health`
- 10 MB upload cap; allowed types: `xlsx`, `xls`, `csv`

### 8.6 ML Service (`ml-service/app.py`) — **headline feature**

**Model:** Ensemble = `0.6 × RandomForestRegressor + 0.4 × LinearRegression`

**Random Forest config:** `n_estimators=100, max_depth=8, random_state=42`

**Features (10):** `day_of_week`, `is_weekend`, `day_of_month`, `rolling_avg_7d`, `rolling_avg_14d`, `std_7d`, `lag_1`, `lag_2`, `lag_7`, `trend_7d` (slope from polyfit over last 7 days)

**Pipeline:**
1. Parse uploaded `.xlsx/.xls/.csv` (columns: Date, Item Name, Quantity Sold, optional Unit Price)
2. Build a continuous daily series per item (missing days → 0)
3. Engineer the 10 features
4. StandardScaler → fit RF + LR
5. **Cross-validation R²** (cv = `min(5, max(2, n//5))`) used as model performance signal
6. Roll predictions forward `forecast_days` (default 14): each next-day prediction is fed back as the new `lag_1`
7. **Confidence interval:** ± 1.96 × std-dev of the 100 RF tree predictions
8. **Stock-out risk:** if shopkeeper provides current stock, walk cumulative predicted demand and compute `risk_score = 1 − (days_until_stockout / (forecast_days × 1.5))`; bucket → critical / high / medium / low
9. Confidence label: high (≥30 days data + RF R² > 0.5), medium (≥14 days), else low. Falls back to simple average if data points < 7 or feature data < 10 rows.

**Output (per item):** predictions[] with date, predicted_demand, rf_prediction, lr_prediction, lower_bound, upper_bound; avg_daily_demand; total_predicted_demand; model_performance (RF R², LR R², training samples); top_features (importance-ranked); stockout_risk.

### 8.7 Frontend Pages / Components (verified from `src/`)
- `pages/Index.tsx`, `pages/NotFound.tsx`
- `components/Header.tsx`, `Navbar.tsx`, `AuthModal.tsx`, `SearchModal.tsx`
- `components/ShopCard.tsx`, `ShopDetails.tsx`, `CreateShop.tsx`, `EditShop.tsx`
- `components/AnalyticsDashboard.tsx` — uses Recharts for trends/top items
- `components/ForecastDashboard.tsx` — drag-drop Excel upload, 14-day forecast UI, confidence badge, stock-out risk panel, per-item drill-down
- `components/ProfilePage.tsx`, `ReviewsPage.tsx`, `AboutPage.tsx`
- `services/api.ts`, `services/authService.ts`, `services/analyticsService.ts`
- `utils/distance.ts` (Haversine), `utils/shopConverter.ts`
- shadcn/ui primitives in `components/ui/*` (50+ components)

## 9. Results (what's measurable today)

- **Functional acceptance:** all REST endpoints round-trip successfully (manual, Postman). [TODO: number of e2e flows verified]
- **ML model performance:** Random Forest R² and LR R² are computed at prediction time per item — so the actual numbers depend on the dataset uploaded. **There are no fixed accuracy numbers in the codebase.** [TODO: paste R² scores from a representative run on your seeded transactions]
- **System performance:** [TODO: average API response time, ML upload→response time for a 30-day file, frontend Lighthouse score — all need a real measurement]

## 10. Figures / Diagrams Needed for the Deck

(Anything that doesn't already exist in the repo will appear in the deck as `[TODO: figures/<name>.png]`.)

| # | Figure | Status |
|---|---|---|
| F1 | High-level system architecture (3-tier diagram above) | needs export to PNG |
| F2 | Database ER diagram (User / Shop / Transaction / InventoryLog) | [TODO: draw — `assets/browsecart-er-diagram.png` referenced in README but not in repo] |
| F3 | Geolocation `$near` query workflow | needs to be drawn |
| F4 | ML pipeline (Excel → parse → features → RF+LR ensemble → predictions → stock-out) | needs to be drawn |
| F5 | UI screenshots: Home / Shop list, Shop details, Create/Edit shop, Analytics dashboard, Forecast dashboard | [TODO: capture 4–6 screenshots and drop them in `figures/`] |
| F6 | Sequence diagram: customer searches → backend → MongoDB `$near` → response | optional, nice-to-have |
| F7 | Forecast output sample (chart of predicted vs actual on seeded data) | [TODO: run the service and screenshot the chart] |

## 11. Limitations (honest)

- **Auth is base64**, not bcrypt — production-ready replacement is a future-work item.
- **JWT not implemented** — the current login returns the user object only; no token refresh.
- **ML model retrains per request** — no model persistence; not a problem at this scale but flagged.
- **Geocoding is manual** — the user types lat/lng or the browser supplies it; no address-to-coords lookup.
- **No image hosting backbone** — `posterUrl` is a string; nothing in the repo handles file-upload of images.
- **Tests:** backend `npm test` exits with "no test specified".
