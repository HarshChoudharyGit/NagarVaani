import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.complaint import Complaint
from app.models.records import FieldWorker, RouteOptimization, WorkOrder
from app.services.clustering_service import clustering_service
from app.routes.routing import ensure_default_workers

router = APIRouter(prefix="/digital-twin", tags=["3D Civic Digital Twin"])

# Civil Lines, Prayagraj geographic bounds
PRAYAGRAJ_BOUNDS = {
    "center": {"lat": 25.4484, "lng": 81.8340},
    "south": 25.4350,
    "west": 81.8220,
    "north": 25.4640,
    "east": 81.8580,
}

# Realistic Prayagraj Civil Lines / Katra building footprints (estimated heights clearly labeled)
NEIGHBOURHOOD_BUILDINGS = [
    {"id": "BLD-001", "name": "Hanuman Mandir Complex", "category": "landmark", "height_m": 14, "height_source": "estimated", "lat": 25.4484, "lng": 81.8340, "w": 0.0007, "d": 0.0006},
    {"id": "BLD-002", "name": "Subhash Chowk Commercial Plaza", "category": "commercial", "height_m": 22, "height_source": "estimated", "lat": 25.4496, "lng": 81.8332, "w": 0.0009, "d": 0.0007},
    {"id": "BLD-003", "name": "Prayagraj Nagar Nigam Annex", "category": "municipal", "height_m": 18, "height_source": "estimated", "lat": 25.4472, "lng": 81.8355, "w": 0.0010, "d": 0.0006},
    {"id": "BLD-004", "name": "Civil Lines Residential Block A", "category": "residential", "height_m": 12, "height_source": "estimated", "lat": 25.4508, "lng": 81.8358, "w": 0.0008, "d": 0.0005},
    {"id": "BLD-005", "name": "Civil Lines Residential Block B", "category": "residential", "height_m": 15, "height_source": "estimated", "lat": 25.4465, "lng": 81.8322, "w": 0.0007, "d": 0.0007},
    {"id": "BLD-006", "name": "Patrika Marg Office Hub", "category": "commercial", "height_m": 20, "height_source": "estimated", "lat": 25.4518, "lng": 81.8326, "w": 0.0008, "d": 0.0006},
    {"id": "BLD-007", "name": "Katra Market Arcade", "category": "commercial", "height_m": 14, "height_source": "estimated", "lat": 25.4610, "lng": 81.8540, "w": 0.0011, "d": 0.0008},
    {"id": "BLD-008", "name": "Katra Community Health Centre", "category": "public_facility", "height_m": 16, "height_source": "estimated", "lat": 25.4596, "lng": 81.8525, "w": 0.0009, "d": 0.0006},
    {"id": "BLD-009", "name": "George Town School Campus", "category": "school", "height_m": 14, "height_source": "estimated", "lat": 25.4530, "lng": 81.8490, "w": 0.0010, "d": 0.0007},
    {"id": "BLD-010", "name": "Chowk Heritage Clock Tower", "category": "landmark", "height_m": 24, "height_source": "estimated", "lat": 25.4360, "lng": 81.8380, "w": 0.0005, "d": 0.0005},
    {"id": "BLD-011", "name": "MG Marg Retail Row", "category": "commercial", "height_m": 17, "height_source": "estimated", "lat": 25.4488, "lng": 81.8375, "w": 0.0011, "d": 0.0005},
    {"id": "BLD-012", "name": "Thornhill Road Enclave", "category": "residential", "height_m": 11, "height_source": "estimated", "lat": 25.4538, "lng": 81.8388, "w": 0.0008, "d": 0.0006},
]

NEIGHBOURHOOD_ROADS = [
    {"id": "RD-01", "name": "Mahatma Gandhi Marg (MG Marg)", "coords": [[81.8240, 25.4484], [81.8340, 25.4486], [81.8460, 25.4492], [81.8550, 25.4496]]},
    {"id": "RD-02", "name": "Sardar Patel Marg", "coords": [[81.8336, 25.4380], [81.8340, 25.4484], [81.8344, 25.4580]]},
    {"id": "RD-03", "name": "Lal Bahadur Shastri Marg", "coords": [[81.8280, 25.4515], [81.8342, 25.4512], [81.8490, 25.4530]]},
    {"id": "RD-04", "name": "University / Katra Road", "coords": [[81.8344, 25.4580], [81.8450, 25.4595], [81.8555, 25.4615]]},
    {"id": "RD-05", "name": "Zero Road / Chowk Corridor", "coords": [[81.8336, 25.4380], [81.8380, 25.4360], [81.8480, 25.4355]]},
]


@router.get("/overview")
def get_digital_twin_overview(db: Session = Depends(get_db)):
    total_complaints = db.query(Complaint).count()
    approved_routes = db.query(RouteOptimization).filter(RouteOptimization.status == "approved").count()
    return {
        "city": "Prayagraj",
        "neighbourhood": "Civil Lines - Katra - Chowk",
        "bounds": PRAYAGRAJ_BOUNDS,
        "available_layers": [
            {"id": "buildings", "name": "Buildings (3D Extruded)", "data_label": "Estimated heights + OSM reference"},
            {"id": "roads", "name": "Roads & Corridors", "data_label": "OpenStreetMap corridor geometry"},
            {"id": "complaints", "name": "Civic Complaints", "data_label": "Live SQLite records"},
            {"id": "priority", "name": "Complaint Priority", "data_label": "Deterministic risk score"},
            {"id": "clusters", "name": "Community Pulse", "data_label": "Duplicate & spatial clusters"},
            {"id": "routes", "name": "Field-Worker Routes", "data_label": "OR-Tools / OSRM routing"},
            {"id": "work_orders", "name": "Work Orders", "data_label": "Simulated municipal dispatch"},
        ],
        "counts": {
            "complaints": total_complaints,
            "approved_routes": approved_routes,
            "buildings": len(NEIGHBOURHOOD_BUILDINGS),
        },
        "attribution": "Map reference: OpenStreetMap contributors. Building heights and worker positions are clearly labeled estimates/simulations.",
    }


@router.get("/buildings")
def get_buildings_geojson():
    features = []
    for b in NEIGHBOURHOOD_BUILDINGS:
        hw, hd = b["w"] / 2, b["d"] / 2
        lat, lng = b["lat"], b["lng"]
        ring = [
            [lng - hw, lat - hd],
            [lng + hw, lat - hd],
            [lng + hw, lat + hd],
            [lng - hw, lat + hd],
            [lng - hw, lat - hd],
        ]
        features.append({
            "type": "Feature",
            "properties": {
                "building_id": b["id"],
                "name": b["name"],
                "category": b["category"],
                "height_m": b["height_m"],
                "height_source": b["height_source"],
            },
            "geometry": {"type": "Polygon", "coordinates": [ring]},
        })

    roads = [
        {
            "type": "Feature",
            "properties": {"road_id": r["id"], "name": r["name"]},
            "geometry": {"type": "LineString", "coordinates": r["coords"]},
        }
        for r in NEIGHBOURHOOD_ROADS
    ]
    return {
        "type": "FeatureCollection",
        "features": features,
        "roads": {"type": "FeatureCollection", "features": roads},
    }


@router.get("/complaints")
def get_complaints_geojson(
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    ward: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(Complaint)
    if category and category != "all":
        q = q.filter(Complaint.category == category)
    if status and status != "all":
        q = q.filter(Complaint.status == status)
    if priority and priority != "all":
        q = q.filter(Complaint.priority == priority)
    if ward and ward != "all":
        q = q.filter(Complaint.area.ilike(f"%{ward}%"))

    complaints = q.order_by(Complaint.created_at.desc()).all()
    features = []
    for c in complaints:
        lat = c.latitude if c.latitude is not None else 25.4484
        lng = c.longitude if c.longitude is not None else 81.8340
        wo = db.query(WorkOrder).filter(WorkOrder.complaint_id == c.id).first()
        features.append({
            "type": "Feature",
            "properties": {
                "id": c.id,
                "reference_id": c.reference_id,
                "category": c.category,
                "description": c.description,
                "original_transcript": c.original_transcript,
                "priority": c.priority,
                "priority_score": c.priority_score,
                "status": c.status,
                "department": c.department,
                "landmark": c.landmark,
                "area": c.area,
                "city": c.city,
                "location_source": c.location_source or ("gps" if c.latitude else "fallback_center"),
                "photo_url": c.photo_url,
                "cluster_id": c.cluster_id,
                "work_order": {
                    "work_order_id": wo.work_order_id,
                    "worker_id": wo.worker_id,
                    "status": wo.status,
                    "estimated_arrival": wo.estimated_arrival,
                } if wo else None,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            },
            "geometry": {"type": "Point", "coordinates": [lng, lat]},
        })
    return {"type": "FeatureCollection", "features": features}


@router.get("/clusters")
def get_digital_twin_clusters(db: Session = Depends(get_db)):
    complaints = db.query(Complaint).all()
    c_dicts = [
        {
            "id": c.id,
            "reference_id": c.reference_id,
            "category": c.category,
            "description": c.description,
            "landmark": c.landmark,
            "area": c.area,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "priority": c.priority,
            "status": c.status,
        }
        for c in complaints
    ]
    return clustering_service.find_duplicate_clusters(c_dicts)


@router.get("/routes/{optimization_id}")
def get_digital_twin_route(optimization_id: str, db: Session = Depends(get_db)):
    if optimization_id == "latest":
        opt = db.query(RouteOptimization).order_by(RouteOptimization.created_at.desc()).first()
        if not opt:
            return {"optimization_id": None, "routes": [], "status": "none"}
    else:
        opt = db.query(RouteOptimization).filter(RouteOptimization.optimization_id == optimization_id).first()
        if not opt:
            raise HTTPException(status_code=404, detail="Route optimization not found")

    return {
        "optimization_id": opt.optimization_id,
        "department": opt.department,
        "status": opt.status,
        "optimization_method": opt.optimization_method,
        "routes": json.loads(opt.routes_json),
        "simulation_notice": "Worker routes are simulated for prototype visualization.",
    }


@router.get("/workers")
def get_digital_twin_workers(db: Session = Depends(get_db)):
    ensure_default_workers(db)
    workers = db.query(FieldWorker).all()
    return {
        "data_label": "simulated_worker_positions",
        "workers": [
            {
                "worker_id": w.worker_id,
                "name": w.name,
                "department": w.department,
                "latitude": w.simulated_lat,
                "longitude": w.simulated_lng,
                "is_available": w.is_available,
                "position_source": "simulated",
            }
            for w in workers
        ],
    }
