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

    coded_ram1 = _make_offer("jajiga:10", "jajiga", "ویلا کد ۱۰۴ رام ۱")
    coded_ram2 = _make_offer("otaghak:11", "otaghak", "ویلا کد ۱۰۴ رام ۲")
    hyphen_ram1 = _make_offer("shab:12", "shab", "کلبه رام-۱ کردان")
    hyphen_ram2 = _make_offer("jabama:13", "jabama", "کلبه رام-۲ کردان")
    type_a = _make_offer("jajiga:14", "jajiga", "ویلا مدرن تیپ A")
    type_b = _make_offer("otaghak:15", "otaghak", "ویلا مدرن تیپ B")

    assert cannot_link(coded_ram1, coded_ram2) is True
    assert cannot_link(hyphen_ram1, hyphen_ram2) is True
    assert cannot_link(type_a, type_b) is True


def test_clustering_blocks_transitive_three_way_disjoint_merge() -> None:
    # A overlaps B and B overlaps C, but A and C are ~1.9km apart (radius 800m -> A∩C is empty).
    west = _make_offer("jajiga:100", "jajiga", "ویلا باغ غربی", lat=35.874, lng=50.800)
    mid = _make_offer("otaghak:101", "otaghak", "ویلا باغ میانی", lat=35.874, lng=50.8105)
    east = _make_offer("shab:102", "shab", "ویلا باغ شرقی", lat=35.874, lng=50.821)

    vec = np.array([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]], dtype=np.float32)
    embeddings = {"jajiga:100": vec, "otaghak:101": vec, "shab:102": vec}

    clusters = cluster_canonical_villas([west, mid, east], embeddings=embeddings)

    # All three must NEVER merge into a single cluster whose 3-way intersection is empty.
    assert max(len(cl.offers) for cl in clusters) <= 2
    assert len(clusters) >= 2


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
