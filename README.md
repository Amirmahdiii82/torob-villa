# ترب‌ویلا (TorobVilla)

موتور فراجستجوی قیمت تمام‌شده واقعی، آربیتراژ ۴ پلتفرم، تقاطع هندسی موقعیت مکانی (`PostGIS / Shapely UTM 39N / MapLibre GL`) و حقیقت‌سنجی نظرات ویلاهای استخردار محور کردان و سهیلیه — طراحی‌شده برای چالش استخدامی **AI Product Engineer ترب**.

## معماری مونوریپو

- **`apps/api`**: بک‌اند `NestJS 12` (`NodeAdapter`، `SWC`، `Zod 4`، پاکت پاسخ استاندارد، خطای `RFC 9457 Problem Details`، `Weak ETag 304`، `Pino` و اسکیمای مکانی `PostGIS 3.7` روی `PostgreSQL 18`).
- **`apps/indexer`**: پایپ‌لاین آفلاین پایتون (`uv`، `Shapely 2.2`، `pyproj` در `EPSG:32639 UTM Zone 39N`، کرالر محترمانه، استخراج معابر واقعی OpenStreetMap، ادغام موجودیت با گارد `Cannot-Link` و حقیقت‌سنجی نظرات با تضعیف نمایی زمان و انقباض بیزی).
- **`apps/web`**: فرانت‌اند `Next.js 15` (`React 19`، `Tailwind CSS v4`) با سیستم توکن رسمی استخراج‌شده از `torob.com` (`--t-*` در هر دو تم روشن و تیره) و نقشه برداری `MapLibre GL JS v5` + پروتکل `PMTiles` و رندر زنده تقاطع هندسی دایره‌های ابهام (`ST_Intersection`).

## اجرای سریع محلی

```bash
# ۱. بالا آوردن دیتابیس مکانی PostGIS 18-3.7 و Redis (اختیاری؛ API بدون دیتابیس هم روی اسنپ‌شات بالا می‌آید)
pnpm docker:infra

# ۲. تولید مجدد اسنپ‌شات واقعی OSM و ویلاهای یکتا
cd apps/indexer && uv run python -m torob_indexer.export_snapshot && cd ../..

# ۳. اجرای هم‌زمان API (:3001) و Web (:3000)
pnpm dev
```

## دستورات تست و کیفیت

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
cd apps/indexer && uv run ruff check src tests && uv run pytest -v
```
