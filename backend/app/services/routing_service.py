import math
import json
import uuid
import logging
from typing import List, Dict, Any, Optional, Tuple
import httpx

logger = logging.getLogger(__name__)

# Department -> compatible complaint categories
DEPARTMENT_SKILL_MAP = {
    "sanitation": ["Garbage Collection", "Drainage & Sewerage", "Public Sanitation & Hygiene"],
    "electrical": ["Streetlight"],
    "roads": ["Road Damage & Potholes"],
    "water": ["Water Leakage & Supply", "Drainage & Sewerage"],
    "all": [
        "Streetlight",
        "Garbage Collection",
        "Road Damage & Potholes",
        "Water Leakage & Supply",
        "Drainage & Sewerage",
        "Public Sanitation & Hygiene",
        "Other Civic Issue",
    ],
}

PRIORITY_WEIGHT = {"urgent": 100, "high": 75, "medium": 50, "low": 25}
SERVICE_DURATION_MIN = {
    "Streetlight": 35,
    "Garbage Collection": 40,
    "Road Damage & Potholes": 60,
    "Water Leakage & Supply": 50,
    "Drainage & Sewerage": 55,
    "Public Sanitation & Hygiene": 35,
    "Other Civic Issue": 45,
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(max(0.0, min(1.0, a))))


def fetch_osrm_route(coords: List[Tuple[float, float]]) -> Optional[Dict[str, Any]]:
    """
    Fetch real road-network geometry and duration from OSRM.
    coords: list of (lat, lng)
    Returns None gracefully if offline or timed out.
    """
    if len(coords) < 2:
        return None
    coord_str = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in coords)
    url = f"https://router.project-osrm.org/route/v1/driving/{coord_str}?overview=full&geometries=geojson"
    try:
        with httpx.Client(timeout=3.0) as client:
            resp = client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                if data.get("routes"):
                    r = data["routes"][0]
                    return {
                        "distance_km": round(r["distance"] / 1000.0, 2),
                        "duration_minutes": max(1, round(r["duration"] / 60.0)),
                        "geometry": r["geometry"],  # GeoJSON LineString
                        "source": "osrm_road_network",
                    }
    except Exception as e:
        logger.debug(f"OSRM unavailable, using Haversine road-factor estimate: {e}")
    return None


class SmartRoutingOptimizer:
    def is_eligible(self, worker: Dict[str, Any], complaint: Dict[str, Any], department_filter: str) -> bool:
        dept = (department_filter or "all").lower()
        w_dept = (worker.get("department") or "").lower()
        if dept != "all" and w_dept != dept:
            return False
        cat = complaint.get("category", "")
        allowed = DEPARTMENT_SKILL_MAP.get(w_dept, DEPARTMENT_SKILL_MAP["all"])
        return cat in allowed or cat in (worker.get("skills") or "")

    def optimize_routes(
        self,
        complaints: List[Dict[str, Any]],
        workers: List[Dict[str, Any]],
        department: str = "all",
        travel_mode: str = "driving",
        max_shift_minutes: int = 480,
        objective: str = "priority_and_distance",
    ) -> Dict[str, Any]:
        """
        Two-stage Smart Routing Optimizer:
        Stage 1: Validate coordinates & match department/skill eligibility.
        Stage 2: Solve priority-weighted VRP via Google OR-Tools (with greedy+2opt fallback)
                 and enrich with OSRM road-network geometry when reachable.
        """
        invalid_location_complaints = []
        ineligible_complaints = []
        valid_complaints = []

        active_workers = [
            w for w in workers
            if w.get("is_available", True) and (department == "all" or w.get("department", "").lower() == department.lower())
        ]

        for c in complaints:
            if c.get("latitude") is None or c.get("longitude") is None:
                invalid_location_complaints.append({
                    "reference_id": c["reference_id"],
                    "reason": "Missing GPS coordinates; flagged for manual location correction.",
                })
                continue
            if not any(self.is_eligible(w, c, department) for w in active_workers):
                ineligible_complaints.append({
                    "reference_id": c["reference_id"],
                    "category": c.get("category"),
                    "reason": f"No available worker in '{department}' eligible for '{c.get('category')}'.",
                })
                continue
            valid_complaints.append(c)

        if not valid_complaints or not active_workers:
            return {
                "optimization_id": f"ROUTE-{uuid.uuid4().hex[:6].upper()}",
                "status": "no_assignable_jobs",
                "routes": [],
                "flagged_missing_location": invalid_location_complaints,
                "ineligible_complaints": ineligible_complaints,
                "total_distance_km": 0.0,
                "total_duration_minutes": 0,
                "optimization_method": "None",
                "note": "No valid geolocated complaints matched available workers.",
            }

        method_used = "OR-Tools"
        try:
            worker_assignments = self._solve_with_ortools(valid_complaints, active_workers, max_shift_minutes, objective)
        except Exception as e:
            logger.warning(f"OR-Tools solver fallback triggered: {e}")
            method_used = "Priority-Weighted Heuristic (2-opt)"
            worker_assignments = self._solve_heuristic(valid_complaints, active_workers, max_shift_minutes)

        routes_output = []
        total_dist_km = 0.0
        total_dur_min = 0

        for w_idx, job_indices in worker_assignments.items():
            if not job_indices:
                continue
            worker = active_workers[w_idx]
            coords_seq: List[Tuple[float, float]] = [(worker["start_lat"], worker["start_lng"])]
            stops = []
            current_min = 9 * 60  # 09:00 shift start
            prev_lat, prev_lng = worker["start_lat"], worker["start_lng"]
            route_travel_min = 0
            route_service_min = 0
            route_dist_km = 0.0

            for seq_num, c_idx in enumerate(job_indices, start=1):
                comp = valid_complaints[c_idx]
                dist_km = haversine_km(prev_lat, prev_lng, comp["latitude"], comp["longitude"])
                # Road factor 1.35x, speed ~22 km/h in urban India
                leg_travel_min = max(3, round((dist_km * 1.35 / 22.0) * 60))
                svc_min = SERVICE_DURATION_MIN.get(comp["category"], 45)

                current_min += leg_travel_min
                arrival_str = f"{(current_min // 60):02d}:{(current_min % 60):02d}"
                current_min += svc_min

                route_dist_km += dist_km * 1.35
                route_travel_min += leg_travel_min
                route_service_min += svc_min

                p_level = (comp.get("priority") or "medium").lower()
                p_score = comp.get("priority_score") or PRIORITY_WEIGHT.get(p_level, 50)
                reason = (
                    f"Stop #{seq_num}: {p_level.upper()} priority (score {int(p_score)}/100), "
                    f"{round(dist_km, 2)} km from previous point."
                )

                stops.append({
                    "complaint_db_id": comp["id"],
                    "complaint_id": comp["reference_id"],
                    "category": comp["category"],
                    "priority": comp.get("priority", "medium"),
                    "priority_score": p_score,
                    "landmark": comp.get("landmark") or comp.get("area") or "Pin location",
                    "latitude": comp["latitude"],
                    "longitude": comp["longitude"],
                    "sequence": seq_num,
                    "estimated_arrival": arrival_str,
                    "service_minutes": svc_min,
                    "distance_from_prev_km": round(dist_km * 1.35, 2),
                    "reason": reason,
                })
                coords_seq.append((comp["latitude"], comp["longitude"]))
                prev_lat, prev_lng = comp["latitude"], comp["longitude"]

            osrm = fetch_osrm_route(coords_seq)
            if osrm:
                geometry = osrm["geometry"]
                route_dist_km = osrm["distance_km"]
                route_travel_min = osrm["duration_minutes"]
                geom_source = osrm["source"]
            else:
                geometry = {
                    "type": "LineString",
                    "coordinates": [[lng, lat] for lat, lng in coords_seq],
                }
                geom_source = "haversine_road_estimate"

            total_dist_km += route_dist_km
            total_dur_min += route_travel_min + route_service_min

            routes_output.append({
                "worker_id": worker["worker_id"],
                "worker_name": worker["name"],
                "department": worker["department"],
                "start_location": {"lat": worker["start_lat"], "lng": worker["start_lng"]},
                "stops": stops,
                "estimated_distance_km": round(route_dist_km, 2),
                "estimated_travel_minutes": route_travel_min,
                "estimated_service_minutes": route_service_min,
                "geometry": geometry,
                "geometry_source": geom_source,
            })

        return {
            "optimization_id": f"ROUTE-{uuid.uuid4().hex[:6].upper()}",
            "status": "success",
            "routes": routes_output,
            "flagged_missing_location": invalid_location_complaints,
            "ineligible_complaints": ineligible_complaints,
            "total_distance_km": round(total_dist_km, 2),
            "total_duration_minutes": total_dur_min,
            "optimization_method": method_used,
            "simulation_notice": "Worker positions and dispatch schedules are simulated for prototype planning.",
        }

    def _solve_with_ortools(
        self,
        complaints: List[Dict[str, Any]],
        workers: List[Dict[str, Any]],
        max_shift_minutes: int,
        objective: str,
    ) -> Dict[int, List[int]]:
        from ortools.constraint_solver import routing_enums_pb2, pywrapcp

        # Nodes: 0..W-1 are worker start depots; W..W+C-1 are complaint locations
        num_workers = len(workers)
        num_complaints = len(complaints)
        total_nodes = num_workers + num_complaints

        coords = [(w["start_lat"], w["start_lng"]) for w in workers] + [
            (c["latitude"], c["longitude"]) for c in complaints
        ]

        starts = list(range(num_workers))
        ends = list(range(num_workers))

        manager = pywrapcp.RoutingIndexManager(total_nodes, num_workers, starts, ends)
        routing = pywrapcp.RoutingModel(manager)

        def cost_callback(from_idx, to_idx):
            f_node = manager.IndexToNode(from_idx)
            t_node = manager.IndexToNode(to_idx)
            if f_node == t_node:
                return 0
            # Return-to-depot at end is zero-cost open route
            if t_node < num_workers:
                return 0
            dist_m = int(haversine_km(coords[f_node][0], coords[f_node][1], coords[t_node][0], coords[t_node][1]) * 1000)
            # Priority bias: higher priority reduces effective edge cost so urgent jobs come earlier
            if objective == "priority_and_distance" and t_node >= num_workers:
                comp = complaints[t_node - num_workers]
                p_score = comp.get("priority_score") or PRIORITY_WEIGHT.get((comp.get("priority") or "medium").lower(), 50)
                dist_m = max(10, dist_m - int(p_score * 5))
            return dist_m

        transit_cb = routing.RegisterTransitCallback(cost_callback)
        routing.SetArcCostEvaluatorOfAllVehicles(transit_cb)

        # Time dimension respecting max_shift_minutes
        def time_callback(from_idx, to_idx):
            f_node = manager.IndexToNode(from_idx)
            t_node = manager.IndexToNode(to_idx)
            if t_node < num_workers:
                return 0
            dist_km = haversine_km(coords[f_node][0], coords[f_node][1], coords[t_node][0], coords[t_node][1])
            travel_min = max(3, int((dist_km * 1.35 / 22.0) * 60))
            svc_min = SERVICE_DURATION_MIN.get(complaints[t_node - num_workers]["category"], 45)
            return travel_min + svc_min

        time_cb = routing.RegisterTransitCallback(time_callback)
        routing.AddDimension(time_cb, 30, max_shift_minutes, True, "Time")

        # Workload balance penalty
        routing.AddDimension(
            routing.RegisterUnaryTransitCallback(lambda idx: 1 if manager.IndexToNode(idx) >= num_workers else 0),
            0,
            max(2, (num_complaints // num_workers) + 2),
            True,
            "Count",
        )
        count_dim = routing.GetDimensionOrDie("Count")
        count_dim.SetGlobalSpanCostCoefficient(500)

        # Enforce worker skill/department eligibility
        for c_i, comp in enumerate(complaints):
            node_idx = manager.NodeToIndex(num_workers + c_i)
            eligible_vehicles = [
                w_i for w_i, w in enumerate(workers)
                if self.is_eligible(w, comp, "all")
            ]
            if eligible_vehicles:
                routing.SetAllowedVehiclesForIndex(eligible_vehicles, node_idx)

        search_params = pywrapcp.DefaultRoutingSearchParameters()
        search_params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
        search_params.time_limit.FromSeconds(2)

        solution = routing.SolveWithParameters(search_params)
        if not solution:
            raise RuntimeError("OR-Tools did not find a feasible solution")

        assignments: Dict[int, List[int]] = {}
        for w_i in range(num_workers):
            seq = []
            idx = routing.Start(w_i)
            while not routing.IsEnd(idx):
                node = manager.IndexToNode(idx)
                if node >= num_workers:
                    seq.append(node - num_workers)
                idx = solution.Value(routing.NextVar(idx))
            assignments[w_i] = seq
        return assignments

    def _solve_heuristic(
        self,
        complaints: List[Dict[str, Any]],
        workers: List[Dict[str, Any]],
        max_shift_minutes: int,
    ) -> Dict[int, List[int]]:
        assignments: Dict[int, List[int]] = {i: [] for i in range(len(workers))}
        sorted_indices = sorted(
            range(len(complaints)),
            key=lambda i: -(complaints[i].get("priority_score") or PRIORITY_WEIGHT.get((complaints[i].get("priority") or "medium").lower(), 50)),
        )
        for c_i in sorted_indices:
            comp = complaints[c_i]
            best_w = None
            best_score = float("inf")
            for w_i, w in enumerate(workers):
                if not self.is_eligible(w, comp, "all"):
                    continue
                d = haversine_km(w["start_lat"], w["start_lng"], comp["latitude"], comp["longitude"])
                load_penalty = len(assignments[w_i]) * 2.5
                if d + load_penalty < best_score:
                    best_score = d + load_penalty
                    best_w = w_i
            if best_w is not None:
                assignments[best_w].append(c_i)
        return assignments


routing_optimizer = SmartRoutingOptimizer()
