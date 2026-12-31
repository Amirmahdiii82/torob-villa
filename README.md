# TorobVilla (ترب‌ویلا)

A real total-price metasearch and cross-platform comparison engine for short-term villa rentals in Iran's **Kordan corridor** (Kordan, Soheylieh, Tehrandasht, Chaharbagh, and Ramjin), comparing **Jajiga, Otaghak, Jabama, and Shab** side by side. Built for the **Torob AI Product Engineer Challenge**.

![TorobVilla split-screen results and interactive map](docs/screenshots/results-map.png)

---

## The Problem

In Iran's short-term rental market, the exact same physical villa is frequently listed across 3–4 OTA platforms with wildly different checkout totals. Sorting by advertised base price ("from X Toman/night") systematically misleads travelers:

- **Bait-price & hidden-fee traps:** Asymmetric guest commissions (`0%` on Jajiga vs. `5%` on Otaghak/Shab and `7.5%` on Jabama), artificial base capacities (2 vs. 6 guests), heavy extra-guest fees, and different child-free age thresholds (under 5 on Jajiga/Shab vs. under 3 on Otaghak/Jabama) create **1–4M Toman real price spreads** for the exact same villa and dates.
- **Date-dependent nightly pricing:** Thursday nights, Friday nights, midweek stays, holiday peaks, and last-minute unsold discounts fluctuate day by day—without a date-indexed calendar, price and availability comparisons break down.
- **Inflated ratings & cross-platform blind spots:** A `4.6★` average on one OTA often hides recent cold-pool complaints, unpaved access roads, or stale-calendar double-booking risks visible on competing platforms.

---

## Key Features

| Home & Live Arbitrage Discovery | 4-Platform Comparison, Nightly Rates & Fact-Checking |
| :---: | :---: |
| ![TorobVilla Home](docs/screenshots/home.png) | ![TorobVilla Comparison Drawer](docs/screenshots/comparison-drawer.png) |

- **35-Day Rolling Jalali Calendar, Price Matrix & Date-Shift Arbitrage:** Interactive Persian calendar (`Sat–Fri`) displaying all-in nightly floor prices for the exact guest mix (including extra-guest fees, child-free policies, and platform commissions) with quantile color tiers (only when spread ≥ 15%), a **Flexible Dates** tab surfacing top golden date windows, and conditional **±1–3 day Date-Shift** recommendations inside the villa drawer (clamped to `>= today`), backed by an LRU-cached `/calendar-matrix` service.
- **Colloquial Persian Intent Search + Unified Zero-LLM Evidence Matcher:** Translates natural Persian queries (guests, children, next weekend/midweek, total or per-night budget, bedrooms, amenities, nuanced review criteria, and Persian negations) into non-duplicate editable filter chips via structured LLM output with a deterministic Persian fallback. A pure `< 2ms` deterministic evidence matcher scans 207 verbatim guest quotes and 57 `homeTruths` (hard-rejecting only explicit contradictions while boosting and surfacing 1-line verbatim review quotes on matching cards).
- **Stateless URL-Synced Comparison & 60fps Map Budget Dimming:** Compare up to 3 villas side by side (`?compare=id1,id2`) with a sticky header, "Differences Only" toggle, auto-open on shared group links, mobile 2-column switcher, and resilient direct-fetch caching across filter changes. The MapLibre GL v5 map adds an isolated 60fps local budget dimming slider and a manual "Search this area" trigger alongside partner-safe neighborhood zones.
- **Evidence-Grounded Review Verification, Price Breakdown & Double-Booking Radar:** Aggregates reviews across platforms using exponential temporal decay and Bayesian shrinkage with verbatim dated quotes, expandable per-platform transparent price breakdowns inside the drawer, and date-aware double-booking risk guards (`none` / `watch` / `high`).
- **Click-Out Attribution & Shareable Group URLs:** Outbound links route through `GET /api/v1/out/:publicId/:platform` with attribution logging, UTM parameters, and pre-filled `checkIn`/`checkOut` dates, paired with `/live-quotes` freshness checks (timeout + circuit breaker) and full URL state synchronization.

See [ARCHITECTURE.md](ARCHITECTURE.md) for scaling decisions (evolution from cold-start crawling to Partner Feeds and Live ARI APIs) and business-logic trade-offs.

---

## Repository Structure

```text
torob-villa/
├── apps/
│   ├── api/                 # NestJS 12 backend (pricing, ranking, intent compiler, GeoJSON, click-out)
│   ├── indexer/             # Python pipeline (normalization, ER, 35-day calendar, OSM road audit, review truth)
│   └── web/                 # Next.js 15 + React 19 + Tailwind CSS v4 + MapLibre GL v5 frontend
├── data/
│   ├── seeds/               # Canonical 40-villa seed dataset for the Kordan corridor
│   ├── snapshots/           # Generated catalog snapshot with 35-day daily calendars
│   ├── osm/                 # OpenStreetMap road network for Kordan/Soheylieh
│   └── eval/                # Entity resolution evaluation pairs and metrics
├── docker/                  # Docker Compose (PostGIS 18 + Redis 8) & production Dockerfile
├── docs/screenshots/        # UI screenshots
└── ARCHITECTURE.md          # Scaling architecture & marketplace trade-offs
```

---

## Quick Start

### Prerequisites
- Node.js `>= 22` and `pnpm >= 10`
- Python `>= 3.12` and `uv` *(optional — only needed to regenerate snapshots or run indexer tests)*
- Docker *(optional — the API runs directly on the snapshot without requiring PostgreSQL/Redis)*

### Run Locally

```bash
# 1. Install dependencies
pnpm install

# 2. Create local API environment file (LLM_API_KEY is optional; deterministic Persian parser works out of the box)
cp apps/api/env/.env.example apps/api/env/.env.development

# 3. Start API (:3001) and Web (:3000) together
pnpm dev
```

Open `http://localhost:3000`.

### Optional: Spatial Database & Snapshot Rebuild

```bash
# Start PostgreSQL 18 + PostGIS 3.7 and Redis 8
pnpm docker:infra

# Regenerate the 40-villa snapshot, 35-day calendars, and ER evaluation report
cd apps/indexer && uv run python -m torob_indexer.export_snapshot && cd ../..
```

---

## Testing & Quality Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
cd apps/indexer && uv run ruff check src tests && uv run pytest -v
```

---

## API Overview

| Method & Endpoint | Description |
| :--- | :--- |
| `POST /api/v1/villas/search` | Search villas with exact night-by-night pricing, hard/soft filtering, evidence matching, `subregionStats`, and `nearMatches` |
| `POST /api/v1/villas/calendar-matrix` | LRU-cached 35-day all-in nightly floor prices and top flexible date windows for current guest mix & filters |
| `GET /api/v1/villas/:publicId` | Single villa detail with evaluated stay pricing and capacity-exceeded guard |
| `GET /api/v1/villas/:publicId/date-shifts` | Evaluates ±1–3 day date shifts (clamped to `>= today`) surfacing significant savings or availability fixes |
| `GET /api/v1/villas/:publicId/live-quotes` | Parallel quote freshness & availability check with timeout and circuit breaker |
| `POST /api/v1/intent/compile` | Persian natural-language query parser returning structured filters + resolved dates |
| `GET /api/v1/geo/villas/:publicId/approximate-zone` | Partner-safe neighborhood zone GeoJSON (preserves host & OTA location privacy) |
| `GET /api/v1/out/:publicId/:platform` | Tracked click-out redirect with UTM attribution and `checkIn`/`checkOut` forwarding |
| `GET /api/v1/out/stats` | Click-out attribution counters by platform |
| `GET /health` | Service health check |
