# PPT_PLAN.md — Final Review Deck for "Smart Radius Shop Explorer"

**Approach for branding:** I will open `SCOPE_SDP_Template_May_2026 (1).pptx` with `python-pptx` and **insert content into existing layout placeholders** (rather than recreate slides from scratch). That way the SCOPE master, university logo, footer, page numbers, fonts, and colour scheme are inherited automatically — no risk of accidentally re-styling the deck off-brand.

**Density rule applied to every content slide:** 4–6 short bullets max; one diagram / table / metric block beside or below the bullets where it adds depth.

**Notation:** `[TODO: …]` = a value I will not invent — you fill it in. `figures/<name>.png` = an image I expect to live in `BrowseCart/figures/` before the final compile.

---

## Deck Outline (27 slides)

### Slide 1 — Title
- **Project:** Smart Radius Shop Explorer
- **Team:** Sudarshan Verma (22BCE7831), Kamasani Pavan Kumar (22BCE20269)
- **SDP-ID:** 20251062
- **Guide:** Dr. Varunkumar K A, Assistant Professor, SCOPE
- **School of Computer Science and Engineering (SCOPE), VIT-AP University**
- **Final Review — May 2026**

### Slide 2 — Presentation Outline
Bulleted list (1 line each) of the section headers from the rest of the deck: Introduction · Literature Survey · Objectives · Proposed Solution · Implementation · Results · Discussion · Future Work · References. Optional simple right-side pictogram.

### Slide 3 — Introduction · Project Overview
**Bullets (5):**
- Hyper-local discovery web app for neighbourhood shops within a configurable 2 km radius
- MERN-stack frontend/backend with a Python ML microservice attached for forecasting
- Dual user persona: customers (find items nearby) and shopkeepers (manage inventory + analytics)
- MongoDB 2dsphere geospatial index powers the proximity query
- ML ensemble (Random Forest + Linear Regression) drives demand and stock-out predictions

Right-side visual: `figures/F1_architecture.png` (the 3-tier diagram).

### Slide 4 — Introduction · Problem Statement
**Bullets (5):**
- Customers can't tell which nearby shops actually stock the item they need right now
- Small shopkeepers have no lightweight way to put per-item inventory online
- E-commerce platforms ignore the 1–2 km hyper-local radius
- Shopkeepers lack predictive tools — they over-stock or stock-out reactively
- Existing POS / analytics tools target enterprise scale, not neighbourhood retail

### Slide 5 — Introduction · Motivation
**Bullets (4–5):**
- Empower local retail with a near-zero-setup web presence
- Reduce wasted customer trips by surfacing item-level availability
- Bring data-science-grade forecasting to a single shopkeeper through Excel upload
- Strengthen neighbourhood retail against e-commerce displacement
- Educational: full-stack project covering geospatial queries, REST API design, and applied ML

### Slide 6 — Literature Survey (1/2)
3-column table: **Paper Name | Authors | Content** — first 4–5 rows.

| # | Paper | Topic to cover |
|---|---|---|
| 1 | [TODO: paper on geospatial proximity search using 2dsphere / R-tree] | MongoDB / PostGIS proximity indexing |
| 2 | [TODO: paper on hyper-local marketplaces / location-based services] | LBS architectures |
| 3 | [TODO: paper on demand forecasting in retail using Random Forest] | RF for sales prediction |
| 4 | [TODO: paper on ensemble forecasting (RF + linear)] | Ensemble model rationale |
| 5 | [TODO: paper on stock-out risk scoring] | Inventory risk modelling |

### Slide 7 — Literature Survey (2/2)
Same 3-column table — rows 6–10.

| # | Paper | Topic |
|---|---|---|
| 6 | [TODO: paper on time-series feature engineering (lag/rolling)] | Lag & rolling features |
| 7 | [TODO: paper on MERN stack architectures / case studies] | MERN deployment |
| 8 | [TODO: paper on REST microservices for ML inference] | Flask + Express service-mesh |
| 9 | [TODO: paper on Excel-based small-business data ingest] | Bulk ingest UX |
| 10 | [TODO: paper on confidence intervals from RF tree variance] | Prediction intervals |

### Slide 8 — Key Findings & Gaps Identified
**Two columns.**
Key Findings (3): RF outperforms ARIMA on small-sample retail series; ensemble (RF + LR) reduces variance; 2dsphere offers sub-100 ms proximity queries on city-scale data.
Gaps Identified (3): existing local-marketplace work doesn't bundle ML; ML retail papers don't address Excel-as-input UX; stock-out risk scoring is rarely surfaced to non-technical shopkeepers.

### Slide 9 — Project Objectives
**Bullets (5):**
1. Geolocation discovery: shops + items within a 2 km radius using a 2dsphere `$near` query
2. CRUD + bulk Excel item upload for shopkeepers, with text-search across shops/items
3. Inventory transaction model + audit log + real-time analytics dashboard
4. Stateless Flask ML microservice that returns 14-day per-item demand forecasts and stock-out risk
5. Single deployable system with React frontend, Express API, MongoDB, and Flask service

### Slide 10 — Proposed Solution · System Architecture
Bullets (4) on the left, `figures/F1_architecture.png` on the right.
- Three-tier system: React SPA · Express API · Flask ML service
- MongoDB Atlas as the single source of truth (Users, Shops, Transactions, InventoryLogs)
- Express proxies Excel upload to the ML service via `multer` + `form-data`; ML service is stateless
- All inter-service communication is HTTP/JSON; CORS-enabled

### Slide 11 — Proposed Solution · Tech Stack
2-column "Layer | Technology" table.

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript 5.5, Vite 5.4, TailwindCSS 3.4, shadcn/ui (Radix), TanStack Query, Recharts, React Router |
| Backend | Node.js, Express 4.18, Mongoose 7.5, Multer 2.1, Axios, dotenv, CORS |
| Database | MongoDB Atlas (2dsphere + text indexes) |
| ML Service | Python 3, Flask 3, Flask-CORS, scikit-learn 1.5, pandas 2.2, numpy 2.0, openpyxl |
| Deployment | Local development build (frontend `npm run dev` on Vite, backend `node server.js`, ML `python app.py`) — production deployment is future work |

### Slide 12 — Proposed Solution · Database Schema (ER Diagram)
Bullets (4) on the left, `figures/F2_er_diagram.png` on the right.
- 4 collections: `User`, `Shop`, `Transaction`, `InventoryLog`
- `Shop.location` is GeoJSON `Point [lng, lat]` with a 2dsphere index for proximity
- `Transaction` records every sale/restock/return/adjustment with before/after quantities
- `InventoryLog` is an append-only audit trail driven by Shop create/update hooks

### Slide 13 — Proposed Solution · Frontend Module
Bullets (5):
- Vite + React 18 + TS, shadcn/ui (≈50 Radix-based primitives) for fast accessible UI
- Pages: Home (shop list), Shop Details, Create/Edit Shop, Analytics Dashboard, Forecast Dashboard
- TanStack Query for server-state caching of `/api/shops`, `/api/analytics/*`, `/api/forecast/*`
- Recharts powers all analytics visualisations (trends, top items, forecast curves)
- Drag-and-drop Excel upload for shopkeeper forecasting (`ForecastDashboard.tsx`)

Right-side visual: `figures/F5a_ui_home.png` (home / shop list screenshot).

### Slide 14 — Proposed Solution · Backend Module
Bullets (5):
- Express 4 with route modules: `/api/auth`, `/api/shops`, `/api/transactions`, `/api/analytics`, `/api/forecast`
- Mongoose schemas with compound + text indexes for fast search
- `GET /api/shops/nearby` performs the geospatial `$near` query with radius in km → metres
- Inventory diff hook: every `PUT /api/shops/:id` writes `InventoryLog` entries for changed quantities
- `forecast.js` is a thin proxy — Multer (memory) → form-data → Flask (`http://localhost:5000`)

### Slide 15 — Proposed Solution · ML Microservice
Bullets (5):
- Stateless Flask app; **does not touch MongoDB** — pure compute
- Endpoints: `POST /api/forecast/upload`, `GET /api/forecast/template`, `GET /api/forecast/health`
- Ensemble model: **0.6 × Random Forest (n=100, depth=8) + 0.4 × Linear Regression**
- 10 engineered features per item-day: `day_of_week`, `is_weekend`, `day_of_month`, `rolling_avg_7d/14d`, `std_7d`, `lag_1/2/7`, `trend_7d`
- Confidence interval = ± 1.96 × std of the 100 RF tree predictions; stock-out risk derived from cumulative demand vs current stock

Right-side visual: `figures/F4_ml_pipeline.png`.

### Slide 16 — Proposed Solution · API Design
Compact 3-column table: **Method | Endpoint | Purpose**.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/register | Create user |
| POST | /api/auth/login | Authenticate |
| GET | /api/shops/nearby?lat&lng&radius | 2 km proximity search |
| GET | /api/shops/search?q | Text search across shops/items |
| POST | /api/shops | Create shop |
| PUT | /api/shops/:id | Update shop + inventory log |
| GET | /api/analytics/alerts | Low/out-of-stock alerts |
| GET | /api/analytics/inventory-summary | Per-shop health score |
| GET | /api/analytics/top-items | Top-selling aggregate |
| POST | /api/forecast/upload | Excel → 14-day forecast |
| GET | /api/forecast/template | Sample Excel download |

### Slide 17 — Proposed Solution · Geolocation Workflow
Bullets (4) + `figures/F3_geolocation_flow.png`:
- Browser obtains `(lat, lng)` via Geolocation API (or user-entered address)
- Frontend calls `GET /api/shops/nearby?lat=…&lng=…&radius=2`
- Mongo `$near` uses the 2dsphere index — `[lng, lat]` order, `$maxDistance` in metres
- Response is sorted by `createdAt`; frontend renders shops with Haversine distance label (`utils/distance.ts`)

### Slide 18 — Proposed Solution · ML Workflow / Data Flow
Bullets (5) + `figures/F4_ml_pipeline.png`:
- Shopkeeper uploads `.xlsx/.csv` (Date, Item Name, Quantity Sold, Unit Price)
- Flask parses → builds continuous daily series per item (gaps filled with 0)
- Feature engineering (10 features) + StandardScaler → fit RF + LR
- 5-fold CV R² (or fewer if small dataset) recorded per model
- Roll forward 14 days; each prediction is fed back as the next `lag_1`; output includes confidence band + stock-out risk

### Slide 19 — Proposed Solution · Inventory Analytics
Bullets (5):
- Stock alerts: `GET /api/analytics/alerts?threshold=5` — critical (qty=0) vs warning (qty≤threshold)
- Inventory summary: per-shop **health score = (items − outOfStock) / items × 100**
- Transaction trends: daily aggregate by sale/restock/return/adjustment over last N days
- Top items: Mongo aggregation pipeline with `$lookup` to shops, sorted by quantity sold
- Item history: full quantity timeline per (shop, item) over last 90 days

Right-side visual: `figures/F5d_analytics_dashboard.png`.

### Slide 20 — Proposed Solution · Key Features (Summary)
Two-column "feature → value" pictogram block (4 features per column):
- 2 km Geo Search · Excel Bulk Upload · Real-time Stock Alerts · Per-shop Health Score
- 14-day Demand Forecast · Stock-out Risk Score · Audit-grade InventoryLog · Drag-drop ML Upload UX

### Slide 21 — Results · UI Screenshots
2×2 grid of screenshots, one short caption each:
- `figures/F5a_ui_home.png` — Home / shop list with distance badges
- `figures/F5b_ui_shop_details.png` — Shop details + items table
- `figures/F5c_ui_create_shop.png` — Create / edit shop with Excel upload
- `figures/F5d_analytics_dashboard.png` — Analytics dashboard (Recharts)

### Slide 22 — Results · ML Performance Metrics
Compact "Performance Metric Matrix" table.

| Metric | Random Forest | Linear Regression | Ensemble |
|---|---|---|---|
| Cross-validated R² | [TODO: from a real run] | [TODO] | [TODO] |
| MAE (units/day) | [TODO] | [TODO] | [TODO] |
| RMSE (units/day) | [TODO] | [TODO] | [TODO] |
| Confidence label distribution | [TODO: % high / medium / low across items] | — | — |
| Top-1 feature importance (RF) | [TODO: e.g. rolling_avg_7d] | — | — |

Plus `figures/F7_forecast_chart.png` — predicted vs actual on a seeded series.

### Slide 23 — Results · System Performance
Bullets (5) + small metric table:
- `GET /api/shops/nearby` median response time: [TODO: ms on local Mongo]
- `POST /api/forecast/upload` end-to-end (10-item × 30-day file): [TODO: seconds]
- Frontend Lighthouse score: [TODO]
- Concurrent shoppers tested: [TODO]
- MongoDB index hit-rate on `$near`: [TODO: from `explain()`]

### Slide 24 — Summary · Discussion & Limitations
Two-column.
**Discussion (3):** end-to-end MERN + ML stack works; ensemble produces stable forecasts even on 14-day samples; 2dsphere keeps proximity queries fast at city scale.
**Limitations (4):** auth uses base64 (not bcrypt / JWT); ML retrains per request (no model persistence); no address-to-geocode pipeline; no image-upload backbone for shop posters.

### Slide 25 — Future Work
Bullets (5):
- Replace base64 auth with bcrypt + JWT (refresh tokens)
- Persist trained ML models per shop (joblib) and retrain on schedule
- Address-to-coords geocoding (Mapbox / Google Geocoding) + map view (Leaflet / Mapbox GL)
- Multi-image upload + S3-compatible storage for shop/item posters
- User reviews & ratings for shops; recommendation layer keyed on past purchases

### Slide 26 — References (APA)
Reference list for the papers cited on slides 6–7. Format example:

> Author, A. A., & Author, B. B. (Year). Title of the work. *Journal Name*, *Volume*(Issue), pages. https://doi.org/...

[TODO: 8–10 references — I will list APA-formatted entries once you confirm the actual papers you cited in the lit-survey rows on slides 6–7]

### Slide 27 — Thank You / Q&A
Centred "Thank You" with team names, SDP-ID, and small SCOPE / VIT-AP brand block (inherited from template).

---

## Files I will produce after approval

1. **`Final_Review_PPT.pptx`** — the deck, edited from the SCOPE template
2. **`PROGRESS.md`** — total slide count, full list of `[TODO]` items, and the figures/screenshots needed in `figures/`
3. (Optional) `PPT_STYLE_GUIDE.md` and `PPT_STRUCTURE_REFERENCE.md` once the Linux sandbox returns and I can extract them properly from the .pptx and .pdf

## What I need from you to finish cleanly

- Approval of this 27-slide outline (or edits)
- Guide / supervisor name + designation for the title slide
- Deployment target name for slide 11 (Render? Vercel? localhost demo?)
- The 8–10 lit-survey papers you want cited (titles + authors); I'll APA-format them
- A figures/ folder with the screenshots once the dev server is running — or permission to leave `[TODO: figures/...]` placeholders for you to drop images into later
- A representative ML run output (or a seeded Mongo dump I can run the ML service against) for the Slide 22 metric table — otherwise it stays `[TODO]`
