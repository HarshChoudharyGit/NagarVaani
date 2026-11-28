# NagarVaani (नगरवाणी)
> *"Your Voice. Your Neighbourhood. Your City."*

NagarVaani is a voice-first civic assistance platform that enables Indian citizens to report local infrastructure problems (streetlights, garbage accumulation, road damage, water leakage, drainage) through natural conversations in Hindi, English, and Hinglish — evolved into an **AI-powered Civic Intelligence Platform** with photo evidence analysis, duplicate detection, transparent priority scoring, and intelligent department routing.

---

## 🏛️ Core Features

- **Voice-First Complaint Reporting**: Speak naturally using your browser microphone. Supports Hindi, English, and Hinglish speech recognition with live audio waveform and transcription.
- **AI Intent & Entity Extraction**: Integrates with Groq API (auto-discovers available model, e.g. `qwen/qwen3.8-27b`) to extract issue category, description, duration, landmark, and responsible municipal department.
- **Deterministic Offline Fallback**: Works completely offline or without API keys using rule-based word-boundary regex parsing so evaluation and demos never fail.
- **Conversational Clarification**: Intelligently detects missing information (e.g., landmark) and asks polite follow-up questions in the citizen's preferred language.
- **Location Verification & OpenStreetMap**: Request GPS coordinates with explicit user permission or enter landmark manually, visualized on an interactive OpenStreetMap interface.
- **Verbal Text-to-Speech Confirmation**: Reads out confirmation and reference ID aloud via SpeechSynthesis with Indian voice preference.
- **Persistent Tracking Dashboard**: Generates unique reference IDs (e.g., `NV-20261128-XXXX`), stores records in persistent SQLite, and provides status transition simulation.
- **Welfare Guidance Assistant**: Secondary module answering common questions on Ration Card, PMAY, PM-Kisan, and Ayushman Bharat with mandatory verification disclaimers.

---

## 🔬 Advanced Features (Civic Intelligence Expansion)

### Feature 1: Photo Evidence Analysis
- Upload JPG, PNG, or WEBP photographs of civic problems (max 8 MB).
- Validates file type and size on both frontend and backend.
- Attempts analysis via Groq Vision models when available.
- Falls back to genuine **Pillow perceptual heuristic classification** (luminosity, histogram, aspect ratio) — never pretends a text-only LLM can see images.
- Detects category from visual evidence (potholes, garbage, drainage, streetlight, water leakage).
- **Flags mismatches** between voice-reported category and photo-detected category for citizen review.
- Attaches evidence photograph to the complaint record.

### Feature 2: Community Pulse — Duplicate Detection
- Intelligent complaint clustering using **Union-Find** with compound similarity:
  - Jaccard + character n-gram text similarity.
  - Haversine geospatial distance when GPS coordinates are available.
  - Category matching.
- Threshold ≥ 0.65 for duplicate flagging (no auto-merge).
- Groups related complaints into issue clusters with citizen report counts.
- Displays clusters on the interactive OpenStreetMap.
- **Human-in-the-loop review table** shows flagged duplicate pairs with match confidence and algorithmic evidence.

### Feature 3: Intelligent Priority Scoring
- **Transparent deterministic priority engine** (not dependent on LLM):
  - Safety-critical keyword escalation (e.g., "accident", "danger", "khatra", "school", "hospital").
  - Category-specific hazard weighting (drainage/sewage → biohazard, potholes → vehicular accident).
  - Issue duration factor (weeks/months escalate score).
  - Community corroboration count (clustered reports boost priority).
  - Photo evidence verification bonus.
- Returns: priority level (low/medium/high/urgent), score out of 100, human-readable explanation, and transparent list of all scoring factors.

### Feature 4: Department Routing
- Configurable department mapping system:
  - Streetlight → Electrical & Public Lighting Department
  - Garbage → Solid Waste Management Department
  - Potholes → Public Works Department (PWD)
  - Water leakage → Jal Sansthan / Water Works
  - Drainage → Drainage & Sewerage Board
  - Sanitation → Health & Sanitation Department
  - Other → Municipal Administration / Grievance Redressal Cell
- Returns recommended department, sub-division, contact officer, SLA target hours, and routing reason.
- **Clearly labeled as simulated** until authorized municipal ERP integration exists.

### Feature 5: Community Pulse Dashboard
- Professional analytics dashboard with:
  - Total complaints, issue clusters, potential duplicates, and high-priority complaint counts.
  - Issue category distribution with percentage bar charts.
  - Locality-wise grievance density ranking.
  - Interactive OpenStreetMap with cluster markers.
  - Corroborating complaint detail inspector per cluster.
  - Duplicate review queue with algorithmic match evidence.
- Uses actual database data; demo seed data is **clearly labeled** as `demo_seed_data`.

---

## 🎨 Civic-Tech Design System

NagarVaani adheres strictly to an editorial, minimal Indian civic-tech visual identity:
- **Primary Green**: `#183A35` (Deep Civic Pine)
- **Background**: `#F6F5F0` (Linen / Warm Off-White)
- **Secondary**: `#D9E8DF` (Soft Sage)
- **Accent**: `#D18A48` (Terracotta Amber)
- **Charcoal**: `#242A27`
- **Typography**: Inter & Manrope
- Minimal animations, clean rounded cards, forest-and-terracotta palette. No generic AI dashboard aesthetics.

---

## 🚀 Quick Start with Docker Compose

The evaluator can run the entire platform with one single command:

```bash
docker compose up --build
```

- **Frontend**: Accessible on [http://localhost:3000](http://localhost:3000)
- **Backend**: Accessible on [http://localhost:8000](http://localhost:8000)
- **API Docs (Swagger)**: [http://localhost:8000/docs](http://localhost:8000/docs)

*Note: No `.env` file or API key is mandatory. The application starts up and functions seamlessly out-of-the-box in deterministic mode.*

---

## 💻 Local Development Setup

### Backend (FastAPI + SQLite + Groq)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Run tests:
```powershell
pytest -v
```

### Frontend (React + Vite + TypeScript + Tailwind CSS)
```powershell
cd frontend
npm install
npm run dev
```

### Environment Variables (Optional)
Create a `.env` file in the project root:
```
GROQ_API_KEY=gsk_your_key_here
GROQ_MODEL=qwen/qwen3.8-27b
```
If no API key is provided, all features work via deterministic fallback engines.

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|:-------|:---------|:------------|
| GET | `/api/health` | Backend health check with Groq status |
| POST | `/api/complaints/analyze` | AI intent extraction from voice transcript |
| POST | `/api/complaints/upload-photo` | Photo evidence validation & vision analysis |
| POST | `/api/complaints/calculate-priority` | Deterministic priority scoring & department routing |
| POST | `/api/complaints` | Create complaint record |
| GET | `/api/complaints` | List complaints (with filters) |
| GET | `/api/complaints/{id}` | Get complaint details with status history |
| PATCH | `/api/complaints/{id}/status` | Update complaint status |
| POST | `/api/welfare/analyze` | Welfare scheme guidance |
| GET | `/api/community-pulse/analytics` | Community Pulse dashboard data |
| GET | `/api/community-pulse/clusters` | Duplicate detection clusters |
| POST | `/api/community-pulse/seed-demo-data` | Seed demo complaints for evaluation |

---

## 🧪 Test Suite

12 automated backend tests covering:
- Health check with Groq configuration
- AI analysis across 5 complaint categories (Streetlight, Garbage, Road Damage, Water, Drainage)
- Complaint persistence and retrieval
- Welfare scheme guidance
- Photo upload, validation, and category mismatch detection
- Clustering service duplicate detection
- Priority scoring engine
- Department routing

```powershell
cd backend
.\venv\Scripts\pytest -v
```

---

## 🎬 3-Minute Demonstration Script

| Time | Action | Screen |
| :--- | :--- | :--- |
| **0:00–0:20** | Introduce NagarVaani: solving complex municipal forms with voice. | Landing Page |
| **0:20–0:50** | Speak: *"Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai."* | Voice Assistant |
| **0:50–1:20** | Show AI extraction, priority scoring (score/100 + factors), and department routing card. | Review Screen |
| **1:20–1:50** | Upload photo evidence, demonstrate category mismatch detection, verify on map. | Review Screen |
| **1:50–2:10** | Confirm complaint, hear TTS reference ID, see simulated disclaimer. | Confirmation |
| **2:10–2:30** | Open Community Pulse: show clusters, duplicate detection table, analytics. | Community Pulse |
| **2:30–2:50** | Open Tracking Dashboard, filter by ID, simulate status progression. | Tracking |
| **2:50–3:00** | Conclude with welfare assistant and future municipal integration roadmap. | Welfare / Home |

---

## 📄 License & Hackathon Notice
Created for the Civic Tech Hackathon. All municipal status updates and department routing assignments in this prototype are designated as `demo_submission` simulated workflows. No actual municipal dispatch is triggered.
