from __future__ import annotations

import re
from typing import Any

from torob_indexer.schema import NormalizedOffer, PlatformId, ReviewItem

_CHAR_MAP = str.maketrans(
    {
        "ي": "ی",
        "ك": "ک",
        "ة": "ه",
        "أ": "ا",
        "إ": "ا",
        "ؤ": "و",
        "ـ": "",
        "۰": "0",
        "۱": "1",
        "۲": "2",
        "۳": "3",
        "۴": "4",
        "۵": "5",
        "۶": "6",
        "۷": "7",
        "۸": "8",
        "۹": "9",
        "٠": "0",
        "١": "1",
        "٢": "2",
        "٣": "3",
        "٤": "4",
        "٥": "5",
        "٦": "6",
        "٧": "7",
        "٨": "8",
        "٩": "9",
    }
)
_PHONE_RE = re.compile(
    r"(?<!\d)(?:\+98|0098|0)?[\s\-]?(?:9\d{2}[\s\-]?\d{3}[\s\-]?\d{4}|(?:26|21)[\s\-]?\d{4}[\s\-]?\d{4})(?!\d)"
)
_WHITESPACE_RE = re.compile(r"\s+")
_RIAL_ALIASES = frozenset({"IRR", "RIAL", "ریال"})

# Verified 1405 Iranian OTA platform checkout & guest-protection policies.
PLATFORM_POLICY: dict[PlatformId, dict[str, Any]] = {
    "jajiga": {"guest_fee_pct": 0.0, "complaint_window_hours": 20, "currency": "TOMAN"},
    "otaghak": {"guest_fee_pct": 5.0, "complaint_window_hours": 2, "currency": "TOMAN"},
    "shab": {"guest_fee_pct": 5.0, "complaint_window_hours": 1, "currency": "TOMAN"},
    "jabama": {"guest_fee_pct": 7.5, "complaint_window_hours": 2, "currency": "IRR"},
}


def normalize_persian_text(text: str) -> str:
    cleaned = text.translate(_CHAR_MAP)
    return _WHITESPACE_RE.sub(" ", cleaned).strip()


def strip_pii(text: str) -> str:
    return _PHONE_RE.sub("[حذف-تلفن]", text)


def _to_toman(amount: float | None, currency: str) -> int:
    if amount is None:
        return 0
    if amount < 0:
        raise ValueError(f"Price amount cannot be negative: {amount}")
    normalized_currency = normalize_persian_text(currency).upper()
    if normalized_currency in _RIAL_ALIASES:
        return round(amount / 10)
    return round(amount)


def normalize_raw_listing(raw: dict[str, Any], platform: PlatformId) -> NormalizedOffer:
    policy = PLATFORM_POLICY[platform]
    currency = str(raw.get("currency") or policy["currency"])

    base_toman = _to_toman(raw.get("min_price", 0), currency)
    weekend_raw = raw.get("weekend_price")
    weekend_toman = (
        _to_toman(weekend_raw, currency)
        if weekend_raw is not None
        else round(base_toman * 1.65)
    )
    extra_toman = _to_toman(raw.get("extra_guest_fee", 0), currency)

    raw_id = str(raw["id"])
    platform_offer_id = raw_id if raw_id.startswith(f"{platform}:") else f"{platform}:{raw_id}"

    reviews = [
        ReviewItem(
            platform=platform,
            text=strip_pii(normalize_persian_text(str(r.get("text", "")))),
            rating=r.get("rating"),
            age_days=int(r.get("age_days", 30)),
        )
        for r in (raw.get("reviews") or [])
    ]

    return NormalizedOffer(
        platform=platform,
        platform_offer_id=platform_offer_id,
        title=strip_pii(normalize_persian_text(str(raw.get("title", "")))),
        url=str(raw.get("url", "")),
        advertised_base_night_toman=base_toman,
        weekend_night_toman=weekend_toman,
        multi_night_discount_pct=float(raw.get("multi_night_discount_pct", 0.0)),
        base_capacity=int(raw.get("base_capacity", 4)),
        max_capacity=int(raw.get("max_capacity", 10)),
        extra_guest_fee_toman=extra_toman,
        guest_fee_pct=float(raw.get("guest_fee_pct", policy["guest_fee_pct"])),
        complaint_window_hours=int(
            raw.get("complaint_window_hours", policy["complaint_window_hours"])
        ),
        bedrooms=int(raw.get("bedrooms", 2)),
        building_area_sqm=int(raw.get("building_area_sqm", 150)),
        land_area_sqm=int(raw.get("land_area_sqm", 500)),
        lat=float(raw["lat"]),
        lng=float(raw["lng"]),
        obfuscation_radius_m=int(raw.get("obfuscation_radius_m", 900)),
        has_heated_pool=bool(raw.get("has_heated_pool", True)),
        weekend_available=bool(raw.get("weekend_available", True)),
        dirt_road_meters=(
            int(raw["dirt_road_meters"]) if raw.get("dirt_road_meters") is not None else None
        ),
        stairs_count=int(raw["stairs_count"]) if raw.get("stairs_count") is not None else None,
        description=strip_pii(normalize_persian_text(str(raw.get("description", "")))),
        photos=list(raw.get("photos") or []),
        reviews=reviews,
        raw_rating=float(raw.get("raw_rating", 4.6)),
        review_count=int(raw.get("review_count", len(reviews))),
        calendar_updated_days_ago=int(raw.get("calendar_updated_days_ago", 1)),
    )
