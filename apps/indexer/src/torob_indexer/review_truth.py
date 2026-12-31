from __future__ import annotations

import math
from dataclasses import dataclass

from torob_indexer.schema import (
    ClaimStatus,
    DoubleBookingRiskLevel,
    NormalizedOffer,
    PlatformId,
)

_PLATFORM_FA: dict[PlatformId, str] = {
    "jajiga": "جاجیگا",
    "otaghak": "اتاقک",
    "jabama": "جاباما",
    "shab": "شب",
}


@dataclass(frozen=True)
class AspectMention:
    aspect: str
    stance: int  # -1, 0, +1
    age_days: int
    specificity: float  # 0.5 (generic) .. 1.5 (detailed evidence)
    quote: str
    platform: PlatformId
    source_weight: float = 1.0
    host_replied: bool = False


@dataclass(frozen=True)
class ClaimVerificationResult:
    score: float
    status: ClaimStatus
    recent_negative_weight: float
    top_quotes: list[dict[str, object]]
    resolved_by_newer_positive: bool = False


@dataclass(frozen=True)
class DoubleBookingAssessment:
    level: DoubleBookingRiskLevel
    has_risk: bool
    detail: str | None
    stale_open_platforms: list[PlatformId]
    closed_platforms: list[PlatformId]


@dataclass(frozen=True)
class MetadataContradiction:
    aspect: str
    detail: str
    platforms_involved: list[PlatformId]


def compute_bayesian_rating(
    raw_rating: float,
    review_count: int,
    prior_weight: float = 10.0,
    prior_mean: float = 4.45,
) -> float:
    shrunk = (review_count * raw_rating + prior_weight * prior_mean) / (
        review_count + prior_weight
    )
    return round(shrunk, 3)


def compute_claim_score(
    mentions: list[AspectMention],
    half_life_days: float = 120.0,
    shrinkage_m0: float = 2.0,
) -> ClaimVerificationResult:
    if not mentions:
        return ClaimVerificationResult(
            score=0.0,
            status="unverified",
            recent_negative_weight=0.0,
            top_quotes=[],
        )

    decay_k = math.log(2.0) / half_life_days
    weighted_sum = 0.0
    total_weight = 0.0
    recent_neg_weight = 0.0
    scored_quotes: list[tuple[float, AspectMention]] = []

    for m in mentions:
        weight = math.exp(-decay_k * max(m.age_days, 0)) * m.specificity * m.source_weight
        weighted_sum += weight * m.stance
        total_weight += weight
        if m.stance < 0 and m.age_days <= 90:
            recent_neg_weight += weight
        scored_quotes.append((weight, m))

    score = weighted_sum / (total_weight + shrinkage_m0)

    # Check whether newer positive reviews supersede older negative incident(s) (e.g. fixed heater).
    recent_positives = [m for m in mentions if m.stance > 0 and m.age_days <= 30]
    negatives = [m for m in mentions if m.stance < 0]
    resolved_by_newer_positive = False
    if len(recent_positives) >= 2 and negatives:
        newest_pos_age = min(m.age_days for m in recent_positives)
        newest_neg_age = min(m.age_days for m in negatives)
        if newest_neg_age >= newest_pos_age + 20:
            resolved_by_newer_positive = True

    if score <= -0.20 or recent_neg_weight >= 1.8:
        status: ClaimStatus = "conflict" if resolved_by_newer_positive else "contradicted"
    elif score >= 0.25 and recent_neg_weight < 0.8:
        status = "verified"
    elif total_weight >= 0.8:
        status = "conflict"
    else:
        status = "unverified"

    scored_quotes.sort(key=lambda item: item[0], reverse=True)
    top_quotes = [
        {
            "quote": m.quote,
            "platform": m.platform,
            "ageDays": m.age_days,
            "stance": m.stance,
        }
        for _, m in scored_quotes[:3]
    ]

    return ClaimVerificationResult(
        score=round(score, 3),
        status=status,
        recent_negative_weight=round(recent_neg_weight, 3),
        top_quotes=top_quotes,
        resolved_by_newer_positive=resolved_by_newer_positive,
    )


def assess_calendar_double_booking(
    offers: list[NormalizedOffer],
    stale_days_threshold: int = 3,
) -> DoubleBookingAssessment:
    """Distinguishes high-risk stale calendar mismatch from low-risk quota split."""
    if len(offers) < 2:
        return DoubleBookingAssessment(
            level="none",
            has_risk=False,
            detail=None,
            stale_open_platforms=[],
            closed_platforms=[],
        )

    open_offers = [o for o in offers if o.weekend_available]
    closed_offers = [o for o in offers if not o.weekend_available]
    if not open_offers or not closed_offers:
        return DoubleBookingAssessment(
            level="none",
            has_risk=False,
            detail=None,
            stale_open_platforms=[],
            closed_platforms=[],
        )

    closed_platforms: list[PlatformId] = [o.platform for o in closed_offers]
    stale_open = [o for o in open_offers if o.calendar_updated_days_ago >= stale_days_threshold]
    closed_labels = " و ".join(_PLATFORM_FA[p] for p in closed_platforms)

    if stale_open:
        worst = max(stale_open, key=lambda o: o.calendar_updated_days_ago)
        stale_labels = " و ".join(_PLATFORM_FA[o.platform] for o in stale_open)
        detail = (
            f"در {closed_labels} برای آخر هفته تکمیل است، اما تقویم {stale_labels} "
            f"({worst.calendar_updated_days_ago} روز پیش به‌روز شده) هنوز باز نمایش داده می‌شود؛ "
            "احتمال لغو میزبان بالاست—پیش از پرداخت استعلام بگیرید."
        )
        return DoubleBookingAssessment(
            level="high",
            has_risk=True,
            detail=detail,
            stale_open_platforms=[o.platform for o in stale_open],
            closed_platforms=closed_platforms,
        )

    open_labels = " و ".join(_PLATFORM_FA[o.platform] for o in open_offers)
    detail = (
        f"در {closed_labels} تکمیل و در {open_labels} باز است (هر دو اخیراً به‌روزرسانی شده‌اند؛ "
        "احتمال سهمیه‌بندی تقویم وجود دارد—پیش از پرداخت تاییدیه بگیرید)."
    )
    return DoubleBookingAssessment(
        level="watch",
        has_risk=True,
        detail=detail,
        stale_open_platforms=[],
        closed_platforms=closed_platforms,
    )


def detect_calendar_double_booking(offers: list[NormalizedOffer]) -> bool:
    return assess_calendar_double_booking(offers).has_risk


def detect_metadata_contradictions(
    offers: list[NormalizedOffer],
) -> list[MetadataContradiction]:
    contradictions: list[MetadataContradiction] = []
    if len(offers) < 2:
        return contradictions

    dirt_values = [(o.platform, o.dirt_road_meters) for o in offers if o.dirt_road_meters is not None]
    silent_dirt = [o.platform for o in offers if o.dirt_road_meters is None]
    if dirt_values and any(m > 0 for _, m in dirt_values):
        max_plat, max_meters = max(dirt_values, key=lambda x: x[1] or 0)
        if silent_dirt or any(m == 0 for _, m in dirt_values):
            contradictions.append(
                MetadataContradiction(
                    aspect="road_asphalt",
                    detail=f"در {_PLATFORM_FA[max_plat]} مسیر خاکی {max_meters} متر ثبت شده اما در سایر پلتفرم‌ها مسکوت یا بدون خاکی ذکر شده است.",
                    platforms_involved=[max_plat, *(silent_dirt[:2])],
                )
            )

    stair_values = [(o.platform, o.stairs_count) for o in offers if o.stairs_count is not None]
    if stair_values:
        min_s = min(s for _, s in stair_values)
        max_s = max(s for _, s in stair_values)
        if min_s == 0 and max_s >= 5:
            contradictions.append(
                MetadataContradiction(
                    aspect="no_stairs_elderly",
                    detail=f"تعارض تعداد پله بین سایت‌ها (ثبت ۰ پله در یک سایت در برابر {max_s} پله در سایت رقیب).",
                    platforms_involved=[p for p, _ in stair_values],
                )
            )

    return contradictions
