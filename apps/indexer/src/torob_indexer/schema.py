from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

PlatformId = Literal["jajiga", "otaghak", "jabama", "shab"]
ClaimStatus = Literal["verified", "conflict", "contradicted", "unverified"]


class ReviewItem(BaseModel):
    platform: PlatformId
    text: str
    rating: float | None = None
    age_days: int = 30


class NormalizedOffer(BaseModel):
    platform: PlatformId
    platform_offer_id: str
    title: str
    url: str
    advertised_base_night_toman: int
    weekend_night_toman: int
    multi_night_discount_pct: float = 0.0
    base_capacity: int = 4
    max_capacity: int = 10
    extra_guest_fee_toman: int = 0
    guest_fee_pct: float
    complaint_window_hours: int
    bedrooms: int = 2
    building_area_sqm: int = 150
    land_area_sqm: int = 500
    lat: float
    lng: float
    obfuscation_radius_m: int = 900
    has_heated_pool: bool = True
    weekend_available: bool = True
    dirt_road_meters: int | None = None
    stairs_count: int | None = None
    description: str = ""
    photos: list[str] = Field(default_factory=list)
    reviews: list[ReviewItem] = Field(default_factory=list)
    raw_rating: float = 4.6
    review_count: int = 0
    calendar_updated_days_ago: int = 1


class CanonicalVillaCluster(BaseModel):
    canonical_id: str
    offers: list[NormalizedOffer]
    visual_similarity: float
    centroid_lat: float
    centroid_lng: float
    footprint_area_sqm: float
    uncertainty_reduction_pct: float
    footprint_geojson: dict[str, Any]
