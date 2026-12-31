from __future__ import annotations

import hashlib
import itertools
import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np

from torob_indexer.crawlers.osm_overpass import fetch_kordan_osm_corridor
from torob_indexer.entity_resolution import cluster_canonical_villas, evaluate_pairs
from torob_indexer.normalize import normalize_raw_listing
from torob_indexer.review_truth import (
    AspectMention,
    assess_calendar_double_booking,
    compute_bayesian_rating,
    compute_claim_score,
    detect_metadata_contradictions,
)
from torob_indexer.schema import NormalizedOffer
from torob_indexer.spatial_geometry import (
    ObfuscatedCircle,
    audit_road_access,
    compute_multi_platform_footprint,
)

MIN_NIGHTLY_TOMAN = 3_000_000


def _deterministic_gallery_embedding(cluster_idx: int, offer_offset: int) -> np.ndarray:
    """Produces normalized 8-dim deterministic feature vectors (synthetic benchmark interface)."""
    rng = np.random.default_rng(seed=10_000 + cluster_idx * 97)
    base = rng.normal(size=(3, 8)).astype(np.float32)
    jitter = np.random.default_rng(seed=50_000 + cluster_idx * 31 + offer_offset).normal(
        scale=0.04, size=(3, 8)
    )
    return (base + jitter.astype(np.float32)).astype(np.float32)


def _run_entity_resolution_benchmark(
    seed_villas: list[dict[str, Any]],
) -> tuple[dict[str, Any], dict[str, float]]:
    """Executes real STRtree + Cannot-Link + MNN clustering across seed offers + hard negatives."""
    all_offers: list[NormalizedOffer] = []
    embeddings: dict[str, np.ndarray] = {}
    golden_positives: set[frozenset[str]] = set()
    golden_negatives: set[frozenset[str]] = set()
    offer_groups: list[list[str]] = []

    for idx, item in enumerate(seed_villas):
        group_ids: list[str] = []
        for off_idx, raw in enumerate(item["offers"]):
            offer = normalize_raw_listing(raw, platform=raw["platform"])
            all_offers.append(offer)
            embeddings[offer.platform_offer_id] = _deterministic_gallery_embedding(idx, off_idx)
            group_ids.append(offer.platform_offer_id)
        offer_groups.append(group_ids)
        for a, b in itertools.combinations(group_ids, 2):
            golden_positives.add(frozenset({a, b}))

    # Hard negative 1: Twin units sharing exact coordinates & gallery (blocked by Cannot-Link).
    twin_source = seed_villas[0]["offers"][0]
    twin_unit_1 = normalize_raw_listing(
        {
            **twin_source,
            "id": "twin_ram_1",
            "title": "کلبه استخردار مدرن رام ۱",
            "lat": 35.855,
            "lng": 50.845,
        },
        platform="jajiga",
    )
    twin_unit_2 = normalize_raw_listing(
        {
            **twin_source,
            "id": "twin_ram_2",
            "title": "کلبه استخردار مدرن رام ۲",
            "lat": 35.855,
            "lng": 50.845,
        },
        platform="otaghak",
    )
    twin_vec = _deterministic_gallery_embedding(901, 0)
    all_offers.extend([twin_unit_1, twin_unit_2])
    embeddings[twin_unit_1.platform_offer_id] = twin_vec
    embeddings[twin_unit_2.platform_offer_id] = twin_vec
    golden_negatives.add(frozenset({twin_unit_1.platform_offer_id, twin_unit_2.platform_offer_id}))

    # Hard negative 2: Identical type-built villa 7km away in another village (blocked by Spatial Guard).
    far_decoy = normalize_raw_listing(
        {
            **twin_source,
            "id": "far_disjoint_999",
            "lat": 35.948,
            "lng": 50.835,
            "obfuscation_radius_m": 750,
        },
        platform="otaghak",
    )
    all_offers.append(far_decoy)
    embeddings[far_decoy.platform_offer_id] = embeddings[offer_groups[0][0]]
    golden_negatives.add(frozenset({offer_groups[0][0], far_decoy.platform_offer_id}))

    # Cross-villa negative pairs from the corpus.
    for g_idx, group_a in enumerate(offer_groups):
        for group_b in offer_groups[g_idx + 1 :]:
            golden_negatives.add(frozenset({group_a[0], group_b[0]}))

    clusters = cluster_canonical_villas(all_offers, embeddings=embeddings)
    predicted_pairs: set[frozenset[str]] = set()
    cluster_sim_by_offer: dict[str, float] = {}
    for cl in clusters:
        ids = [o.platform_offer_id for o in cl.offers]
        for offer_id in ids:
            cluster_sim_by_offer[offer_id] = cl.visual_similarity
        for a, b in itertools.combinations(ids, 2):
            predicted_pairs.add(frozenset({a, b}))

    metrics = evaluate_pairs(predicted_pairs, golden_positives, golden_negatives)
    total_pairs = len(all_offers) * (len(all_offers) - 1) // 2
    blocking_reduction = round((1.0 - len(predicted_pairs) / max(total_pairs, 1)) * 100.0, 1)

    golden_doc = {
        "dataset": "kordan_corridor_verified_pairs",
        "benchmarkMode": "synthetic_embedding_validation",
        "method": "EPSG:32639 STRtree Spatial Intersection + Cannot-Link Twin-Unit Guard + Gallery MNN (pluggable DINOv2 interface)",
        "positivesCount": len(golden_positives),
        "hardNegativesCount": len(golden_negatives),
        "positives": sorted([sorted(pair) for pair in golden_positives]),
        "hardNegatives": sorted([sorted(pair) for pair in golden_negatives]),
        "metrics": {
            "precision": metrics["precision"],
            "recall": metrics["recall"],
            "f1": metrics["f1"],
            "tp": int(metrics["tp"]),
            "fp": int(metrics["fp"]),
            "fn": int(metrics["fn"]),
            "spatialBlockingReductionPct": blocking_reduction,
        },
    }
    return golden_doc, cluster_sim_by_offer


def _build_claims_out(
    item: dict[str, Any],
    offers: list[NormalizedOffer],
) -> dict[str, Any]:
    contradictions_by_aspect = {c.aspect: c for c in detect_metadata_contradictions(offers)}

    # Support either raw review mentions or pre-structured claims in seed records.
    if "mentions" in item and isinstance(item["mentions"], dict):
        claims_out: dict[str, Any] = {}
        for aspect, raw_mentions in item["mentions"].items():
            half_life = 120.0 if aspect in ("pool_temp", "power_water_stability") else 365.0
            mentions = [
                AspectMention(
                    aspect=aspect,
                    stance=m[1],
                    age_days=m[2],
                    specificity=m[3],
                    quote=m[4],
                    platform=m[0],
                )
                for m in raw_mentions
            ]
            verdict = compute_claim_score(mentions, half_life_days=half_life)
            status = verdict.status
            summary = verdict.top_quotes[0]["quote"] if verdict.top_quotes else "شواهد کافی ثبت نشده"
            if aspect in contradictions_by_aspect:
                if status == "verified":
                    status = "conflict"
                summary = contradictions_by_aspect[aspect].detail

            claims_out[aspect] = {
                "status": status,
                "score": verdict.score,
                "summary": summary,
                "quotes": verdict.top_quotes,
            }
        return claims_out

    return dict(item.get("claims") or {})


def _round_50k(amount: float) -> int:
    return max(500_000, int(round(amount / 50_000.0) * 50_000))


def _build_rolling_daily_calendar(
    villa_id: str,
    offer: NormalizedOffer,
    start_date: date,
    days: int = 35,
    min_nightly_toman: int = MIN_NIGHTLY_TOMAN,
) -> dict[str, dict[str, Any]]:
    """Generates a realistic 35-day Iranian date-indexed calendar (Thu/Fri weekend,
    Friday slight dip vs Thursday, mid-month peak holiday bridge, and last-minute
    unsold discounts on upcoming weekends)."""
    seed_bytes = hashlib.sha256(
        f"{villa_id}:{offer.platformOfferId if hasattr(offer, 'platformOfferId') else offer.platform_offer_id}".encode()
    ).digest()
    villa_hash = int.from_bytes(hashlib.sha256(villa_id.encode()).digest()[:4], "big")
    offer_hash = int.from_bytes(seed_bytes[:4], "big")

    effective_floor = min_nightly_toman
    if min_nightly_toman > 0:
        net_factor = (1.0 - offer.platform_promo_discount_pct / 100.0) * (
            1.0 + offer.guest_fee_pct / 100.0
        )
        if 0.0 < net_factor < 1.0:
            effective_floor = _round_50k((min_nightly_toman / net_factor) + 25_000)

    calendar: dict[str, dict[str, Any]] = {}
    # Mark the 3rd Thu/Fri in the rolling window (days 14..20) as a holiday peak bridge.
    first_thu_offset = (3 - start_date.weekday()) % 7
    peak_thu_offset = first_thu_offset + 14
    peak_offsets = {peak_thu_offset, peak_thu_offset + 1}

    for offset in range(days):
        d = start_date + timedelta(days=offset)
        wd = d.weekday()  # Mon=0 .. Thu=3, Fri=4, Sat=5, Sun=6
        iso = d.isoformat()
        week_idx = offset // 7

        if offset in peak_offsets:
            day_kind = "peak"
            base_rate = offer.peak_night_toman or round(offer.weekend_night_toman * 1.35)
            min_stay = max(2, offer.min_stay_weekend)
        elif wd == 3:  # Thursday night (peak of standard Iranian weekend)
            day_kind = "weekend"
            base_rate = offer.weekend_night_toman
            min_stay = offer.min_stay_weekend
        elif wd == 4:  # Friday night (typically ~6% lower than Thursday in Kordan)
            day_kind = "weekend"
            base_rate = _round_50k(offer.weekend_night_toman * 0.94)
            min_stay = offer.min_stay_weekend
        elif wd == 2:  # Wednesday night (pre-weekend slight uplift)
            day_kind = "weekday"
            base_rate = _round_50k(offer.advertised_base_night_toman * 1.08)
            min_stay = offer.min_stay_weekday
        else:
            day_kind = "weekday"
            base_rate = offer.advertised_base_night_toman
            min_stay = offer.min_stay_weekday

        # Subtle week-by-week seasonal/demand drift (-3% .. +4%) so two consecutive weeks differ realistically.
        if day_kind != "peak" and week_idx > 0:
            drift = 1.0 + (((villa_hash + week_idx * 13) % 8) - 3) * 0.01
            price_toman = _round_50k(base_rate * drift)
        else:
            price_toman = _round_50k(base_rate)

        if effective_floor > 0:
            price_toman = max(effective_floor, price_toman)

        # Availability per specific date:
        # Week 0 upcoming Thu/Fri follows offer.weekend_available verbatim (preserving curated double-booking cases).
        if day_kind in ("weekend", "peak"):
            if offset <= first_thu_offset + 1:
                available = offer.weekend_available
            else:
                # Subsequent weekends: ~80% open, with realistic date-specific bookings.
                available = ((villa_hash + week_idx * 7) % 10) >= 2
                # Introduce realistic cross-platform conflict on week 2 for a small subset of villas
                if (villa_hash % 11 == 0) and week_idx == 2 and offer.platform == "jajiga":
                    available = False
        else:
            # Weekdays are mostly open (~92%)
            available = ((villa_hash + offset * 5) % 13) != 0

        # Last-minute discount (6%..12%) if the upcoming Thu/Fri is still unsold within 3 days!
        last_minute_pct = 0.0
        if available and day_kind == "weekend" and offset <= 3 and (offer_hash % 3 == 0):
            last_minute_pct = float(6 + (offer_hash % 3) * 3)  # 6%, 9%, or 12%

        entry: dict[str, Any] = {
            "priceToman": price_toman,
            "available": available,
            "minStay": min_stay,
            "dayKind": day_kind,
        }
        if last_minute_pct > 0:
            entry["lastMinuteDiscountPct"] = last_minute_pct
        calendar[iso] = entry

    return calendar


def build_canonical_snapshot(
    seed_path: Path,
    fallback_osm_path: Path,
    osm_path: Path,
    snapshot_path: Path,
    golden_path: Path,
    fetch_live_osm: bool = True,
    min_nightly_toman: int = MIN_NIGHTLY_TOMAN,
) -> dict[str, Any]:
    seed_villas: list[dict[str, Any]] = json.loads(seed_path.read_text(encoding="utf-8"))
    osm_fc: dict[str, Any] = json.loads(fallback_osm_path.read_text(encoding="utf-8"))
    osm_source = "bundled_verified_osm_corridor"

    if fetch_live_osm:
        try:
            osm_fc = fetch_kordan_osm_corridor(osm_path, timeout_s=20.0)
            osm_source = "live_overpass_osm"
        except (RuntimeError, OSError):
            if osm_path.exists():
                osm_fc = json.loads(osm_path.read_text(encoding="utf-8"))
                osm_source = "cached_overpass_osm"
            else:
                osm_path.parent.mkdir(parents=True, exist_ok=True)
                osm_path.write_text(json.dumps(osm_fc, ensure_ascii=False), encoding="utf-8")
    else:
        if osm_path.exists():
            osm_fc = json.loads(osm_path.read_text(encoding="utf-8"))
            osm_source = "cached_overpass_osm"
        else:
            osm_path.parent.mkdir(parents=True, exist_ok=True)
            osm_path.write_text(json.dumps(osm_fc, ensure_ascii=False), encoding="utf-8")

    golden_eval, cluster_sim_by_offer = _run_entity_resolution_benchmark(seed_villas)
    golden_path.parent.mkdir(parents=True, exist_ok=True)
    golden_path.write_text(json.dumps(golden_eval, ensure_ascii=False, indent=2), encoding="utf-8")

    osm_features = osm_fc.get("features", [])
    canonical_villas: list[dict[str, Any]] = []
    raw_offer_count = 0
    now_utc = datetime.now(UTC).replace(microsecond=0)
    generated_at = now_utc.isoformat().replace("+00:00", "Z")
    calendar_start_date = now_utc.date()
    calendar_days = 35

    for item in seed_villas:
        offers: list[NormalizedOffer] = [
            normalize_raw_listing(raw, platform=raw["platform"]) for raw in item["offers"]
        ]
        if min_nightly_toman > 0:
            for o in offers:
                if o.advertised_base_night_toman < min_nightly_toman:
                    raise ValueError(
                        f"Seed offer '{o.platform_offer_id}' ({item['publicId']}) has "
                        f"advertised_base_night_toman={o.advertised_base_night_toman:,} < "
                        f"MIN_NIGHTLY_TOMAN ({min_nightly_toman:,}). Fix kordan_seed.json first."
                    )
                if o.weekend_night_toman < min_nightly_toman:
                    raise ValueError(
                        f"Seed offer '{o.platform_offer_id}' ({item['publicId']}) has "
                        f"weekend_night_toman={o.weekend_night_toman:,} < "
                        f"MIN_NIGHTLY_TOMAN ({min_nightly_toman:,}). Fix kordan_seed.json first."
                    )
        raw_offer_count += len(offers)

        circles = [
            ObfuscatedCircle(o.platform, o.lng, o.lat, o.obfuscation_radius_m) for o in offers
        ]
        footprint = compute_multi_platform_footprint(circles)
        road_audit = audit_road_access(footprint, osm_features)

        total_reviews = sum(o.review_count for o in offers)
        if total_reviews > 0:
            weighted_raw_rating = sum(o.raw_rating * o.review_count for o in offers) / total_reviews
            bayesian_rating = compute_bayesian_rating(weighted_raw_rating, total_reviews)
        else:
            bayesian_rating = float(item.get("bayesianRating", 4.55))
            total_reviews = int(item.get("mergedReviewsCount", 0))

        db_assessment = assess_calendar_double_booking(offers)
        claims_out = _build_claims_out(item, offers)
        visual_score = float(
            item.get(
                "visualMatchConfidence",
                cluster_sim_by_offer.get(offers[0].platform_offer_id, 0.94),
            )
        )

        canonical_villas.append(
            {
                "publicId": item["publicId"],
                "canonicalTitle": item["canonicalTitle"],
                "subregion": item["subregion"],
                "microLocation": item["microLocation"],
                "dataOrigin": item.get("dataOrigin", "market_calibrated_sample"),
                "propertyType": item.get("propertyType", "villa"),
                "amenities": list(item.get("amenities") or []),
                "vibeTags": list(item.get("vibeTags") or []),
                "bedrooms": item["bedrooms"],
                "buildingAreaSqm": item["buildingAreaSqm"],
                "landAreaSqm": item["landAreaSqm"],
                "photos": item["photos"],
                "bayesianRating": bayesian_rating,
                "mergedReviewsCount": total_reviews,
                "visualMatchConfidence": round(visual_score, 3),
                "dinoMatchScore": round(visual_score, 3),
                "doubleBookingRisk": db_assessment.has_risk,
                "doubleBookingRiskLevel": db_assessment.level,
                "doubleBookingDetail": db_assessment.detail,
                "lastPriceCheckedAt": item.get("lastPriceCheckedAt", generated_at),
                "centroidLat": footprint.centroid_lat,
                "centroidLng": footprint.centroid_lng,
                "footprintAreaSqm": footprint.footprint_area_sqm,
                "uncertaintyReductionPct": footprint.uncertainty_reduction_pct,
                "distanceToFreewayM": road_audit.distance_to_freeway_m,
                "intersectsUnpavedOsmWay": road_audit.intersects_unpaved_way,
                "footprintGeoJson": footprint.footprint_geojson,
                "claims": claims_out,
                "homeTruths": item["homeTruths"],
                "offers": [
                    {
                        "platform": o.platform,
                        "platformOfferId": o.platform_offer_id,
                        "rawTitle": o.title,
                        "url": o.url,
                        "advertisedBaseNightToman": o.advertised_base_night_toman,
                        "weekdayNightToman": o.advertised_base_night_toman,
                        "weekendNightToman": o.weekend_night_toman,
                        "peakNightToman": o.peak_night_toman,
                        "multiNightDiscountPct": o.multi_night_discount_pct,
                        "platformPromoDiscountPct": o.platform_promo_discount_pct,
                        "baseCapacity": o.base_capacity,
                        "maxCapacity": o.max_capacity,
                        "extraGuestFeeToman": o.extra_guest_fee_toman,
                        "childFreeAgeLimit": o.child_free_age_limit,
                        "guestFeePct": o.guest_fee_pct,
                        "complaintWindowHours": o.complaint_window_hours,
                        "minStayWeekday": o.min_stay_weekday,
                        "minStayWeekend": o.min_stay_weekend,
                        "isInstantBook": o.is_instant_book,
                        "cancellationTier": o.cancellation_tier,
                        "hasInstallmentPlan": o.has_installment_plan,
                        "installmentLabel": o.installment_label,
                        "calendarUpdatedDaysAgo": o.calendar_updated_days_ago,
                        "hostResponseMinutes": o.host_response_minutes,
                        "isSimulatedListing": o.is_simulated_listing,
                        "weekendAvailable": o.weekend_available,
                        "dailyCalendar": _build_rolling_daily_calendar(
                            item["publicId"],
                            o,
                            calendar_start_date,
                            days=calendar_days,
                            min_nightly_toman=min_nightly_toman,
                        ),
                        "obfuscatedLat": o.lat,
                        "obfuscatedLng": o.lng,
                        "obfuscationRadiusM": o.obfuscation_radius_m,
                    }
                    for o in offers
                ],
            }
        )

    verified_count = sum(
        1 for v in canonical_villas if v["dataOrigin"] == "verified_live_match"
    )
    snapshot = {
        "generatedAt": generated_at,
        "calendarStartDate": calendar_start_date.isoformat(),
        "calendarDays": calendar_days,
        "corridor": "کردان، سهیلیه، چهارباغ، تهراندشت و رامجین (البرز)",
        "crs": {"storage": "EPSG:4326", "metricProjection": "EPSG:32639"},
        "osmSource": osm_source,
        "osmWaysCount": len(osm_features),
        "pipelineMetrics": {
            "rawListingsCrawled": raw_offer_count,
            "canonicalVillasMerged": len(canonical_villas),
            "verifiedLiveMatches": verified_count,
            "sampleVillasExported": len(canonical_villas),
            "sampleOffersExported": raw_offer_count,
            "entityResolutionPrecision": golden_eval["metrics"]["precision"],
            "entityResolutionRecall": golden_eval["metrics"]["recall"],
            "spatialBlockingReductionPct": golden_eval["metrics"]["spatialBlockingReductionPct"],
            "benchmarkMode": "synthetic_embedding_validation",
        },
        "villas": canonical_villas,
    }

    snapshot_path.parent.mkdir(parents=True, exist_ok=True)
    snapshot_path.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    return snapshot


if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parents[4]
    result = build_canonical_snapshot(
        seed_path=repo_root / "data/seeds/kordan_seed.json",
        fallback_osm_path=repo_root / "data/osm/fallback_corridor_ways.geojson",
        osm_path=repo_root / "data/osm/kordan_corridor_ways.geojson",
        snapshot_path=repo_root / "data/snapshots/kordan_canonical.json",
        golden_path=repo_root / "data/eval/golden_pairs.json",
        fetch_live_osm=True,
    )
    print(
        f"Exported {len(result['villas'])} canonical villas "
        f"(OSM source: {result['osmSource']}, ways: {result['osmWaysCount']}, "
        f"ER precision: {result['pipelineMetrics']['entityResolutionPrecision']})"
    )