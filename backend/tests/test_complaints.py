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
