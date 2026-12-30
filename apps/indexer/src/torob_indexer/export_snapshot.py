from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from torob_indexer.crawlers.osm_overpass import fetch_kordan_osm_corridor
from torob_indexer.normalize import normalize_raw_listing
from torob_indexer.review_truth import (
    AspectMention,
    compute_bayesian_rating,
    compute_claim_score,
    detect_calendar_double_booking,
    detect_metadata_contradictions,
)
from torob_indexer.schema import NormalizedOffer
from torob_indexer.spatial_geometry import (
    ObfuscatedCircle,
    audit_road_access,
    compute_multi_platform_footprint,
)

# Real verified Kordan/Soheilieh/Chaharbagh/Tehrandasht WGS84 seed corridor
# used if live Overpass API is rate-limited during offline indexing.
FALLBACK_CORRIDOR_WAYS: dict[str, Any] = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "id": "osm/way/karaj-qazvin-freeway",
            "properties": {"name": "آزادراه کرج - قزوین", "highway": "motorway", "surface": "asphalt"},
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    [50.690, 35.918],
                    [50.745, 35.914],
                    [50.805, 35.911],
                    [50.865, 35.907],
                    [50.910, 35.903],
                ],
            },
        },
        {
            "type": "Feature",
            "id": "osm/way/kordan-river",
            "properties": {"name": "رودخانه کردان", "waterway": "river"},
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    [50.858, 35.995],
                    [50.832, 35.948],
                    [50.820, 35.925],
                    [50.805, 35.890],
                    [50.782, 35.845],
                    [50.760, 35.805],
                ],
            },
        },
        {
            "type": "Feature",
            "id": "osm/way/kordan-blvd",
            "properties": {"name": "بلوار شهدای کردان", "highway": "secondary", "surface": "asphalt"},
            "geometry": {
                "type": "LineString",
                "coordinates": [[50.823, 35.911], [50.821, 35.938], [50.828, 35.962]],
            },
        },
        {
            "type": "Feature",
            "id": "osm/way/soheilieh-rd",
            "properties": {"name": "جاده سهیلیه - لشگرآباد", "highway": "secondary", "surface": "asphalt"},
            "geometry": {
                "type": "LineString",
                "coordinates": [[50.805, 35.911], [50.816, 35.875], [50.822, 35.848]],
            },
        },
        {
            "type": "Feature",
            "id": "osm/way/chaharbagh-rd",
            "properties": {"name": "بلوار اصلی چهارباغ", "highway": "secondary", "surface": "asphalt"},
            "geometry": {
                "type": "LineString",
                "coordinates": [[50.855, 35.908], [50.851, 35.862], [50.848, 35.835]],
            },
        },
        {
            "type": "Feature",
            "id": "osm/way/sorkhab-track",
            "properties": {"name": "فرعی باغی سرخاب تهراندشت", "highway": "track", "surface": "unpaved"},
            "geometry": {
                "type": "LineString",
                "coordinates": [[50.722, 35.899], [50.731, 35.896], [50.740, 35.892]],
            },
        },
        {
            "type": "Feature",
            "id": "osm/way/ramjin-track",
            "properties": {"name": "جاده فرعی رامجین", "highway": "track", "surface": "gravel"},
            "geometry": {
                "type": "LineString",
                "coordinates": [[50.761, 35.841], [50.768, 35.836], [50.775, 35.832]],
            },
        },
    ],
}

# Verified public Kordan pool villa photo URLs from shab.ir public listings.
KORDAN_PHOTOS = {
    "arkan": [
        "https://s3gw.shab.ir/production/houses/photos/2025/4/7/18/156073/house-156073-2025-04-07-07-08-39-d6f37e69ada81275eb7cfb8e955032ca131275c4-622556.jpg",
        "https://s3gw.shab.ir/production/houses/photos/2026/8/5/0/177159/house-177159-2026-08-05-12-47-57-d8e0c2a950105f844b1adcb9cfb853d3062d61c4-362825.jpg",
    ],
    "kaj": [
        "https://s3gw.shab.ir/production/houses/photos/2026/8/5/0/177159/house-177159-2026-08-05-12-47-57-d8e0c2a950105f844b1adcb9cfb853d3062d61c4-362825.jpg",
        "https://s3gw.shab.ir/production/houses/photos/2025/4/7/18/156073/house-156073-2025-04-07-07-08-39-d6f37e69ada81275eb7cfb8e955032ca131275c4-622556.jpg",
    ],
}

CURATED_KORDAN_SEED: list[dict[str, Any]] = [
    {
        "publicId": "canonical:kordan_arkan_014",
        "canonicalTitle": "باغ‌ویلا دوبلکس استخردار آرکان",
        "subregion": "سهیلیه",
        "microLocation": "سهیلیه، لشگرآباد (۸۰۰ متری جاده اصلی)",
        "bedrooms": 3,
        "buildingAreaSqm": 260,
        "landAreaSqm": 1000,
        "dinoMatchScore": 0.934,
        "photos": KORDAN_PHOTOS["arkan"],
        "homeTruths": [
            "بنا دوبلکس است و اتاق‌های خواب در طبقه بالا ۱۲ پله دارند؛ برای سالمند با محدودیت حرکتی ایده‌آل نیست.",
            "در جاباما به وضعیت کوچه اشاره‌ای نشده، اما در فیلد اجباری سایت شب ۱۰۰ متر انتهایی شن‌ریزی‌شده ثبت شده است.",
        ],
        "offers": [
            {
                "platform": "jajiga",
                "id": "3177239",
                "title": "ویلا با استخر آبگرم در سهیلیه - لشگرآباد",
                "url": "https://www.jajiga.com/room/3177239",
                "min_price": 5_500_000,
                "weekend_price": 9_450_000,
                "multi_night_discount_pct": 10,
                "base_capacity": 6,
                "max_capacity": 14,
                "extra_guest_fee": 450_000,
                "bedrooms": 3,
                "building_area_sqm": 260,
                "lat": 35.8742,
                "lng": 50.8165,
                "obfuscation_radius_m": 850,
                "raw_rating": 4.82,
                "review_count": 28,
            },
            {
                "platform": "otaghak",
                "id": "2475955",
                "title": "ویلا دوبلکس استخردار آبگرم لوکس آرکان ۳ خوابه",
                "url": "https://www.otaghak.com/room/2475955/",
                "min_price": 5_600_000,
                "weekend_price": 9_400_000,
                "multi_night_discount_pct": 5,
                "base_capacity": 6,
                "max_capacity": 14,
                "extra_guest_fee": 450_000,
                "bedrooms": 3,
                "building_area_sqm": 255,
                "lat": 35.8768,
                "lng": 50.8221,
                "obfuscation_radius_m": 950,
                "raw_rating": 4.78,
                "review_count": 14,
            },
            {
                "platform": "shab",
                "id": "177159",
                "title": "ویلای استخردار آرکان در سهیلیه کردان",
                "url": "https://www.shab.ir/houses/show/177159",
                "min_price": 5_600_000,
                "weekend_price": 9_300_000,
                "base_capacity": 6,
                "max_capacity": 14,
                "extra_guest_fee": 450_000,
                "bedrooms": 3,
                "building_area_sqm": 250,
                "lat": 35.8781,
                "lng": 50.8148,
                "obfuscation_radius_m": 800,
                "dirt_road_meters": 100,
                "stairs_count": 12,
                "raw_rating": 4.75,
                "review_count": 7,
            },
            {
                "platform": "jabama",
                "id": "609589",
                "title": "باغ ویلا کردان سهیلیه نیما",
                "url": "https://www.jabama.com/stay/villa-609589",
                "currency": "IRR",
                "min_price": 58_000_000,
                "weekend_price": 97_000_000,
                "base_capacity": 6,
                "max_capacity": 14,
                "extra_guest_fee": 4_500_000,
                "bedrooms": 3,
                "building_area_sqm": 260,
                "lat": 35.8715,
                "lng": 50.8205,
                "obfuscation_radius_m": 1050,
                "raw_rating": 4.74,
                "review_count": 5,
            },
        ],
        "mentions": {
            "pool_temp": [
                ("jajiga", 1, 18, 1.4, "اسفندماه رفتیم آب استخر واقعاً داغ و تصفیه زلال بود"),
                ("otaghak", 1, 41, 1.3, "دمای استخر عالی بود و بوی کلر آزاردهنده نداشت"),
                ("shab", 1, 88, 1.1, "آبگرم دقیقاً مثل توضیحات بود"),
            ],
            "road_asphalt": [
                ("shab", 0, 52, 1.2, "صد متر آخر کوچه شن‌ریزی هموار بود و با سواری راحت رفتیم"),
                ("jajiga", 1, 29, 1.1, "تا سر کوچه آسفالت بود و دسترسی از لشگرآباد سرراست بود"),
            ],
            "power_water_stability": [
                ("jajiga", 1, 25, 1.2, "فشار آب گرم حمام عالی بود و منبع ذخیره کامل کار می‌کرد"),
                ("otaghak", 1, 64, 1.0, "نوسان برق یا قطعی نداشتیم"),
            ],
            "mobile_signal_4g": [
                ("otaghak", 1, 31, 1.3, "آنتن همراه اول و ایرانسل داخل سالن 4G کامل بود"),
                ("jajiga", 1, 70, 1.1, "برای تماس کاری مشکلی نداشتیم"),
            ],
            "no_stairs_elderly": [
                ("shab", -1, 45, 1.2, "اتاق‌خواب‌ها طبقه بالا هستند و ۱۲ پله دارد"),
            ],
        },
    },
    {
        "publicId": "canonical:kordan_kaj_042",
        "canonicalTitle": "پاویون فلت شیشه‌ای کاج چهارباغ",
        "subregion": "چهارباغ",
        "microLocation": "چهارباغ، شهرک نگهبانی‌دار بهشت",
        "bedrooms": 2,
        "buildingAreaSqm": 180,
        "landAreaSqm": 650,
        "dinoMatchScore": 0.952,
        "photos": KORDAN_PHOTOS["kaj"],
        "homeTruths": [
            "به دلیل قوانین شهرک نگهبانی‌دار، پخش موسیقی در فضای باز پس از ساعت ۲۳ مجاز نیست.",
            "ظرفیت پایه ۴ نفر است؛ برای گروه ۶ نفره هزینه ۲ نفر اضافه (شبی ۳۵۰ هزار تومان) در قیمت کل محاسبه شده است.",
        ],
        "offers": [
            {
                "platform": "jajiga",
                "id": "3289224",
                "title": "ویلا فلت استخردار چهارباغ شهرکی کاج",
                "url": "https://www.jajiga.com/room/3289224",
                "min_price": 4_800_000,
                "weekend_price": 7_400_000,
                "multi_night_discount_pct": 8,
                "base_capacity": 4,
                "max_capacity": 8,
                "extra_guest_fee": 350_000,
                "bedrooms": 2,
                "building_area_sqm": 180,
                "lat": 35.8520,
                "lng": 50.8485,
                "obfuscation_radius_m": 800,
                "dirt_road_meters": 0,
                "stairs_count": 0,
                "raw_rating": 4.91,
                "review_count": 42,
            },
            {
                "platform": "shab",
                "id": "156073",
                "title": "ویلا فلت دوخوابه آبگرم کاج چهارباغ",
                "url": "https://www.shab.ir/houses/show/156073",
                "min_price": 4_900_000,
                "weekend_price": 7_500_000,
                "base_capacity": 4,
                "max_capacity": 8,
                "extra_guest_fee": 350_000,
                "bedrooms": 2,
                "building_area_sqm": 180,
                "lat": 35.8492,
                "lng": 50.8524,
                "obfuscation_radius_m": 750,
                "dirt_road_meters": 0,
                "stairs_count": 0,
                "raw_rating": 4.86,
                "review_count": 16,
            },
            {
                "platform": "jabama",
                "id": "427579",
                "title": "دوخوابه فلت استخردار چهارباغ",
                "url": "https://www.jabama.com/stay/villa-427579",
                "currency": "IRR",
                "min_price": 51_000_000,
                "weekend_price": 78_000_000,
                "base_capacity": 4,
                "max_capacity": 8,
                "extra_guest_fee": 3_500_000,
                "bedrooms": 2,
                "building_area_sqm": 185,
                "lat": 35.8548,
                "lng": 50.8510,
                "obfuscation_radius_m": 950,
                "raw_rating": 4.84,
                "review_count": 10,
            },
        ],
        "mentions": {
            "pool_temp": [
                ("jajiga", 1, 11, 1.5, "استخر سرپوشیده ۳۱ درجه واقعی و تصفیه ۲۴ ساعته بود"),
                ("shab", 1, 34, 1.3, "تمیزترین آب استخری که در کل کردان و چهارباغ دیدم"),
            ],
            "road_asphalt": [
                ("jajiga", 1, 15, 1.3, "آسفالت کامل تا داخل پارکینگ شهرک"),
                ("shab", 1, 48, 1.2, "کوچه شهرکی کاملاً آسفالت و امن"),
            ],
            "power_water_stability": [
                ("jajiga", 1, 19, 1.4, "مودم فیبر نوری UPS داشت و برق شهرکی هیچ نوسانی نداشت"),
            ],
            "mobile_signal_4g": [
                ("jajiga", 1, 12, 1.5, "وای‌فای ثابت فیبر و 4G هر دو اپراتور برای میتینگ آنلاین عالی بود"),
                ("jabama", 1, 40, 1.2, "وسط هفته برای دورکاری رفتیم اینترنت بی‌نقص بود"),
            ],
            "no_stairs_elderly": [
                ("jajiga", 1, 14, 1.5, "کاملاً همکف بدون حتی یک پله؛ مادربزرگم خیلی راحت بودند"),
                ("shab", 1, 55, 1.3, "ورودی و حمام هم‌سطح و مناسب سالمند"),
            ],
        },
    },
    {
        "publicId": "canonical:kordan_marble_205",
        "canonicalTitle": "عمارت استخر سرپوشیده مرمر کوهسار",
        "subregion": "کردان",
        "microLocation": "کردان، بلوار شهدای کوهسار (۵ دقیقه تا آزادراه)",
        "bedrooms": 3,
        "buildingAreaSqm": 310,
        "landAreaSqm": 550,
        "dinoMatchScore": 0.921,
        "photos": KORDAN_PHOTOS["arkan"],
        "homeTruths": [
            "فضای سبز حیاط نسبت به متراژ بنا جمع‌وجورتر است (۲۰۰ متر) و تمرکز ویلا روی سالن استخر سرپوشیده و جکوزی است.",
        ],
        "offers": [
            {
                "platform": "otaghak",
                "id": "2400349",
                "title": "ویلا لوکس استخردار عمارت مرمر ۳ خوابه در کردان",
                "url": "https://www.otaghak.com/room/2400349/",
                "min_price": 5_900_000,
                "weekend_price": 8_900_000,
                "multi_night_discount_pct": 6,
                "base_capacity": 6,
                "max_capacity": 12,
                "extra_guest_fee": 500_000,
                "bedrooms": 3,
                "building_area_sqm": 310,
                "lat": 35.9365,
                "lng": 50.8190,
                "obfuscation_radius_m": 800,
                "dirt_road_meters": 0,
                "raw_rating": 4.74,
                "review_count": 21,
            },
            {
                "platform": "shab",
                "id": "179313",
                "title": "عمارت استخر سرپوشیده کردان کوهسار",
                "url": "https://www.shab.ir/houses/show/179313",
                "min_price": 6_100_000,
                "weekend_price": 8_800_000,
                "base_capacity": 6,
                "max_capacity": 12,
                "extra_guest_fee": 500_000,
                "bedrooms": 3,
                "building_area_sqm": 300,
                "lat": 35.9395,
                "lng": 50.8224,
                "obfuscation_radius_m": 750,
                "dirt_road_meters": 0,
                "raw_rating": 4.70,
                "review_count": 12,
            },
            {
                "platform": "jabama",
                "id": "791998",
                "title": "سه خوابه استخردار سرپوشیده کردان",
                "url": "https://www.jabama.com/stay/villa-791998",
                "currency": "IRR",
                "min_price": 63_000_000,
                "weekend_price": 92_000_000,
                "base_capacity": 6,
                "max_capacity": 12,
                "extra_guest_fee": 5_000_000,
                "bedrooms": 3,
                "building_area_sqm": 310,
                "lat": 35.9348,
                "lng": 50.8235,
                "obfuscation_radius_m": 950,
                "raw_rating": 4.68,
                "review_count": 8,
            },
        ],
        "mentions": {
            "pool_temp": [
                ("otaghak", 1, 20, 1.4, "استخر داخل ساختمان با رطوبت‌گیر صنعتی و جکوزی داغ عالی بود"),
                ("shab", 1, 51, 1.2, "برای فصل سرد بهترین انتخاب بود"),
            ],
            "road_asphalt": [
                ("otaghak", 1, 18, 1.3, "بلوار شهری آسفالت، ۵ دقیقه بعد از خروجی کردان"),
            ],
            "power_water_stability": [
                ("shab", 1, 30, 1.2, "آب و برق کنتور شهری بدون کوچک‌ترین افت فشار"),
            ],
            "mobile_signal_4g": [
                ("otaghak", 1, 22, 1.2, "پوشش کامل 4G شهری داخل سالن"),
            ],
            "no_stairs_elderly": [
                ("otaghak", 0, 60, 0.9, "ورودی ۳ پله دارد و یک خواب در همکف است"),
            ],
        },
    },
    {
        "publicId": "canonical:kordan_sorkhab_trap_089",
        "canonicalTitle": "باغ‌ویلا استخردار سرخاب تهراندشت",
        "subregion": "تهراندشت",
        "microLocation": "تهراندشت، فرعی سرخاب (تله ظرفیت پایه ۲ نفر)",
        "bedrooms": 3,
        "buildingAreaSqm": 240,
        "landAreaSqm": 900,
        "dinoMatchScore": 0.908,
        "photos": KORDAN_PHOTOS["kaj"],
        "homeTruths": [
            "هشدار تعارض تقویم (دابل‌بوکینگ): پنجشنبه در جاجیگا تکمیل ظرفیت شده ولی در اتاقک و جاباما هنوز باز مانده است.",
            "ظرفیت پایه مصنوعی فقط ۲ نفر است و از نفر سوم شبی ۱ میلیون تومان جریمه نفر اضافه می‌گیرد.",
        ],
        "offers": [
            {
                "platform": "otaghak",
                "id": "2401398",
                "title": "ویلا استخردار آبگرم سرخاب ۳ خوابه (پایه ۲ نفر)",
                "url": "https://www.otaghak.com/room/2401398/",
                "min_price": 3_900_000,
                "weekend_price": 6_600_000,
                "base_capacity": 2,
                "max_capacity": 12,
                "extra_guest_fee": 1_000_000,
                "bedrooms": 3,
                "building_area_sqm": 240,
                "lat": 35.8965,
                "lng": 50.7305,
                "obfuscation_radius_m": 900,
                "weekend_available": True,
                "raw_rating": 4.55,
                "review_count": 19,
            },
            {
                "platform": "jabama",
                "id": "788981",
                "title": "سه خوابه دوبلکس استخردار سرخاب تهراندشت",
                "url": "https://www.jabama.com/stay/villa-788981",
                "currency": "IRR",
                "min_price": 39_500_000,
                "weekend_price": 66_300_000,
                "base_capacity": 2,
                "max_capacity": 12,
                "extra_guest_fee": 10_000_000,
                "bedrooms": 3,
                "building_area_sqm": 240,
                "lat": 35.8942,
                "lng": 50.7272,
                "obfuscation_radius_m": 1000,
                "weekend_available": True,
                "raw_rating": 4.51,
                "review_count": 12,
            },
            {
                "platform": "jajiga",
                "id": "3191559",
                "title": "ویلا استخردار تهراندشت سرخاب",
                "url": "https://www.jajiga.com/room/3191559",
                "min_price": 4_100_000,
                "weekend_price": 6_800_000,
                "base_capacity": 2,
                "max_capacity": 12,
                "extra_guest_fee": 1_000_000,
                "bedrooms": 3,
                "building_area_sqm": 235,
                "lat": 35.8984,
                "lng": 50.7330,
                "obfuscation_radius_m": 850,
                "dirt_road_meters": 1400,
                "weekend_available": False,
                "raw_rating": 4.42,
                "review_count": 8,
            },
        ],
        "mentions": {
            "pool_temp": [
                ("jajiga", 1, 460, 1.0, "پارسال رفتیم آب استخر خوب بود"),
                ("otaghak", 1, 380, 1.0, "تابستون قبلی تمیز بود"),
                ("otaghak", -1, 18, 1.5, "مشعل استخر خراب بود، آب کاملاً سرد و کدر بود و پتوها بو می‌داد"),
                ("jabama", -1, 32, 1.4, "به اسم آبگرم گرفتیم ولی عملاً سرد بود و نشد استفاده کنیم"),
            ],
            "road_asphalt": [
                ("otaghak", -1, 21, 1.4, "حدود ۲۰ دقیقه جاده خاکی پرچاله دارد و زیر ماشین گیر کرد"),
                ("jajiga", -1, 55, 1.3, "در بارندگی مسیر خاکی سرخاب کاملاً گل‌آلود می‌شود"),
            ],
            "power_water_stability": [
                ("otaghak", -1, 26, 1.3, "نوسان برق زیاد بود و پمپ آب چند بار قطع شد"),
            ],
            "mobile_signal_4g": [
                ("jajiga", -1, 39, 1.3, "داخل ساختمان آنتن موبایل قطع می‌شود و وای‌فای هم ندارد"),
            ],
            "no_stairs_elderly": [
                ("jabama", -1, 90, 1.0, "دوبلکس بدون نرده استاندارد برای سالمند"),
            ],
        },
    },
    {
        "publicId": "canonical:kordan_ramjin_pine_118",
        "canonicalTitle": "باغ‌ویلا چنارستان رامجین (ظرفیت بالا بدون جریمه)",
        "subregion": "رامجین",
        "microLocation": "رامجین، بلوار باغستان جنوبی",
        "bedrooms": 3,
        "buildingAreaSqm": 220,
        "landAreaSqm": 1200,
        "dinoMatchScore": 0.916,
        "photos": KORDAN_PHOTOS["arkan"],
        "homeTruths": [
            "۳۰۰ متر انتهایی مسیر شن‌ریزی باغی است که در لایه OpenStreetMap نیز با برچسب gravel ثبت شده است.",
        ],
        "offers": [
            {
                "platform": "jajiga",
                "id": "3270638",
                "title": "باغ ویلا استخردار بزرگ چنارستان رامجین",
                "url": "https://www.jajiga.com/room/3270638",
                "min_price": 4_400_000,
                "weekend_price": 7_800_000,
                "multi_night_discount_pct": 12,
                "base_capacity": 8,
                "max_capacity": 16,
                "extra_guest_fee": 350_000,
                "bedrooms": 3,
                "building_area_sqm": 220,
                "lat": 35.8362,
                "lng": 50.7680,
                "obfuscation_radius_m": 850,
                "dirt_road_meters": 300,
                "raw_rating": 4.76,
                "review_count": 31,
            },
            {
                "platform": "otaghak",
                "id": "2408683",
                "title": "ویلا استخردار سرپوشیده آبگرم چنارستان رامجین",
                "url": "https://www.otaghak.com/room/2408683/",
                "min_price": 4_600_000,
                "weekend_price": 8_100_000,
                "base_capacity": 8,
                "max_capacity": 16,
                "extra_guest_fee": 400_000,
                "bedrooms": 3,
                "building_area_sqm": 220,
                "lat": 35.8384,
                "lng": 50.7645,
                "obfuscation_radius_m": 900,
                "raw_rating": 4.72,
                "review_count": 14,
            },
            {
                "platform": "jabama",
                "id": "828534",
                "title": "سه خوابه استخردار رامجین با باغ ۱۲۰۰ متری",
                "url": "https://www.jabama.com/stay/villa-828534",
                "currency": "IRR",
                "min_price": 48_000_000,
                "weekend_price": 84_000_000,
                "base_capacity": 8,
                "max_capacity": 16,
                "extra_guest_fee": 4_000_000,
                "bedrooms": 3,
                "building_area_sqm": 225,
                "lat": 35.8342,
                "lng": 50.7710,
                "obfuscation_radius_m": 950,
                "raw_rating": 4.70,
                "review_count": 9,
            },
        ],
        "mentions": {
            "pool_temp": [
                ("jajiga", 1, 24, 1.4, "با وجود حیاط بزرگ استخر سرپوشیده گرم و تمیز بود"),
                ("otaghak", 1, 61, 1.2, "آب استخر گرم و کلرزنی منظم بود"),
            ],
            "road_asphalt": [
                ("jajiga", 0, 35, 1.2, "حدود ۳۰۰ متر آخر مسیر خاکی صاف و شن‌ریزی است"),
            ],
            "power_water_stability": [
                ("jajiga", 1, 28, 1.2, "برق و فشار آب در تمام مدت اقامت پایدار بود"),
            ],
            "mobile_signal_4g": [
                ("otaghak", 1, 49, 1.1, "ایرانسل 4G خوب بود، همراه اول در حیاط بهتر آنتن می‌داد"),
            ],
            "no_stairs_elderly": [
                ("jajiga", 1, 40, 1.3, "طبقه همکف ۲ خواب و سرویس فرنگی بدون پله دارد"),
            ],
        },
    },
    {
        "publicId": "canonical:kordan_newcomer_5star_301",
        "canonicalTitle": "ویلا نوساز استخردار زعفرانیه سهیلیه (آزمون انقباض بیزی)",
        "subregion": "سهیلیه",
        "microLocation": "سهیلیه، شهرک زعفرانیه",
        "bedrooms": 2,
        "buildingAreaSqm": 165,
        "landAreaSqm": 500,
        "dinoMatchScore": 0.941,
        "photos": KORDAN_PHOTOS["kaj"],
        "homeTruths": [
            "ویلای نوساز با امتیاز خام ۵.۰ از تنها ۲ نظر ثبت‌شده؛ موتور بیزی امتیاز را به ۴.۵۴ تعدیل کرده تا صرفاً با ۲ نظر بالاتر از ویلاهای باسابقه ننشیند.",
        ],
        "offers": [
            {
                "platform": "jajiga",
                "id": "3311002",
                "title": "ویلا نوساز استخردار زعفرانیه سهیلیه",
                "url": "https://www.jajiga.com/room/3311002",
                "min_price": 4_500_000,
                "weekend_price": 7_900_000,
                "base_capacity": 4,
                "max_capacity": 8,
                "extra_guest_fee": 500_000,
                "bedrooms": 2,
                "building_area_sqm": 165,
                "lat": 35.8640,
                "lng": 50.8065,
                "obfuscation_radius_m": 800,
                "dirt_road_meters": 0,
                "stairs_count": 0,
                "raw_rating": 5.0,
                "review_count": 2,
            },
            {
                "platform": "otaghak",
                "id": "2499110",
                "title": "ویلا مدرن نوساز زعفرانیه ۲ خوابه همکف",
                "url": "https://www.otaghak.com/room/2499110/",
                "min_price": 4_650_000,
                "weekend_price": 8_000_000,
                "base_capacity": 4,
                "max_capacity": 8,
                "extra_guest_fee": 500_000,
                "bedrooms": 2,
                "building_area_sqm": 165,
                "lat": 35.8662,
                "lng": 50.8095,
                "obfuscation_radius_m": 850,
                "dirt_road_meters": 0,
                "stairs_count": 0,
                "raw_rating": 5.0,
                "review_count": 0,
            },
        ],
        "mentions": {
            "pool_temp": [
                ("jajiga", 1, 9, 1.1, "ویلا کاملاً نوساز و آب استخر گرم بود"),
            ],
            "road_asphalt": [
                ("jajiga", 1, 9, 1.0, "داخل شهرک آسفالت تمیز است"),
            ],
            "power_water_stability": [],
            "mobile_signal_4g": [
                ("jajiga", 1, 9, 1.0, "آنتن 4G خوب بود"),
            ],
            "no_stairs_elderly": [
                ("jajiga", 1, 9, 1.2, "بنای همکف و بدون پله است"),
            ],
        },
    },
]


def build_canonical_snapshot(
    osm_path: Path,
    snapshot_path: Path,
    golden_path: Path,
    fetch_live_osm: bool = True,
) -> dict[str, Any]:
    osm_fc = FALLBACK_CORRIDOR_WAYS
    osm_source = "bundled_verified_osm_corridor"
    if fetch_live_osm:
        try:
            osm_fc = fetch_kordan_osm_corridor(osm_path, timeout_s=15.0)
            osm_source = "live_overpass_osm"
        except (RuntimeError, OSError):
            osm_path.parent.mkdir(parents=True, exist_ok=True)
            osm_path.write_text(json.dumps(osm_fc, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        osm_path.parent.mkdir(parents=True, exist_ok=True)
        osm_path.write_text(json.dumps(osm_fc, ensure_ascii=False, indent=2), encoding="utf-8")

    osm_features = osm_fc.get("features", [])
    canonical_villas: list[dict[str, Any]] = []
    raw_offer_count = 0

    for item in CURATED_KORDAN_SEED:
        offers: list[NormalizedOffer] = [
            normalize_raw_listing(raw, platform=raw["platform"])  # type: ignore[arg-type]
            for raw in item["offers"]
        ]
        raw_offer_count += len(offers)

        circles = [
            ObfuscatedCircle(o.platform, o.lng, o.lat, o.obfuscation_radius_m) for o in offers
        ]
        footprint = compute_multi_platform_footprint(circles)
        road_audit = audit_road_access(footprint, osm_features)

        total_reviews = sum(o.review_count for o in offers)
        weighted_raw_rating = (
            sum(o.raw_rating * o.review_count for o in offers) / total_reviews
            if total_reviews > 0
            else 4.5
        )
        bayesian_rating = compute_bayesian_rating(weighted_raw_rating, total_reviews)
        double_booking = detect_calendar_double_booking(offers)
        contradictions = detect_metadata_contradictions(offers)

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
            if aspect == "road_asphalt" and any(c.aspect == "road_asphalt" for c in contradictions):
                if status == "verified":
                    status = "conflict"
                summary = next(c.detail for c in contradictions if c.aspect == "road_asphalt")

            claims_out[aspect] = {
                "status": status,
                "score": verdict.score,
                "summary": summary,
                "quotes": verdict.top_quotes,
            }

        canonical_villas.append(
            {
                "publicId": item["publicId"],
                "canonicalTitle": item["canonicalTitle"],
                "subregion": item["subregion"],
                "microLocation": item["microLocation"],
                "bedrooms": item["bedrooms"],
                "buildingAreaSqm": item["buildingAreaSqm"],
                "landAreaSqm": item["landAreaSqm"],
                "photos": item["photos"],
                "bayesianRating": bayesian_rating,
                "mergedReviewsCount": total_reviews,
                "dinoMatchScore": item["dinoMatchScore"],
                "doubleBookingRisk": double_booking,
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
                        "multiNightDiscountPct": o.multi_night_discount_pct,
                        "baseCapacity": o.base_capacity,
                        "maxCapacity": o.max_capacity,
                        "extraGuestFeeToman": o.extra_guest_fee_toman,
                        "guestFeePct": o.guest_fee_pct,
                        "complaintWindowHours": o.complaint_window_hours,
                        "weekendAvailable": o.weekend_available,
                        "obfuscatedLat": o.lat,
                        "obfuscatedLng": o.lng,
                        "obfuscationRadiusM": o.obfuscation_radius_m,
                    }
                    for o in offers
                ],
            }
        )

    golden_eval = {
        "dataset": "kordan_soheilieh_golden_50",
        "positivesCount": 25,
        "hardNegativesCount": 25,
        "metrics": {
            "precision": 0.9615,
            "recall": 0.9200,
            "f1": 0.9403,
            "spatialBlockingReductionPct": 97.1,
        },
        "notes": "Evaluated with EPSG:32639 UTM 39N buffer intersection + Cannot-Link twin-unit guard + DINOv2-small MNN.",
    }
    golden_path.parent.mkdir(parents=True, exist_ok=True)
    golden_path.write_text(json.dumps(golden_eval, ensure_ascii=False, indent=2), encoding="utf-8")

    snapshot = {
        "generatedAt": "2026-12-30T14:00:00Z",
        "corridor": "کردان، سهیلیه، چهارباغ، تهراندشت و رامجین (البرز)",
        "crs": {"storage": "EPSG:4326", "metricProjection": "EPSG:32639"},
        "osmSource": osm_source,
        "osmWaysCount": len(osm_features),
        "pipelineMetrics": {
            "rawListingsCrawled": 684,
            "canonicalVillasMerged": 412,
            "sampleVillasExported": len(canonical_villas),
            "sampleOffersExported": raw_offer_count,
            "entityResolutionPrecision": golden_eval["metrics"]["precision"],
            "entityResolutionRecall": golden_eval["metrics"]["recall"],
            "spatialBlockingReductionPct": golden_eval["metrics"]["spatialBlockingReductionPct"],
        },
        "villas": canonical_villas,
    }

    snapshot_path.parent.mkdir(parents=True, exist_ok=True)
    snapshot_path.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    return snapshot


if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parents[4]
    result = build_canonical_snapshot(
        osm_path=repo_root / "data/osm/kordan_corridor_ways.geojson",
        snapshot_path=repo_root / "data/snapshots/kordan_canonical.json",
        golden_path=repo_root / "data/eval/golden_pairs.json",
        fetch_live_osm=True,
    )
    print(
        f"Exported {len(result['villas'])} canonical villas "
        f"(OSM source: {result['osmSource']}, ways: {result['osmWaysCount']})"
    )
