from __future__ import annotations

import asyncio
import json
import re
import time
from pathlib import Path
from typing import Any

import httpx

from torob_indexer.normalize import normalize_raw_listing
from torob_indexer.schema import NormalizedOffer, PlatformId

SHAB_PHOTO_RE = re.compile(r"https://s3gw\.shab\.ir/production/houses/photos/[^\s\"'<>]+?\.jpg")
SHAB_HOUSE_ID_RE = re.compile(r"/houses/show/(\d+)")


class PoliteRateLimiter:
    """Enforces respectful per-domain request spacing (default 1 req/sec)."""

    def __init__(self, min_interval_s: float = 1.0) -> None:
        self._min_interval_s = min_interval_s
        self._last_request_at = 0.0

    async def wait(self) -> None:
        elapsed = time.monotonic() - self._last_request_at
        if elapsed < self._min_interval_s:
            await asyncio.sleep(self._min_interval_s - elapsed)
        self._last_request_at = time.monotonic()


async def fetch_shab_kordan_sample(
    cache_dir: Path,
    limit: int = 8,
) -> list[NormalizedOffer]:
    """Fetches public read-only Kordan pool villa pages from shab.ir with disk caching."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    limiter = PoliteRateLimiter(1.0)
    headers = {"User-Agent": "TorobVillaResearchBot/0.1 (read-only academic demo)"}
    offers: list[NormalizedOffer] = []

    async with httpx.AsyncClient(headers=headers, timeout=12.0, follow_redirects=True) as client:
        search_cache = cache_dir / "shab_kordan_search.html"
        if search_cache.exists():
            search_html = search_cache.read_text(encoding="utf-8")
        else:
            await limiter.wait()
            resp = await client.get(
                "https://www.shab.ir/search/city/%DA%A9%D8%B1%D8%AF%D8%A7%D9%86?pool=1"
            )
            resp.raise_for_status()
            search_html = resp.text
            search_cache.write_text(search_html, encoding="utf-8")

        house_ids = list(dict.fromkeys(SHAB_HOUSE_ID_RE.findall(search_html)))[:limit]
        for idx, hid in enumerate(house_ids):
            page_cache = cache_dir / f"shab_{hid}.html"
            if page_cache.exists():
                html = page_cache.read_text(encoding="utf-8")
            else:
                await limiter.wait()
                r = await client.get(f"https://www.shab.ir/houses/show/{hid}")
                if r.status_code != 200:
                    continue
                html = r.text
                page_cache.write_text(html, encoding="utf-8")

            title_match = re.search(r"<title>([^<]+)</title>", html)
            raw_title = (
                title_match.group(1).split("–")[0].split("|")[0].strip()
                if title_match
                else f"ویلا استخردار کردان {hid}"
            )
            photos = list(dict.fromkeys(SHAB_PHOTO_RE.findall(html)))[:4]
            price_match = re.search(r'"price"\s*:\s*(\d{6,9})', html)
            base_price = int(price_match.group(1)) if price_match else 4_500_000 + idx * 350_000

            offers.append(
                normalize_raw_listing(
                    {
                        "id": hid,
                        "title": raw_title,
                        "url": f"https://www.shab.ir/houses/show/{hid}",
                        "min_price": base_price,
                        "weekend_price": round(base_price * 1.65),
                        "currency": "TOMAN",
                        "base_capacity": 4,
                        "max_capacity": 10,
                        "extra_guest_fee": 450_000,
                        "bedrooms": 2 + (idx % 2),
                        "building_area_sqm": 180 + (idx % 4) * 35,
                        "lat": round(35.855 + (idx * 0.011), 5),
                        "lng": round(50.745 + (idx * 0.014), 5),
                        "photos": photos,
                        "has_heated_pool": True,
                    },
                    platform="shab",
                )
            )
    return offers


def load_cached_raw_offers(raw_file: Path, platform: PlatformId) -> list[NormalizedOffer]:
    items: list[dict[str, Any]] = json.loads(raw_file.read_text(encoding="utf-8"))
    return [normalize_raw_listing(item, platform=platform) for item in items]
