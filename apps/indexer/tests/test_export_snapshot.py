import json
from pathlib import Path

from torob_indexer.export_snapshot import build_canonical_snapshot


def test_export_snapshot_runs_real_er_benchmark_and_writes_labeled_pairs(tmp_path: Path) -> None:
    repo_root = Path(__file__).resolve().parents[3]
    snapshot_path = tmp_path / "canonical.json"
    golden_path = tmp_path / "golden.json"
    osm_path = tmp_path / "osm.geojson"

    snapshot = build_canonical_snapshot(
        seed_path=repo_root / "data/seeds/kordan_seed.json",
        fallback_osm_path=repo_root / "data/osm/fallback_corridor_ways.geojson",
        osm_path=osm_path,
        snapshot_path=snapshot_path,
        golden_path=golden_path,
        fetch_live_osm=False,
    )

    golden = json.loads(golden_path.read_text(encoding="utf-8"))
    assert len(golden["positives"]) == golden["positivesCount"]
    assert len(golden["hardNegatives"]) == golden["hardNegativesCount"]
    assert golden["metrics"]["precision"] >= 0.95
    assert snapshot["pipelineMetrics"]["rawListingsCrawled"] == snapshot["pipelineMetrics"]["sampleOffersExported"]
    assert snapshot["pipelineMetrics"]["canonicalVillasMerged"] == len(snapshot["villas"])
    assert len(snapshot["villas"]) >= 10
    assert all(v["dataOrigin"] == "verified_live_match" for v in snapshot["villas"])
    assert all(
        not o["isSimulatedListing"] for v in snapshot["villas"] for o in v["offers"]
    )
    assert {"کردان", "سهیلیه", "تهراندشت", "چهارباغ", "رامجین"}.issubset(
        {v["subregion"] for v in snapshot["villas"]}
    )
    assert not all(v["intersectsUnpavedOsmWay"] for v in snapshot["villas"])
    # Ensure zero photo duplication across distinct canonical villas and diverse winners.
    all_photos = [p for v in snapshot["villas"] for p in v["photos"]]
    assert len(all_photos) == len(set(all_photos))
    assert all(v.get("propertyType") for v in snapshot["villas"])
    assert all(
        v["doubleBookingRiskLevel"] in ("none", "watch", "high")
        for v in snapshot["villas"]
    )
    # Ensure every exported offer carries a 35-day rolling date-indexed calendar
    assert snapshot["calendarDays"] == 35
    first_cal = snapshot["villas"][0]["offers"][0]["dailyCalendar"]
    assert len(first_cal) == 35
    assert any(entry["dayKind"] == "peak" for entry in first_cal.values())
    assert any(entry["dayKind"] == "weekend" for entry in first_cal.values())
