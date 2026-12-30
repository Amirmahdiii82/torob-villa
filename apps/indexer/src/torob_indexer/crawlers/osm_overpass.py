from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx

# Savojbolagh / Kordan / Chaharbagh / Soheilieh / Tehrandasht corridor (WGS84).
KORDAN_BBOX = (35.80, 50.69, 36.00, 50.91)  # (south, west, north, east)

OVERPASS_QUERY = """
[out:json][timeout:25];
(
  way["highway"~"motorway|trunk|primary|secondary|tertiary|unclassified|track"](35.80,50.69,36.00,50.91);
  way["surface"~"unpaved|gravel|dirt"](35.80,50.69,36.00,50.91);
  way["waterway"="river"](35.80,50.69,36.00,50.91);
);
out body geom;
""".strip()


def overpass_to_geojson(payload: dict[str, Any]) -> dict[str, Any]:
    features: list[dict[str, Any]] = []
    for elem in payload.get("elements", []):
        if elem.get("type") != "way":
            continue
        geom = elem.get("geometry") or []
        if len(geom) < 2:
            continue
        tags = elem.get("tags") or {}
        coords = [[round(pt["lon"], 6), round(pt["lat"], 6)] for pt in geom]
        features.append(
            {
                "type": "Feature",
                "id": f"osm/way/{elem['id']}",
                "properties": {
                    "osmId": elem["id"],
                    "name": tags.get("name:fa") or tags.get("name") or "",
                    "highway": tags.get("highway"),
                    "surface": tags.get("surface"),
                    "waterway": tags.get("waterway"),
                },
                "geometry": {"type": "LineString", "coordinates": coords},
            }
        )
    return {"type": "FeatureCollection", "features": features}


def fetch_kordan_osm_corridor(output_path: Path, timeout_s: float = 25.0) -> dict[str, Any]:
    endpoints = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
    ]
    last_err: Exception | None = None
    for endpoint in endpoints:
        try:
            with httpx.Client(timeout=timeout_s, headers={"User-Agent": "TorobVillaIndexer/0.1"}) as client:
                resp = client.post(endpoint, data={"data": OVERPASS_QUERY})
                resp.raise_for_status()
                fc = overpass_to_geojson(resp.json())
                if fc["features"]:
                    output_path.parent.mkdir(parents=True, exist_ok=True)
                    output_path.write_text(json.dumps(fc, ensure_ascii=False), encoding="utf-8")
                    return fc
        except (httpx.HTTPError, ValueError) as err:
            last_err = err
    raise RuntimeError(f"Failed to fetch OSM Overpass corridor: {last_err}")
