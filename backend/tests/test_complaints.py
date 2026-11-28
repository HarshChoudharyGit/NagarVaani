from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from app.main import app
from app.database.session import Base, engine
from app.services.ai_service import ai_service

Base.metadata.create_all(bind=engine)
client = TestClient(app)

def test_health_check():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] in ["healthy", "degraded"]
    assert "app" in data
    assert "database" in data

# Section 13 - Test Case 1: Hindi streetlight complaint
def test_case_1_hindi_complaint():
    payload = {
        "transcript": "Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai.",
        "language": "hi-IN"
    }
    response = client.post("/api/complaints/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["category"] == "Streetlight"
    assert "Hanuman Mandir" in data["landmark"]
    assert "teen din" in data["duration"] or "3" in data["duration"]
    assert data["department"] == "Electrical & Lighting Department"
    assert "landmark" not in data["missing_fields"]

# Section 13 - Test Case 2: Garbage complaint with missing location
def test_case_2_garbage_complaint():
    payload = {
        "transcript": "Our area mein kachra roz jama hota hai aur koi collect nahi karta.",
        "language": "hi-IN"
    }
    response = client.post("/api/complaints/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["category"] == "Garbage Collection"
    assert data["department"] == "Solid Waste Management Department"
    assert "landmark" in data["missing_fields"]
    assert data["follow_up_question"] is not None

# Section 13 - Test Case 3: Missing location water leakage
def test_case_3_missing_location():
    payload = {
        "transcript": "Meri gali mein paani leak ho raha hai.",
        "language": "hi-IN"
    }
    response = client.post("/api/complaints/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["category"] == "Water Leakage & Supply"
    assert data["department"] == "Jal Sansthan / Water Works"
    assert "landmark" in data["missing_fields"]
    assert data["follow_up_question"] is not None

# Section 13 - Test Case 4: AI key missing deterministic fallback
def test_case_4_ai_key_missing():
    # Force no client
    with patch.object(ai_service, '_client', None):
        res = ai_service.analyze_complaint("Sadak par bada gaddha hai Katra mein", "hi-IN")
        assert res["category"] == "Road Damage & Potholes"
        assert res["processing_mode"] == "deterministic_fallback"
        assert res["department"] == "Public Works Department (PWD)"

# Section 13 - Test Case 5: Groq rate limit handling
def test_case_5_groq_rate_limit_handling():
    mock_client = MagicMock()
    mock_client.chat.completions.create.side_effect = Exception("HTTP 429: Too Many Requests / Rate limit reached")
    
    with patch.object(ai_service, '_client', mock_client):
        res = ai_service.analyze_complaint("Naali jam hai aur paani ruka hai", "hi-IN")
        assert res["category"] == "Drainage & Sewerage"
        assert "fallback" in res["processing_mode"]
        assert "handled_exception" in res["processing_mode"] or "deterministic" in res["processing_mode"]
        assert res["department"] == "Drainage & Sewerage Board"

# Test complaint creation, listing and persistence
def test_complaint_persistence():
    create_payload = {
        "category": "Streetlight",
        "original_transcript": "Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai.",
        "description": "Streetlight non-functional for 3 days near Hanuman Mandir.",
        "language": "hi-IN",
        "landmark": "Near Hanuman Mandir",
        "city": "Prayagraj",
        "area": "Civil Lines",
        "department": "Electrical & Lighting Department",
        "priority": "medium"
    }
    create_resp = client.post("/api/complaints", json=create_payload)
    assert create_resp.status_code == 201
    created_data = create_resp.json()
    ref_id = created_data["reference_id"]
    assert ref_id.startswith("NV-")

    # Fetch by reference ID
    detail_resp = client.get(f"/api/complaints/{ref_id}")
    assert detail_resp.status_code == 200
    assert detail_resp.json()["reference_id"] == ref_id
    assert len(detail_resp.json()["status_history"]) > 0

    # Test status update simulation
    update_resp = client.patch(f"/api/complaints/{ref_id}/status", json={"status": "Under Review", "note": "Assigned to lineman"})
    assert update_resp.status_code == 200
    assert update_resp.json()["status"] == "Under Review"

def test_welfare_assistance():
    payload = {
        "query": "Main ration card ke liye eligible hoon kya?",
        "language": "hi-IN"
    }
    resp = client.post("/api/welfare/analyze", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert "matched_scheme" in data
    assert "disclaimer" in data

# Feature 1: Photo Evidence Tests
def test_photo_upload_and_mismatch_detection():
    from PIL import Image
    import io

    # Create dummy in-memory image
    img = Image.new("RGB", (100, 100), color=(80, 80, 80)) # Gray asphalt road color
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)

    # 1. Test invalid file rejection
    bad_resp = client.post(
        "/api/complaints/upload-photo",
        files={"file": ("notes.txt", b"not an image", "text/plain")},
        data={"voice_category": "Streetlight"}
    )
    assert bad_resp.status_code == 400
    assert "Unsupported file extension" in bad_resp.json()["detail"]

    # 2. Test valid upload with category comparison
    resp = client.post(
        "/api/complaints/upload-photo",
        files={"file": ("pothole_evidence.jpg", buf.getvalue(), "image/jpeg")},
        data={"voice_category": "Streetlight"}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["photo_url"].startswith("/uploads/")
    assert data["detected_category"] == "Road Damage & Potholes"
    # Mismatch should be detected (Road vs Streetlight)
    assert data["category_match"] is False
    assert data["mismatch_warning"] is not None
    assert "Photo Mismatch Alert" in data["mismatch_warning"]

# Feature 2 & 3 & 4: Clustering, Priority & Department Routing Tests
def test_clustering_and_duplicate_detection():
    from app.services.clustering_service import clustering_service, haversine_distance_meters

    # Distance calculation: 2 points ~100m apart in Civil Lines
    dist = haversine_distance_meters(25.4484, 81.8340, 25.4489, 81.8345)
    assert 50 < dist < 150

    c1 = {
        "reference_id": "NV-001",
        "category": "Streetlight",
        "landmark": "Near Hanuman Mandir",
        "description": "Streetlight broken for 3 days",
        "latitude": 25.4484,
        "longitude": 81.8340
    }
    c2 = {
        "reference_id": "NV-002",
        "category": "Streetlight",
        "landmark": "Hanuman Mandir gate",
        "description": "Light not working near temple",
        "latitude": 25.4486,
        "longitude": 81.8342
    }
    c3 = {
        "reference_id": "NV-003",
        "category": "Garbage Collection",
        "landmark": "Katra Market",
        "description": "Kachra collection nahi hua",
        "latitude": 25.4610,
        "longitude": 81.8540
    }

    # Similar pair (c1, c2)
    score12, reasons = clustering_service.calculate_similarity(c1, c2)
    assert score12 >= 0.65
    assert len(reasons) > 0

    # Dissimilar pair (c1, c3)
    score13, _ = clustering_service.calculate_similarity(c1, c3)
    assert score13 < 0.30

    # Cluster grouping
    result = clustering_service.find_duplicate_clusters([c1, c2, c3])
    assert result["total_clusters"] == 2
    assert len(result["potential_duplicate_pairs"]) >= 1

def test_priority_scoring_engine():
    from app.services.priority_routing_service import priority_routing_service

    # Safety critical pothole issue
    urgent_res = priority_routing_service.calculate_priority(
        category="Road Damage & Potholes",
        transcript="Bada gaddha hai jisse accident ka khatra hai aur bachhe gir gaye",
        duration="10 days",
        corroborating_reports=3,
        has_photo_evidence=True
    )
    assert urgent_res["priority_level"] in ["urgent", "high"]
    assert urgent_res["score"] >= 70
    assert len(urgent_res["factors"]) >= 3

def test_department_routing():
    from app.services.priority_routing_service import priority_routing_service

    route_info = priority_routing_service.get_department_routing("Streetlight")
    assert "Electrical" in route_info["recommended_department"]
    assert route_info["is_simulated"] is True
    assert "standard_sla_hours" in route_info

def test_gemini_vision_integration():
    from unittest.mock import MagicMock
    from PIL import Image
    import io
    from app.services.vision_service import VisionService

    img = Image.new("RGB", (64, 64), color=(120, 120, 120))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")

    service = VisionService()
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_resp.text = '{"detected_category": "Garbage Collection", "description": "Overflowing municipal waste bin on street corner.", "confidence": 0.94}'
    mock_client.models.generate_content.return_value = mock_resp
    service._gemini_client = mock_client

    result = service.analyze_image(buf.getvalue(), "photo.jpg", voice_category="Streetlight")
    assert result["detected_category"] == "Garbage Collection"
    assert result["method"].startswith("gemini_vision")
    assert result["confidence"] == 0.94
    assert result["category_match"] is False
    assert "Photo Mismatch Alert" in result["mismatch_warning"]


# Module A: Smart Routing Optimizer Tests
def test_smart_routing_optimizer_and_approval():
    # Seed demo complaints with coordinates first
    seed_resp = client.post("/api/community-pulse/seed-demo-data")
    assert seed_resp.status_code == 200

    # List workers
    workers_resp = client.get("/api/workers")
    assert workers_resp.status_code == 200
    workers = workers_resp.json()
    assert len(workers) >= 5
    assert all(w["position_source"] == "simulated" for w in workers)

    # Optimize sanitation routes
    opt_resp = client.post("/api/routing/optimize", json={
        "department": "sanitation",
        "worker_ids": ["W001", "W002"],
        "objective": "priority_and_distance",
    })
    assert opt_resp.status_code == 200
    opt_data = opt_resp.json()
    assert opt_data["status"] == "success"
    assert len(opt_data["routes"]) >= 1
    opt_id = opt_data["optimization_id"]

    # Approve route -> creates work orders
    app_resp = client.post(f"/api/routing/{opt_id}/approve")
    assert app_resp.status_code == 200
    app_data = app_resp.json()
    assert app_data["status"] == "approved"
    assert len(app_data["work_orders_created"]) >= 1

    # Check worker tasks
    tasks_resp = client.get("/api/workers/W001/tasks")
    assert tasks_resp.status_code == 200
    assert "tasks" in tasks_resp.json()


# Module B: 3D Digital Twin Tests
def test_digital_twin_endpoints():
    ov = client.get("/api/digital-twin/overview")
    assert ov.status_code == 200
    assert ov.json()["city"] == "Prayagraj"

    bld = client.get("/api/digital-twin/buildings")
    assert bld.status_code == 200
    assert bld.json()["type"] == "FeatureCollection"
    assert len(bld.json()["features"]) >= 10

    cmp = client.get("/api/digital-twin/complaints")
    assert cmp.status_code == 200
    assert cmp.json()["type"] == "FeatureCollection"

    wk = client.get("/api/digital-twin/workers")
    assert wk.status_code == 200
    assert wk.json()["data_label"] == "simulated_worker_positions"


# Module C: Unified Record & Voice Session Tests
def test_unified_record_and_voice_sessions():
    from PIL import Image
    import io

    # Voice session + follow-up
    sess = client.post("/api/voice/sessions", json={"language": "hi-IN"})
    assert sess.status_code == 200
    sid = sess.json()["session_id"]

    fu = client.post(f"/api/voice/sessions/{sid}/follow-up", json={
        "question": "Which area?",
        "answer": "Civil Lines",
    })
    assert fu.status_code == 200
    assert len(fu.json()["follow_up_answers"]) == 1

    # Create complaint and attach after_work evidence
    c_resp = client.post("/api/complaints", json={
        "category": "Streetlight",
        "original_transcript": "Hanuman mandir ke paas light kharab hai",
        "description": "Streetlight broken",
        "department": "Electrical & Public Lighting Department",
        "priority": "medium",
    })
    assert c_resp.status_code == 201
    ref_id = c_resp.json()["reference_id"]

    img = Image.new("RGB", (64, 64), color=(200, 200, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")

    ev_resp = client.post(
        f"/api/records/{ref_id}/evidence",
        files={"file": ("after_fix.jpg", buf.getvalue(), "image/jpeg")},
        data={"evidence_stage": "after_work", "uploaded_by": "worker:W003", "note": "Replaced LED bulb"},
    )
    assert ev_resp.status_code == 200
    assert ev_resp.json()["complaint_status"] == "Awaiting Verification"
    assert len(ev_resp.json()["file_hash"]) == 64

    full_resp = client.get(f"/api/records/{ref_id}/full")
    assert full_resp.status_code == 200
    full_data = full_resp.json()
    assert len(full_data["evidence"]) == 1
    assert len(full_data["audit_history"]) >= 2
