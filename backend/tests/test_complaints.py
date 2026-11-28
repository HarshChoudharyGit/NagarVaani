from fastapi.testclient import TestClient
from app.main import app
from app.database.session import Base, engine

# Ensure clean test database tables
Base.metadata.create_all(bind=engine)
client = TestClient(app)

def test_health_check():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] in ["healthy", "degraded"]
    assert "app" in data
    assert "database" in data

def test_analyze_complaint_fallback_streetlight():
    payload = {
        "transcript": "Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai.",
        "language": "hi-IN"
    }
    response = client.post("/api/complaints/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["category"] == "Streetlight"
    assert "Hanuman Mandir" in data["landmark"]
    assert "3" in data["duration"] or "teen" in data["duration"] or "day" in data["duration"]
    assert data["department"] == "Electrical & Lighting Department"
    assert data["processing_mode"] in ["groq_llm", "deterministic_fallback"]

def test_analyze_complaint_missing_landmark():
    payload = {
        "transcript": "Gali mein paani leak ho raha hai teen din se.",
        "language": "hi-IN"
    }
    response = client.post("/api/complaints/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["category"] == "Water Leakage & Supply"
    assert "landmark" in data["missing_fields"]
    assert data["follow_up_question"] is not None

def test_create_and_list_complaint():
    create_payload = {
        "category": "Streetlight",
        "original_transcript": "Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai.",
        "description": "Streetlight has not been functioning for 3 days.",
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
    assert created_data["reference_id"].startswith("NV-")
    assert created_data["submission_type"] == "demo_submission"
    assert created_data["status"] == "Received"

    # List complaints
    list_resp = client.get("/api/complaints")
    assert list_resp.status_code == 200
    complaints = list_resp.json()
    assert len(complaints) > 0
    ref_ids = [c["reference_id"] for c in complaints]
    assert created_data["reference_id"] in ref_ids

def test_welfare_assistance():
    payload = {
        "query": "Main ration card ke liye eligible hoon kya?",
        "language": "hi-IN"
    }
    resp = client.post("/api/welfare/analyze", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert "matched_scheme" in data
    assert "Ration Card" in data["matched_scheme"] or "Food Security" in data["matched_scheme"]
    assert "disclaimer" in data
