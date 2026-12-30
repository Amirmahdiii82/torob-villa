from torob_indexer.spatial_geometry import (
    ObfuscatedCircle,
    audit_road_access,
    compute_multi_platform_footprint,
    project_to_utm39n,
)


def test_utm39n_projection_returns_metric_coordinates_for_kordan() -> None:
    x, y = project_to_utm39n(lng=50.8202, lat=35.9380)
    # Alborz / Kordan lies in UTM Zone 39N around easting ~483km, northing ~3977km.
    assert 470_000 < x < 500_000
    assert 3_960_000 < y < 3_995_000


def test_multi_circle_intersection_narrows_geo_obfuscation() -> None:
    # Four platforms report slightly shifted centers around the same Soheilieh villa.
    circles = [
        ObfuscatedCircle(platform="jajiga", lng=50.8180, lat=35.8740, radius_m=850),
        ObfuscatedCircle(platform="otaghak", lng=50.8240, lat=35.8765, radius_m=950),
        ObfuscatedCircle(platform="shab", lng=50.8145, lat=35.8780, radius_m=800),
        ObfuscatedCircle(platform="jabama", lng=50.8225, lat=35.8710, radius_m=1050),
    ]

    result = compute_multi_platform_footprint(circles)

    assert result.is_disjoint is False
    assert result.uncertainty_reduction_pct > 50.0
    assert result.footprint_area_sqm > 10_000
    assert result.footprint_geojson["type"] in ("Polygon", "MultiPolygon")
    assert 50.810 < result.centroid_lng < 50.830
    assert 35.868 < result.centroid_lat < 35.882


def test_disjoint_circles_in_different_villages_reject_spatial_merge() -> None:
    circles = [
        ObfuscatedCircle(platform="jajiga", lng=50.8202, lat=35.9380, radius_m=800),  # Kordan
        ObfuscatedCircle(platform="jabama", lng=50.7300, lat=35.8965, radius_m=900),  # Sorkhab
    ]

    result = compute_multi_platform_footprint(circles)

    assert result.is_disjoint is True
    assert result.footprint_area_sqm == 0.0


def test_road_access_audit_detects_unpaved_track_intersection() -> None:
    circles = [
        ObfuscatedCircle(platform="shab", lng=50.7300, lat=35.8965, radius_m=600),
    ]
    footprint = compute_multi_platform_footprint(circles)
    osm_ways = [
        {
            "type": "Feature",
            "properties": {"highway": "motorway", "surface": "asphalt", "name": "آزادراه کرج-قزوین"},
            "geometry": {"type": "LineString", "coordinates": [[50.70, 35.915], [50.88, 35.905]]},
        },
        {
            "type": "Feature",
            "properties": {"highway": "track", "surface": "unpaved", "name": "فرعی سرخاب"},
            "geometry": {"type": "LineString", "coordinates": [[50.727, 35.895], [50.733, 35.898]]},
        },
    ]

    audit = audit_road_access(footprint, osm_ways)

    assert audit.intersects_unpaved_way is True
    assert audit.distance_to_freeway_m > 1000
    assert audit.distance_to_freeway_m < 3500


def test_road_access_audit_ignores_distant_peripheral_track_when_centroid_is_on_paved_road() -> None:
    circles = [
        ObfuscatedCircle(platform="jajiga", lng=50.8202, lat=35.9380, radius_m=800),
    ]
    footprint = compute_multi_platform_footprint(circles)
    osm_ways = [
        {
            "type": "Feature",
            "properties": {"highway": "residential", "surface": "asphalt", "name": "خیابان ولیعصر"},
            "geometry": {"type": "LineString", "coordinates": [[50.818, 35.938], [50.822, 35.938]]},
        },
        {
            "type": "Feature",
            "properties": {"highway": "track", "surface": "unpaved", "name": "کوچه باغ فرعی"},
            "geometry": {"type": "LineString", "coordinates": [[50.814, 35.943], [50.816, 35.944]]},
        },
    ]

    audit = audit_road_access(footprint, osm_ways)

    assert audit.intersects_unpaved_way is False
