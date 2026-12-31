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

- **35-Day Rolling Jalali Calendar & Night-by-Night Pricing:** Interactive Persian calendar (`Sat–Fri`) for exact `checkIn`/`checkOut` selection, summing per-night rates from each platform's daily calendar with Thursday/Friday spreads, peak holiday rates, last-minute discounts, multi-night rules, adult/child-under-5 fee splitting, `minStay` checks, and **per-person split cost**.
- **Colloquial Persian Intent Search + Strict Hard Filters:** Translates natural Persian queries (guests, children, next weekend/midweek, total or per-night budget, bedrooms, amenities, and Persian negations) into editable filter chips via structured LLM output with a deterministic Persian fallback. Hard filters (budget ceiling, availability, instant book, amenities, contradicted infrastructure claims) strictly filter results, with a separate `nearMatches` fallback section when strict criteria narrow the list.
- **Evidence-Grounded Review Verification & Date-Aware Double-Booking Radar:** Aggregates reviews across platforms using exponential temporal decay and Bayesian shrinkage with verbatim dated quotes. Calendar conflicts are assessed dynamically for the exact selected `[checkIn, checkOut)` window (`none` / `watch` / `high`) using calendar staleness (`calendarUpdatedDaysAgo`), automatically downgrading stale offers from "Book" to "Verify Availability".
- **Partner-Safe Geolocation Privacy:** Geometric intersection of obfuscated OTA circles (`EPSG:32639`) and OpenStreetMap unpaved-road auditing run strictly inside the offline indexer (`apps/indexer`). Public API responses strip narrowed intersection geometries, offset map pins deterministically, and display only a neighborhood-level approximate zone to protect host privacy and prevent OTA disintermediation.
- **Click-Out Attribution & Group Sharing:** Outbound links route through `GET /api/v1/out/:publicId/:platform` with attribution logging, UTM parameters, and pre-filled `checkIn`/`checkOut` dates, paired with `/live-quotes` freshness checks (timeout + circuit breaker) and full URL state synchronization for sharing exact group searches.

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
| `POST /api/v1/villas/search` | Search villas with exact night-by-night pricing, hard/soft filtering, `subregionStats`, and `nearMatches` |
| `GET /api/v1/villas/:publicId` | Single villa detail with evaluated stay pricing and capacity-exceeded guard |
| `GET /api/v1/villas/:publicId/live-quotes` | Parallel quote freshness & availability check with timeout and circuit breaker |
| `POST /api/v1/intent/compile` | Persian natural-language query parser returning structured filters + resolved dates |
| `GET /api/v1/geo/villas/:publicId/approximate-zone` | Partner-safe neighborhood zone GeoJSON (preserves host & OTA location privacy) |
| `GET /api/v1/out/:publicId/:platform` | Tracked click-out redirect with UTM attribution and `checkIn`/`checkOut` forwarding |
| `GET /api/v1/out/stats` | Click-out attribution counters by platform |
| `GET /health` | Service health check |
