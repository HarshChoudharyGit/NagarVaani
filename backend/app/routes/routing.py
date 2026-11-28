import json
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.complaint import Complaint, ComplaintStatusHistory
from app.models.records import FieldWorker, RouteOptimization, WorkOrder
from app.services.routing_service import routing_optimizer

router = APIRouter(tags=["Smart Routing Optimizer"])


def ensure_default_workers(db: Session):
    if db.query(FieldWorker).count() == 0:
        defaults = [
            FieldWorker(
                worker_id="W001", name="Ramesh Kumar", department="sanitation",
                skills="Garbage Collection, Drainage & Sewerage, Public Sanitation & Hygiene",
                start_lat=25.4484, start_lng=81.8340, simulated_lat=25.4484, simulated_lng=81.8340,
            ),
            FieldWorker(
                worker_id="W002", name="Suresh Yadav", department="sanitation",
                skills="Garbage Collection, Public Sanitation & Hygiene",
                start_lat=25.4610, start_lng=81.8540, simulated_lat=25.4610, simulated_lng=81.8540,
            ),
            FieldWorker(
                worker_id="W003", name="Amit Verma", department="electrical",
                skills="Streetlight",
                start_lat=25.4360, start_lng=81.8380, simulated_lat=25.4360, simulated_lng=81.8380,
            ),
            FieldWorker(
                worker_id="W004", name="Vikram Singh", department="roads",
                skills="Road Damage & Potholes",
                start_lat=25.4530, start_lng=81.8490, simulated_lat=25.4530, simulated_lng=81.8490,
            ),
            FieldWorker(
                worker_id="W005", name="Manoj Tiwari", department="water",
                skills="Water Leakage & Supply, Drainage & Sewerage",
                start_lat=25.4190, start_lng=81.8500, simulated_lat=25.4190, simulated_lng=81.8500,
            ),
        ]
        db.add_all(defaults)
        db.commit()


class OptimizeRouteRequest(BaseModel):
    department: str = "all"
    worker_ids: Optional[List[str]] = None
    complaint_ids: Optional[List[str]] = None
    travel_mode: str = "driving"
    max_shift_minutes: int = 480
    objective: str = "priority_and_distance"


class WorkOrderUpdateRequest(BaseModel):
    status: Optional[str] = None
    worker_id: Optional[str] = None
    completion_note: Optional[str] = None


@router.get("/workers")
def list_workers(department: Optional[str] = None, db: Session = Depends(get_db)):
    ensure_default_workers(db)
    q = db.query(FieldWorker)
    if department and department.lower() != "all":
        q = q.filter(FieldWorker.department == department.lower())
    workers = q.all()
    return [
        {
            "worker_id": w.worker_id,
            "name": w.name,
            "department": w.department,
            "skills": w.skills,
            "start_lat": w.start_lat,
            "start_lng": w.start_lng,
            "simulated_lat": w.simulated_lat,
            "simulated_lng": w.simulated_lng,
            "is_available": w.is_available,
            "max_shift_minutes": w.max_shift_minutes,
            "travel_mode": w.travel_mode,
            "position_source": "simulated",
        }
        for w in workers
    ]


@router.get("/workers/{worker_id}/tasks")
def get_worker_tasks(worker_id: str, db: Session = Depends(get_db)):
    ensure_default_workers(db)
    worker = db.query(FieldWorker).filter(FieldWorker.worker_id == worker_id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    orders = db.query(WorkOrder).filter(WorkOrder.worker_id == worker_id).order_by(WorkOrder.sequence.asc()).all()
    tasks = []
    for wo in orders:
        comp = db.query(Complaint).filter(Complaint.id == wo.complaint_id).first()
        if not comp:
            continue
        tasks.append({
            "work_order_id": wo.work_order_id,
            "optimization_id": wo.optimization_id,
            "sequence": wo.sequence,
            "status": wo.status,
            "estimated_arrival": wo.estimated_arrival,
            "completion_note": wo.completion_note,
            "after_photo_url": wo.after_photo_url,
            "complaint": {
                "id": comp.id,
                "reference_id": comp.reference_id,
                "category": comp.category,
                "description": comp.description,
                "landmark": comp.landmark,
                "area": comp.area,
                "latitude": comp.latitude,
                "longitude": comp.longitude,
                "priority": comp.priority,
                "status": comp.status,
                "photo_url": comp.photo_url,
            },
        })
    return {"worker": {"worker_id": worker.worker_id, "name": worker.name, "department": worker.department}, "tasks": tasks}


@router.post("/routing/optimize")
def optimize_routes(req: OptimizeRouteRequest, db: Session = Depends(get_db)):
    ensure_default_workers(db)
    wq = db.query(FieldWorker).filter(FieldWorker.is_available == True)
    if req.worker_ids:
        wq = wq.filter(FieldWorker.worker_id.in_(req.worker_ids))
    workers_db = wq.all()

    cq = db.query(Complaint).filter(Complaint.status != "Resolved")
    if req.complaint_ids:
        cq = cq.filter(Complaint.reference_id.in_(req.complaint_ids))
    complaints_db = cq.all()

    workers_data = [
        {
            "worker_id": w.worker_id,
            "name": w.name,
            "department": w.department,
            "skills": w.skills,
            "start_lat": w.start_lat,
            "start_lng": w.start_lng,
            "is_available": w.is_available,
        }
        for w in workers_db
    ]
    complaints_data = [
        {
            "id": c.id,
            "reference_id": c.reference_id,
            "category": c.category,
            "priority": c.priority,
            "priority_score": c.priority_score,
            "landmark": c.landmark,
            "area": c.area,
            "latitude": c.latitude,
            "longitude": c.longitude,
        }
        for c in complaints_db
    ]

    result = routing_optimizer.optimize_routes(
        complaints=complaints_data,
        workers=workers_data,
        department=req.department,
        travel_mode=req.travel_mode,
        max_shift_minutes=req.max_shift_minutes,
        objective=req.objective,
    )

    if result["status"] == "success":
        opt = RouteOptimization(
            optimization_id=result["optimization_id"],
            department=req.department,
            objective=req.objective,
            travel_mode=req.travel_mode,
            status="proposed",
            optimization_method=result["optimization_method"],
            routes_json=json.dumps(result["routes"]),
            total_distance_km=result["total_distance_km"],
            total_duration_minutes=result["total_duration_minutes"],
        )
        db.add(opt)
        db.commit()

    return result


@router.get("/routing/optimizations")
def list_optimizations(db: Session = Depends(get_db)):
    opts = db.query(RouteOptimization).order_by(RouteOptimization.created_at.desc()).all()
    return [
        {
            "optimization_id": o.optimization_id,
            "department": o.department,
            "status": o.status,
            "optimization_method": o.optimization_method,
            "total_distance_km": o.total_distance_km,
            "total_duration_minutes": o.total_duration_minutes,
            "routes": json.loads(o.routes_json),
            "created_at": o.created_at,
            "approved_at": o.approved_at,
        }
        for o in opts
    ]


@router.get("/routing/optimizations/{opt_id}")
def get_optimization(opt_id: str, db: Session = Depends(get_db)):
    o = db.query(RouteOptimization).filter(RouteOptimization.optimization_id == opt_id).first()
    if not o:
        raise HTTPException(status_code=404, detail="Optimization not found")
    return {
        "optimization_id": o.optimization_id,
        "department": o.department,
        "status": o.status,
        "optimization_method": o.optimization_method,
        "total_distance_km": o.total_distance_km,
        "total_duration_minutes": o.total_duration_minutes,
        "routes": json.loads(o.routes_json),
        "created_at": o.created_at,
        "approved_at": o.approved_at,
    }


@router.post("/routing/{opt_id}/approve")
def approve_optimization(opt_id: str, db: Session = Depends(get_db)):
    o = db.query(RouteOptimization).filter(RouteOptimization.optimization_id == opt_id).first()
    if not o:
        raise HTTPException(status_code=404, detail="Optimization not found")

    routes = json.loads(o.routes_json)
    created_orders = []
    for route in routes:
        w_id = route["worker_id"]
        for stop in route["stops"]:
            comp = db.query(Complaint).filter(Complaint.reference_id == stop["complaint_id"]).first()
            if not comp:
                continue
            wo_id = f"WO-{uuid.uuid4().hex[:6].upper()}"
            wo = WorkOrder(
                work_order_id=wo_id,
                complaint_id=comp.id,
                optimization_id=o.optimization_id,
                worker_id=w_id,
                sequence=stop["sequence"],
                status="assigned",
                estimated_arrival=stop["estimated_arrival"],
            )
            db.add(wo)
            created_orders.append(wo_id)

            old_status = comp.status
            comp.status = "Assigned"
            db.add(
                ComplaintStatusHistory(
                    complaint_id=comp.id,
                    previous_status=old_status,
                    new_status="Assigned",
                    actor_id=f"supervisor:{w_id}",
                    note=f"Assigned to {route['worker_name']} ({w_id}) via {o.optimization_id} (Stop #{stop['sequence']})",
                )
            )

    o.status = "approved"
    o.approved_at = datetime.now(timezone.utc)
    db.commit()
    return {
        "optimization_id": o.optimization_id,
        "status": "approved",
        "work_orders_created": created_orders,
        "simulation_notice": "Work-order dispatch is simulated for municipal evaluation.",
    }


@router.post("/routing/{opt_id}/recalculate")
def recalculate_optimization(opt_id: str, db: Session = Depends(get_db)):
    o = db.query(RouteOptimization).filter(RouteOptimization.optimization_id == opt_id).first()
    if not o:
        raise HTTPException(status_code=404, detail="Optimization not found")
    routes = json.loads(o.routes_json)
    complaint_ids = [s["complaint_id"] for r in routes for s in r["stops"]]
    req = OptimizeRouteRequest(department=o.department, complaint_ids=complaint_ids, travel_mode=o.travel_mode, objective=o.objective)
    return optimize_routes(req, db)


@router.patch("/work-orders/{work_order_id}/assignment")
def update_work_order(work_order_id: str, update: WorkOrderUpdateRequest, db: Session = Depends(get_db)):
    wo = db.query(WorkOrder).filter(WorkOrder.work_order_id == work_order_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found")

    if update.worker_id:
        wo.worker_id = update.worker_id
    if update.completion_note is not None:
        wo.completion_note = update.completion_note
    if update.status:
        wo.status = update.status
        comp = db.query(Complaint).filter(Complaint.id == wo.complaint_id).first()
        if comp:
            status_map = {
                "assigned": "Assigned",
                "in_progress": "In Progress",
                "awaiting_verification": "Awaiting Verification",
                "resolved": "Resolved",
            }
            new_c_status = status_map.get(update.status, comp.status)
            if new_c_status != comp.status:
                old_s = comp.status
                comp.status = new_c_status
                db.add(
                    ComplaintStatusHistory(
                        complaint_id=comp.id,
                        previous_status=old_s,
                        new_status=new_c_status,
                        actor_id=f"worker:{wo.worker_id}",
                        note=update.completion_note or f"Work order {wo.work_order_id} updated to {update.status}",
                    )
                )

    db.commit()
    return {
        "work_order_id": wo.work_order_id,
        "worker_id": wo.worker_id,
        "status": wo.status,
        "completion_note": wo.completion_note,
    }
