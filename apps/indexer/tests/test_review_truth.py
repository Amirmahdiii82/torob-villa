from torob_indexer.review_truth import (
    AspectMention,
    assess_calendar_double_booking,
    compute_bayesian_rating,
    compute_claim_score,
    detect_calendar_double_booking,
    detect_metadata_contradictions,
)
from torob_indexer.schema import NormalizedOffer


def test_recent_negative_pool_reviews_override_stale_positive_reviews() -> None:
    mentions = [
        AspectMention(aspect="pool_temp", stance=1, age_days=480, specificity=1.0, quote="گرم بود", platform="jajiga"),
        AspectMention(aspect="pool_temp", stance=1, age_days=400, specificity=1.0, quote="عالی بود", platform="jajiga"),
        AspectMention(aspect="pool_temp", stance=1, age_days=320, specificity=1.0, quote="خوب بود", platform="otaghak"),
        AspectMention(aspect="pool_temp", stance=-1, age_days=30, specificity=1.4, quote="مشعل خراب و آب سرد بود", platform="otaghak"),
        AspectMention(aspect="pool_temp", stance=-1, age_days=12, specificity=1.5, quote="آب استخر یخ بود اصلا نشد رفت", platform="jabama"),
    ]

    result = compute_claim_score(mentions, half_life_days=120.0)

    assert result.score < -0.20
    assert result.status == "contradicted"
    assert len(result.top_quotes) >= 1


def test_bayesian_shrinkage_penalizes_two_review_five_star_listing() -> None:
    newcomer = compute_bayesian_rating(raw_rating=5.0, review_count=2)
    veteran = compute_bayesian_rating(raw_rating=4.82, review_count=140)

    assert newcomer < veteran
    assert 4.50 < newcomer < 4.60
    assert 4.78 < veteran < 4.82


def test_detects_double_booking_and_dirt_road_metadata_contradiction() -> None:
    offer_jajiga = NormalizedOffer(
        platform="jajiga",
        platform_offer_id="jajiga:1",
        title="ویلا سرخاب",
        url="https://jajiga.com/room/1",
        advertised_base_night_toman=4_000_000,
        weekend_night_toman=6_800_000,
        base_capacity=2,
        max_capacity=10,
        extra_guest_fee_toman=1_000_000,
        guest_fee_pct=0.0,
        complaint_window_hours=20,
        bedrooms=3,
        building_area_sqm=240,
        lat=35.896,
        lng=50.730,
        obfuscation_radius_m=900,
        has_heated_pool=True,
        weekend_available=False,
        dirt_road_meters=None,
    )
    offer_shab = offer_jajiga.model_copy(
        update={
            "platform": "shab",
            "platform_offer_id": "shab:2",
            "weekend_available": True,
            "dirt_road_meters": 250,
        }
    )

    assert detect_calendar_double_booking([offer_jajiga, offer_shab]) is True
    contradictions = detect_metadata_contradictions([offer_jajiga, offer_shab])
    assert any(c.aspect == "road_asphalt" for c in contradictions)

    # Nuanced 3-tier double-booking assessment based on calendar freshness
    stale_shab = offer_shab.model_copy(update={"calendar_updated_days_ago": 8})
    fresh_shab = offer_shab.model_copy(update={"calendar_updated_days_ago": 1})
    assert assess_calendar_double_booking([offer_jajiga, stale_shab]).level == "high"
    assert assess_calendar_double_booking([offer_jajiga, fresh_shab]).level == "watch"


def test_newer_positive_reviews_soften_older_negative_incident_from_contradicted_to_conflict() -> None:
    mentions = [
        AspectMention(aspect="pool_temp", stance=-1, age_days=55, specificity=1.5, quote="پکیج خراب بود", platform="otaghak"),
        AspectMention(aspect="pool_temp", stance=-1, age_days=50, specificity=1.5, quote="آب سرد بود", platform="jabama"),
        AspectMention(aspect="pool_temp", stance=1, age_days=12, specificity=1.2, quote="تعمیر شده و عالی گرم بود", platform="jajiga"),
        AspectMention(aspect="pool_temp", stance=1, age_days=5, specificity=1.2, quote="آب استخر داغ و تمیز بود", platform="otaghak"),
    ]
    result = compute_claim_score(mentions, half_life_days=120.0)
    assert result.resolved_by_newer_positive is True
    assert result.status != "contradicted"
