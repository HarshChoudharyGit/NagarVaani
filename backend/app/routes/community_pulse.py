from typing import List, Dict, Any, Optional
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.complaint import Complaint, ComplaintStatusHistory, generate_reference_id
from app.services.clustering_service import clustering_service
from app.services.priority_routing_service import priority_routing_service

router = APIRouter(prefix="/community-pulse", tags=["Community Pulse"])

@router.get("/clusters")
def get_clusters(db: Session = Depends(get_db)):
    """
    Intelligent complaint clustering & duplicate detection.
    Groups complaints into issue clusters using semantic and geospatial distance.
    """
    complaints = db.query(Complaint).all()
    complaints_data = [
        {
            "id": c.id,
            "reference_id": c.reference_id,
            "category": c.category,
            "description": c.description,
            "original_transcript": c.original_transcript,
            "landmark": c.landmark,
            "area": c.area,
            "city": c.city,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "priority": c.priority,
            "status": c.status,
            "created_at": c.created_at.isoformat() if c.created_at else None
        }
        for c in complaints
    ]
    return clustering_service.find_duplicate_clusters(complaints_data)

@router.get("/analytics")
def get_analytics(db: Session = Depends(get_db)):
    """
    Community Pulse Dashboard Analytics.
    Aggregates database metrics: total complaints, clusters, high priority issues,
    category distribution, and locality density.
    """
    complaints = db.query(Complaint).all()
    total = len(complaints)

    complaints_data = [
        {
            "id": c.id,
            "reference_id": c.reference_id,
            "category": c.category,
            "description": c.description,
            "original_transcript": c.original_transcript,
            "landmark": c.landmark,
            "area": c.area,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "priority": c.priority,
            "status": c.status,
            "created_at": c.created_at.isoformat() if c.created_at else None
        }
        for c in complaints
    ]

    cluster_result = clustering_service.find_duplicate_clusters(complaints_data)

    # Category distribution
    cat_dist: Dict[str, int] = {}
    for c in complaints:
        cat_dist[c.category] = cat_dist.get(c.category, 0) + 1

    # Locality distribution
    area_dist: Dict[str, int] = {}
    for c in complaints:
        loc = c.area or c.landmark or "Civil Lines"
        area_dist[loc] = area_dist.get(loc, 0) + 1

    # Priority counts
    urgent_high = sum(1 for c in complaints if str(c.priority).lower() in ["urgent", "high"])

    return {
        "total_complaints": total,
        "total_clusters": cluster_result["total_clusters"],
        "potential_duplicates_count": len(cluster_result["potential_duplicate_pairs"]),
        "high_priority_count": urgent_high,
        "category_distribution": [
            {"category": k, "count": v} for k, v in sorted(cat_dist.items(), key=lambda x: x[1], reverse=True)
        ],
        "locality_density": [
            {"locality": k, "count": v} for k, v in sorted(area_dist.items(), key=lambda x: x[1], reverse=True)[:6]
        ],
        "clusters": cluster_result["clusters"],
        "potential_duplicate_pairs": cluster_result["potential_duplicate_pairs"]
    }

@router.post("/seed-demo-data")
def seed_demo_data(db: Session = Depends(get_db)):
    """
    Seed realistic demonstration clusters in Prayagraj for evaluators.
    Clearly labeled with submission_type: 'demo_seed_data'.
    """
    demo_samples = [
        # Cluster 1: Hanuman Mandir Streetlight (3 corroborating reports)
        {
            "category": "Streetlight",
            "transcript": "Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai.",
            "desc": "Streetlight pole non-functional near Hanuman Mandir main gate.",
            "landmark": "Near Hanuman Mandir",
            "area": "Civil Lines",
            "lat": 25.4484,
            "lng": 81.8340,
            "dept": "Electrical & Public Lighting Department",
            "priority": "medium",
            "status": "In Progress"
        },
        {
            "category": "Streetlight",
            "transcript": "Hanuman mandir ke gate ke samne wali batti band padi hai.",
            "desc": "Tube light completely blacked out in front of temple gate.",
            "landmark": "Near Hanuman Mandir",
            "area": "Civil Lines",
            "lat": 25.4486,
            "lng": 81.8342,
            "dept": "Electrical & Public Lighting Department",
            "priority": "medium",
            "status": "In Progress"
        },
        {
            "category": "Streetlight",
            "transcript": "Civil lines Hanuman mandir gali mein andhera rehta hai raat ko.",
            "desc": "Dark street due to broken bulb near temple.",
            "landmark": "Near Hanuman Mandir",
            "area": "Civil Lines",
            "lat": 25.4483,
            "lng": 81.8339,
            "dept": "Electrical & Public Lighting Department",
            "priority": "medium",
            "status": "Received"
        },
        # Cluster 2: Katra Market Garbage Dump (2 corroborating reports)
        {
            "category": "Garbage Collection",
            "transcript": "Katra market mein kachra teen din se collect nahi hua.",
            "desc": "Large municipal bin overflowing onto pedestrian path.",
            "landmark": "Katra Sabzi Mandi",
            "area": "Katra",
            "lat": 25.4610,
            "lng": 81.8540,
            "dept": "Solid Waste Management Department",
            "priority": "high",
            "status": "Under Review"
        },
        {
            "category": "Garbage Collection",
            "transcript": "Kachre ka dher pada hai sabzi mandi Katra mein badboo aa rahi hai.",
            "desc": "Accumulation of organic waste and bad smell at Katra market.",
            "landmark": "Katra Sabzi Mandi",
            "area": "Katra",
            "lat": 25.4612,
            "lng": 81.8543,
            "dept": "Solid Waste Management Department",
            "priority": "high",
            "status": "Received"
        },
        # Cluster 3: MG Marg Pothole hazard
        {
            "category": "Road Damage & Potholes",
            "transcript": "MG Marg par gehra gaddha hai do two-wheeler gir chuke hain.",
            "desc": "Dangerous 2-foot pothole on central lane near Head Post Office.",
            "landmark": "Near Head Post Office",
            "area": "Civil Lines",
            "lat": 25.4520,
            "lng": 81.8380,
            "dept": "Public Works Department (PWD)",
            "priority": "urgent",
            "status": "In Progress"
        }
    ]

    added = []
    base_time = datetime.now(timezone.utc) - timedelta(hours=48)

    for idx, s in enumerate(demo_samples):
        ref = generate_reference_id()
        c = Complaint(
            reference_id=ref,
            category=s["category"],
            original_transcript=s["transcript"],
            description=s["desc"],
            language="hi-IN",
            landmark=s["landmark"],
            city="Prayagraj",
            area=s["area"],
            latitude=s["lat"],
            longitude=s["lng"],
            department=s["dept"],
            priority=s["priority"],
            status=s["status"],
            submission_type="demo_seed_data",
            created_at=base_time + timedelta(hours=idx * 6)
        )
        db.add(c)
        db.commit()
        db.refresh(c)

        h = ComplaintStatusHistory(
            complaint_id=c.id,
            previous_status=None,
            new_status=s["status"],
            note=f"Demo seed complaint initialized for clustering evaluation ({s['landmark']})"
        )
        db.add(h)
        db.commit()
        added.append(ref)

    return {
        "message": "Demo complaint clusters seeded successfully",
        "notice": "All complaints are explicitly flagged as 'demo_seed_data'",
        "seeded_reference_ids": added
    }

