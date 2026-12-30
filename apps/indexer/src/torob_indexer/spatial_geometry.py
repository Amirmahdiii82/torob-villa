from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
from pyproj import Transformer
from shapely import STRtree, intersection_all
from shapely import transform as shapely_transform
from shapely.geometry import Point, Polygon, mapping, shape
from shapely.geometry.polygon import orient

# Alborz / Kordan corridor falls cleanly inside WGS 84 / UTM Zone 39N.
_TO_UTM39N = Transformer.from_crs("EPSG:4326", "EPSG:32639", always_xy=True)
_TO_WGS84 = Transformer.from_crs("EPSG:32639", "EPSG:4326", always_xy=True)

UNPAVED_HIGHWAYS = frozenset({"track", "path"})
UNPAVED_SURFACES = frozenset(
    {"unpaved", "dirt", "gravel", "fine_gravel", "ground", "earth", "sand", "mud"}
)
PAVED_HIGHWAYS = frozenset(
    {
        "motorway",
        "motorway_link",
        "trunk",
        "trunk_link",
        "primary",
        "primary_link",
        "secondary",
        "secondary_link",
        "tertiary",
        "tertiary_link",
        "residential",
        "unclassified",
    }
)
FREEWAY_HIGHWAYS = frozenset({"motorway", "motorway_link", "trunk"})
ACCESS_CORE_RADIUS_M = 120.0


@dataclass(frozen=True)
class ObfuscatedCircle:
    platform: str
    lng: float
    lat: float
    radius_m: float


@dataclass(frozen=True)
class SpatialIntersectionResult:
    is_disjoint: bool
    centroid_lng: float
    centroid_lat: float
    footprint_area_sqm: float
    uncertainty_reduction_pct: float
    footprint_geojson: dict[str, Any]


@dataclass(frozen=True)
class OsmRoadAudit:
    intersects_unpaved_way: bool
    distance_to_freeway_m: int
    nearest_way_name: str | None


def _reproject(geom: Any, transformer: Transformer) -> Any:
    def _transform_coords(coords: np.ndarray) -> np.ndarray:
        xs, ys = transformer.transform(coords[:, 0], coords[:, 1])
        return np.column_stack([xs, ys])

    return shapely_transform(geom, _transform_coords)


def project_to_utm39n(lng: float, lat: float) -> tuple[float, float]:
    x, y = _TO_UTM39N.transform(lng, lat)
    return float(x), float(y)


def buffer_circle_utm(circle: ObfuscatedCircle, quad_segs: int = 32) -> Polygon:
    x, y = project_to_utm39n(circle.lng, circle.lat)
    return Point(x, y).buffer(circle.radius_m, quad_segs=quad_segs)


def compute_multi_platform_footprint(
    circles: list[ObfuscatedCircle],
) -> SpatialIntersectionResult:
    if not circles:
        raise ValueError("At least one obfuscated circle is required")

    buffers = [buffer_circle_utm(c) for c in circles]
    min_single_area = min(b.area for b in buffers)
    inter = buffers[0] if len(buffers) == 1 else intersection_all(buffers)

    if inter.is_empty or inter.area <= 1.0:
        return SpatialIntersectionResult(
            is_disjoint=True,
            centroid_lng=circles[0].lng,
            centroid_lat=circles[0].lat,
            footprint_area_sqm=0.0,
            uncertainty_reduction_pct=0.0,
            footprint_geojson={"type": "GeometryCollection", "geometries": []},
        )

    centroid_utm = inter.centroid
    c_lng, c_lat = _TO_WGS84.transform(centroid_utm.x, centroid_utm.y)
    wgs_geom = _reproject(inter, _TO_WGS84)
    if isinstance(wgs_geom, Polygon):
        wgs_geom = orient(wgs_geom, sign=1.0)

    reduction = max(0.0, (1.0 - inter.area / min_single_area) * 100.0)
    return SpatialIntersectionResult(
        is_disjoint=False,
        centroid_lng=round(float(c_lng), 6),
        centroid_lat=round(float(c_lat), 6),
        footprint_area_sqm=round(float(inter.area), 1),
        uncertainty_reduction_pct=round(reduction, 1),
        footprint_geojson=mapping(wgs_geom),
    )


def audit_road_access(
    footprint: SpatialIntersectionResult,
    osm_features: list[dict[str, Any]],
) -> OsmRoadAudit:
    if footprint.is_disjoint or not osm_features:
        return OsmRoadAudit(
            intersects_unpaved_way=False,
            distance_to_freeway_m=9999,
            nearest_way_name=None,
        )

    foot_wgs = shape(footprint.footprint_geojson)
    foot_utm = _reproject(foot_wgs, _TO_UTM39N)
    centroid_utm = foot_utm.centroid

    unpaved_geoms = []
    paved_geoms = []
    freeway_geoms = []
    names_by_geom: list[tuple[Any, str | None]] = []

    for feat in osm_features:
        props = feat.get("properties") or {}
        geom_raw = feat.get("geometry")
        if not geom_raw:
            continue
        geom_utm = _reproject(shape(geom_raw), _TO_UTM39N)
        highway = str(props.get("highway") or "").lower()
        surface = str(props.get("surface") or "").lower()

        if highway in UNPAVED_HIGHWAYS or surface in UNPAVED_SURFACES:
            unpaved_geoms.append(geom_utm)
        elif highway in PAVED_HIGHWAYS:
            paved_geoms.append(geom_utm)
        if highway in FREEWAY_HIGHWAYS:
            freeway_geoms.append(geom_utm)
        names_by_geom.append((geom_utm, props.get("name")))

    intersects_unpaved = False
    if unpaved_geoms:
        core_utm = centroid_utm.buffer(ACCESS_CORE_RADIUS_M).intersection(foot_utm)
        tree = STRtree(unpaved_geoms)
        hits = tree.query(core_utm, predicate="intersects")
        if len(hits) > 0:
            nearest_unpaved_m = min(centroid_utm.distance(unpaved_geoms[int(i)]) for i in hits)
            nearest_paved_m = (
                min(centroid_utm.distance(g) for g in paved_geoms) if paved_geoms else float("inf")
            )
            intersects_unpaved = nearest_unpaved_m < nearest_paved_m

    freeway_dist = 9999
    if freeway_geoms:
        freeway_dist = round(min(centroid_utm.distance(g) for g in freeway_geoms))

    nearest_name: str | None = None
    if names_by_geom:
        nearest_geom, nearest_name = min(names_by_geom, key=lambda item: centroid_utm.distance(item[0]))
        _ = nearest_geom

    return OsmRoadAudit(
        intersects_unpaved_way=intersects_unpaved,
        distance_to_freeway_m=freeway_dist,
        nearest_way_name=nearest_name,
    )
