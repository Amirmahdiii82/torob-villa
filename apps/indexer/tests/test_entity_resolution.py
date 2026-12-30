import numpy as np

from torob_indexer.entity_resolution import (
    cannot_link,
    cluster_canonical_villas,
    evaluate_pairs,
)
from torob_indexer.schema import NormalizedOffer


def _make_offer(
    offer_id: str,
    platform: str,
    title: str,
    lat: float = 35.874,
    lng: float = 50.819,
    bedrooms: int = 3,
    area: int = 250,
) -> NormalizedOffer:
    return NormalizedOffer(
        platform=platform,  # type: ignore[arg-type]
        platform_offer_id=offer_id,
        title=title,
        url=f"https://example.com/{offer_id}",
        advertised_base_night_toman=5_000_000,
        weekend_night_toman=8_500_000,
        base_capacity=6,
        max_capacity=12,
        extra_guest_fee_toman=450_000,
        guest_fee_pct=0.0 if platform == "jajiga" else 5.0,
        complaint_window_hours=20 if platform == "jajiga" else 2,
        bedrooms=bedrooms,
        building_area_sqm=area,
        lat=lat,
        lng=lng,
        obfuscation_radius_m=900,
        has_heated_pool=True,
    )


def test_cannot_link_blocks_same_platform_and_twin_units() -> None:
    ram1 = _make_offer("jabama:1", "jabama", "کلبه استخردار رام ۱ در کردان")
    ram2 = _make_offer("otaghak:2", "otaghak", "کلبه استخردار رام ۲ کردان")
    same_platform = _make_offer("jabama:3", "jabama", "کلبه استخردار رام ۱")
    matching = _make_offer("jajiga:4", "jajiga", "کلبه استخردار رام 1 سهیلیه")

    assert cannot_link(ram1, ram2) is True
    assert cannot_link(ram1, same_platform) is True
    assert cannot_link(ram1, matching) is False


def test_clustering_merges_spatially_and_visually_matched_villas_but_splits_disjoint_ones() -> None:
    a = _make_offer("jajiga:10", "jajiga", "ویلا آرکان سهیلیه", lat=35.874, lng=50.818)
    b = _make_offer("otaghak:20", "otaghak", "باغ ویلا لوکس آرکان", lat=35.876, lng=50.821)
    c_far = _make_offer("jabama:30", "jabama", "ویلا تیپ ساز مشابه", lat=35.938, lng=50.820)

    # Identical visual embedding, yet c_far has disjoint geo-obfuscation circle (>6km away).
    vec = np.array([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]], dtype=np.float32)
    embeddings = {"jajiga:10": vec, "otaghak:20": vec, "jabama:30": vec}

    clusters = cluster_canonical_villas([a, b, c_far], embeddings=embeddings)

    cluster_sets = [frozenset(o.platform_offer_id for o in cl.offers) for cl in clusters]
    assert frozenset({"jajiga:10", "otaghak:20"}) in cluster_sets
    assert frozenset({"jabama:30"}) in cluster_sets


def test_evaluate_pairs_reports_precision_and_recall() -> None:
    predicted = {frozenset({"a", "b"}), frozenset({"c", "d"})}
    golden_pos = {frozenset({"a", "b"})}
    golden_neg = {frozenset({"c", "d"})}

    metrics = evaluate_pairs(predicted, golden_pos, golden_neg)
    assert metrics["precision"] == 0.5
    assert metrics["recall"] == 1.0
