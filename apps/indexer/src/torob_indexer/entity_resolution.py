from __future__ import annotations

import re

import numpy as np
from shapely import STRtree

from torob_indexer.normalize import normalize_persian_text
from torob_indexer.schema import CanonicalVillaCluster, NormalizedOffer
from torob_indexer.spatial_geometry import (
    ObfuscatedCircle,
    buffer_circle_utm,
    compute_multi_platform_footprint,
)

# Extracts unit/phase discriminators like "رام 1", "رام-2", "واحد 2", "تیپ A", "تیپ ب".
_UNIT_TOKEN_RE = re.compile(
    r"(واحد|تیپ|فاز|رام|دورهمی|کد|پلاک|بلوک)[\s\-\u200c]*([0-9]+|[A-Za-z]|[ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی])(?=\s|$|-)"
)
_FLOOR_TOKENS = ("همکف", "طبقه اول", "طبقه دوم", "طبقه سوم")


def _extract_unit_markers(title: str) -> dict[str, str]:
    norm = normalize_persian_text(title)
    markers: dict[str, str] = {}
    for kind, code in _UNIT_TOKEN_RE.findall(norm):
        markers[kind] = code.lower()
    return markers


def _extract_floor_marker(title: str) -> str | None:
    norm = normalize_persian_text(title)
    for token in _FLOOR_TOKENS:
        if token in norm:
            return token
    return None


def cannot_link(a: NormalizedOffer, b: NormalizedOffer) -> bool:
    if a.platform == b.platform:
        return True

    markers_a = _extract_unit_markers(a.title)
    markers_b = _extract_unit_markers(b.title)
    for kind in markers_a.keys() & markers_b.keys():
        if markers_a[kind] != markers_b[kind]:
            return True

    floor_a, floor_b = _extract_floor_marker(a.title), _extract_floor_marker(b.title)
    if floor_a and floor_b and floor_a != floor_b:
        return True

    if abs(a.bedrooms - b.bedrooms) > 1:
        return True

    area_ratio = min(a.building_area_sqm, b.building_area_sqm) / max(
        a.building_area_sqm, b.building_area_sqm, 1
    )
    return area_ratio < 0.55


def gallery_mutual_similarity(emb_a: np.ndarray, emb_b: np.ndarray) -> tuple[float, int]:
    """Computes Many-to-Many Mutual Nearest Neighbor cosine similarity across two photo galleries."""
    if emb_a.size == 0 or emb_b.size == 0:
        return 0.0, 0

    norm_a = emb_a / np.clip(np.linalg.norm(emb_a, axis=1, keepdims=True), 1e-8, None)
    norm_b = emb_b / np.clip(np.linalg.norm(emb_b, axis=1, keepdims=True), 1e-8, None)
    sim_matrix = norm_a @ norm_b.T

    best_b_for_a = np.argmax(sim_matrix, axis=1)
    best_a_for_b = np.argmax(sim_matrix, axis=0)

    mutual_scores = [
        float(sim_matrix[i, j])
        for i, j in enumerate(best_b_for_a)
        if best_a_for_b[j] == i
    ]
    if not mutual_scores:
        return 0.0, 0

    strong_matches = [s for s in mutual_scores if s >= 0.85]
    top_mean = float(np.mean(sorted(mutual_scores, reverse=True)[:2]))
    return top_mean, len(strong_matches)


class _ConstrainedUnionFind:
    """Disjoint-set that forbids same-platform merges and empty multi-circle intersections."""

    def __init__(self, offers: list[NormalizedOffer], buffers: list[object]) -> None:
        self.parent = list(range(len(offers)))
        self.platforms: list[set[str]] = [{o.platform} for o in offers]
        self.footprints: list[object] = list(buffers)

    def find(self, idx: int) -> int:
        while self.parent[idx] != idx:
            self.parent[idx] = self.parent[self.parent[idx]]
            idx = self.parent[idx]
        return idx

    def try_union(self, i: int, j: int) -> bool:
        ri, rj = self.find(i), self.find(j)
        if ri == rj:
            return False
        if self.platforms[ri] & self.platforms[rj]:
            return False
        merged_footprint = self.footprints[ri].intersection(self.footprints[rj])  # type: ignore[attr-defined]
        if merged_footprint.is_empty or merged_footprint.area <= 1.0:
            return False
        self.parent[rj] = ri
        self.platforms[ri] |= self.platforms[rj]
        self.footprints[ri] = merged_footprint
        return True


def cluster_canonical_villas(
    offers: list[NormalizedOffer],
    embeddings: dict[str, np.ndarray],
    similarity_threshold: float = 0.88,
) -> list[CanonicalVillaCluster]:
    if not offers:
        return []

    circles = [
        ObfuscatedCircle(o.platform, o.lng, o.lat, o.obfuscation_radius_m) for o in offers
    ]
    buffers = [buffer_circle_utm(c, quad_segs=32) for c in circles]
    spatial_tree = STRtree(buffers)

    candidate_edges: list[tuple[float, int, int]] = []
    for i, buf_i in enumerate(buffers):
        for j in spatial_tree.query(buf_i, predicate="intersects"):
            j_int = int(j)
            if j_int <= i:
                continue
            if cannot_link(offers[i], offers[j_int]):
                continue

            # Guard: require meaningful geometric overlap (>= 10% of smaller circle).
            overlap = buf_i.intersection(buffers[j_int]).area
            min_area = min(buf_i.area, buffers[j_int].area)
            if overlap / max(min_area, 1.0) < 0.10:
                continue

            emb_a = embeddings.get(offers[i].platform_offer_id)
            emb_b = embeddings.get(offers[j_int].platform_offer_id)
            if emb_a is None or emb_b is None:
                continue

            mean_sim, strong_count = gallery_mutual_similarity(emb_a, emb_b)
            if mean_sim >= similarity_threshold and strong_count >= 2:
                candidate_edges.append((mean_sim, i, j_int))

    uf = _ConstrainedUnionFind(offers, buffers)
    cluster_sims: dict[int, list[float]] = {}
    for sim, i, j in sorted(candidate_edges, reverse=True):
        if uf.try_union(i, j):
            root = uf.find(i)
            cluster_sims.setdefault(root, []).append(sim)

    grouped: dict[int, list[int]] = {}
    for idx in range(len(offers)):
        grouped.setdefault(uf.find(idx), []).append(idx)

    clusters: list[CanonicalVillaCluster] = []
    for serial, (root, member_indices) in enumerate(grouped.items(), start=1):
        member_offers = [offers[k] for k in member_indices]
        member_circles = [circles[k] for k in member_indices]
        footprint = compute_multi_platform_footprint(member_circles)

        sims = cluster_sims.get(root, [1.0])
        clusters.append(
            CanonicalVillaCluster(
                canonical_id=f"canonical:kordan_{serial:03d}",
                offers=member_offers,
                visual_similarity=round(float(np.mean(sims)), 3),
                centroid_lat=footprint.centroid_lat,
                centroid_lng=footprint.centroid_lng,
                footprint_area_sqm=footprint.footprint_area_sqm,
                uncertainty_reduction_pct=footprint.uncertainty_reduction_pct,
                footprint_geojson=footprint.footprint_geojson,
            )
        )

    return clusters


def evaluate_pairs(
    predicted_pairs: set[frozenset[str]],
    golden_positives: set[frozenset[str]],
    golden_negatives: set[frozenset[str]],
) -> dict[str, float]:
    tp = len(predicted_pairs & golden_positives)
    fp = len(predicted_pairs & golden_negatives)
    fn = len(golden_positives - predicted_pairs)

    precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "tp": float(tp),
        "fp": float(fp),
        "fn": float(fn),
    }
