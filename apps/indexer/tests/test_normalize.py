from torob_indexer.normalize import normalize_persian_text, normalize_raw_listing


def test_normalize_persian_text_unifies_arabic_glyphs_and_digits() -> None:
    assert normalize_persian_text("ويلاي كـردان ۱۲۳") == "ویلای کردان 123"


def test_jabama_rial_converted_to_toman_with_platform_policies() -> None:
    raw = {
        "id": "609589",
        "title": "باغ ویلا سهیلیه",
        "url": "https://www.jabama.com/stay/villa-609589",
        "min_price": 52_000_000,
        "weekend_price": 97_000_000,
        "currency": "IRR",
        "base_capacity": 4,
        "max_capacity": 12,
        "extra_guest_fee": 4_500_000,
        "bedrooms": 3,
        "building_area_sqm": 250,
        "lat": 35.874,
        "lng": 50.819,
        "has_heated_pool": True,
        "description": "تماس با میزبان 09123456789 در ویلا دربست استخردار",
    }

    offer = normalize_raw_listing(raw, platform="jabama")

    assert offer.advertised_base_night_toman == 5_200_000
    assert offer.weekend_night_toman == 9_700_000
    assert offer.extra_guest_fee_toman == 450_000
    assert offer.guest_fee_pct == 7.5
    assert "09123456789" not in offer.description


def test_jajiga_zero_guest_fee_and_next_morning_complaint_window() -> None:
    raw = {
        "id": "3177239",
        "title": "ویلا آرکان",
        "url": "https://www.jajiga.com/room/3177239",
        "min_price": 5_500_000,
        "weekend_price": 9_450_000,
        "currency": "TOMAN",
        "base_capacity": 6,
        "max_capacity": 14,
        "extra_guest_fee": 450_000,
        "bedrooms": 3,
        "building_area_sqm": 260,
        "lat": 35.875,
        "lng": 50.818,
        "has_heated_pool": True,
    }

    offer = normalize_raw_listing(raw, platform="jajiga")

    assert offer.guest_fee_pct == 0.0
    assert offer.complaint_window_hours >= 18


def test_normalize_handles_rial_aliases_rounding_none_prices_and_spaced_phones() -> None:
    import pytest

    raw = {
        "id": "777",
        "title": "ویلا سهیلیه شناسه 1239123456789",
        "url": "https://example.com/777",
        "min_price": None,
        "weekend_price": 85_000_005,
        "currency": "ریال",
        "lat": 35.874,
        "lng": 50.819,
        "description": "تماس 0912 345 6789 یا 0912-345-6789",
    }
    offer = normalize_raw_listing(raw, platform="jabama")
    assert offer.advertised_base_night_toman == 0
    assert offer.weekend_night_toman == 8_500_000
    assert "0912" not in offer.description
    assert "1239123456789" in offer.title

    bad = {**raw, "min_price": -1000}
    with pytest.raises(ValueError, match="negative"):
        normalize_raw_listing(bad, platform="jabama")
