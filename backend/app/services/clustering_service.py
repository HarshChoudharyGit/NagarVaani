import math
import re
from typing import List, Dict, Any, Optional, Tuple

def haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great circle distance in meters between two coordinates."""
    R = 6371000  # Radius of Earth in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = math.sin(delta_phi / 2.0) ** 2 + \
        math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c

def text_token_similarity(text1: str, text2: str) -> float:
    """Compute token Jaccard & character n-gram overlap between two complaint texts."""
    if not text1 or not text2:
        return 0.0

    # Tokenize words of 3+ letters
    words1 = set(re.findall(r'\b[a-zA-Z0-9]{3,}\b', text1.lower()))
    words2 = set(re.findall(r'\b[a-zA-Z0-9]{3,}\b', text2.lower()))

    if not words1 or not words2:
        return 0.0

    intersection = words1.intersection(words2)
    union = words1.union(words2)
    word_sim = len(intersection) / len(union)

    # 3-gram character shingles for typo tolerance
    shingles1 = set([text1[i:i+3].lower() for i in range(len(text1) - 2)])
    shingles2 = set([text2[i:i+3].lower() for i in range(len(text2) - 2)])
    shingle_sim = len(shingles1.intersection(shingles2)) / max(1, len(shingles1.union(shingles2)))

    return (word_sim * 0.6) + (shingle_sim * 0.4)

class ClusteringService:
    def calculate_similarity(
        self,
        c1: Dict[str, Any],
        c2: Dict[str, Any]
    ) -> Tuple[float, List[str]]:
        """
        Calculate multi-dimensional similarity between two complaints:
        1. Category match
        2. Geospatial distance (if GPS available)
        3. Landmark token overlap
        4. Text description similarity
        """
        reasons = []
        score = 0.0

        # Category factor
        cat1 = (c1.get("category") or "").strip().lower()
        cat2 = (c2.get("category") or "").strip().lower()

        if cat1 == cat2 and cat1 != "":
            score += 0.35
            reasons.append(f"Identical category ({c1.get('category')})")
        else:
            # Different categories: heavily reduce duplicate likelihood
            return 0.1, ["Different civic categories"]

        # Landmark comparison
        lm1 = (c1.get("landmark") or "").strip().lower()
        lm2 = (c2.get("landmark") or "").strip().lower()
        if lm1 and lm2:
            lm_sim = text_token_similarity(lm1, lm2)
            if lm_sim > 0.4 or lm1 in lm2 or lm2 in lm1:
                score += 0.30
                reasons.append(f"Matching landmark proximity ('{c1.get('landmark')}')")

        # Geospatial distance
        lat1, lng1 = c1.get("latitude"), c1.get("longitude")
        lat2, lng2 = c2.get("latitude"), c2.get("longitude")

        if lat1 is not None and lng1 is not None and lat2 is not None and lng2 is not None:
            dist_m = haversine_distance_meters(lat1, lng1, lat2, lng2)
            if dist_m <= 150:
                score += 0.35
                reasons.append(f"Immediate vicinity ({int(dist_m)} meters apart)")
            elif dist_m <= 400:
                score += 0.20
                reasons.append(f"Same neighbourhood corridor ({int(dist_m)} meters)")
            elif dist_m > 1200:
                score -= 0.30  # Too far to be the exact same physical issue

        # Description semantic similarity
        desc1 = c1.get("description") or c1.get("original_transcript") or ""
        desc2 = c2.get("description") or c2.get("original_transcript") or ""
        desc_sim = text_token_similarity(desc1, desc2)
        if desc_sim > 0.25:
            score += min(0.20, desc_sim * 0.35)
            reasons.append("Corroborating problem description")

        final_score = max(0.0, min(1.0, score))
        return final_score, reasons

    def find_duplicate_clusters(self, complaints: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Group complaints into issue clusters without auto-merging unrelated items.
        Returns clusters with citizen report counts and flagged potential duplicates for human review.
        """
        if not complaints:
            return {"clusters": [], "potential_duplicate_pairs": [], "total_clusters": 0}

        # Adjacency list for graph components
        n = len(complaints)
        potential_pairs = []
        parent = list(range(n))

        def find(i):
            if parent[i] == i:
                return i
            parent[i] = find(parent[i])
            return parent[i]

        def union(i, j):
            root_i = find(i)
            root_j = find(j)
            if root_i != root_j:
                parent[root_j] = root_i

        for i in range(n):
            for j in range(i + 1, n):
                sim_score, reasons = self.calculate_similarity(complaints[i], complaints[j])
                if sim_score >= 0.65:
                    potential_pairs.append({
                        "complaint_a": complaints[i].get("reference_id"),
                        "complaint_b": complaints[j].get("reference_id"),
                        "similarity_score": round(sim_score, 2),
                        "reasons": reasons,
                        "category": complaints[i].get("category"),
                        "landmark": complaints[i].get("landmark") or complaints[j].get("landmark")
                    })
                    union(i, j)

        # Build clusters
        cluster_groups: Dict[int, List[Dict[str, Any]]] = {}
        for i in range(n):
            root = find(i)
            cluster_groups.setdefault(root, []).append(complaints[i])

        clusters = []
        cluster_idx = 1
        for root_id, group in cluster_groups.items():
            primary = group[0]
            # Average coordinates if available
            valid_lats = [c.get("latitude") for c in group if c.get("latitude") is not None]
            valid_lngs = [c.get("longitude") for c in group if c.get("longitude") is not None]

            avg_lat = sum(valid_lats) / len(valid_lats) if valid_lats else 25.4484
            avg_lng = sum(valid_lngs) / len(valid_lngs) if valid_lngs else 81.8340

            clusters.append({
                "cluster_id": f"CLUST-PRY-{cluster_idx:02d}",
                "category": primary.get("category"),
                "title": f"{primary.get('category')} cluster ({primary.get('landmark') or primary.get('area') or 'Civil Lines'})",
                "landmark": primary.get("landmark"),
                "area": primary.get("area") or "Civil Lines",
                "latitude": round(avg_lat, 5),
                "longitude": round(avg_lng, 5),
                "citizen_reports_count": len(group),
                "complaints": [
                    {
                        "id": c.get("id"),
                        "reference_id": c.get("reference_id"),
                        "description": c.get("description"),
                        "status": c.get("status"),
                        "created_at": c.get("created_at")
                    }
                    for c in group
                ],
                "is_corroborated": len(group) > 1
            })
            cluster_idx += 1

        # Sort clusters by highest citizen report count first
        clusters.sort(key=lambda c: c["citizen_reports_count"], reverse=True)

        return {
            "clusters": clusters,
            "potential_duplicate_pairs": potential_pairs,
            "total_clusters": len(clusters),
            "total_reports": sum(c["citizen_reports_count"] for c in clusters)
        }

clustering_service = ClusteringService()

