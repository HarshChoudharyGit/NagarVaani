# NagarVaani (नगरवाणी)
> *"Your Voice. Your Neighbourhood. Your City."*

NagarVaani is a voice-first civic assistance platform that enables Indian citizens to report local infrastructure problems (streetlights, garbage accumulation, road damage, water leakage, drainage) through natural conversations in Hindi, English, and Hinglish.

---

## 🏛️ Key Features

- **Voice-First Complaint Reporting**: Speak naturally using your browser microphone. Supports Hindi, English, and Hinglish speech recognition with live transcription.
- **AI Intent & Entity Extraction**: Integrates with Groq API (e.g. `llama-3.3-70b-versatile`) to extract issue category, description, duration, landmark, and responsible municipal department.
- **Deterministic Offline Fallback**: Works completely offline or without API keys using rule-based parsing so evaluation and demos never fail.
- **Conversational Clarification**: Intelligently detects missing information (e.g., landmark) and asks polite follow-up questions in the citizen's preferred language.
- **Location Verification & OpenStreetMap**: Request GPS coordinates with explicit user permission or enter landmark manually, visualized on an OpenStreetMap interface.
- **Verbal Text-to-Speech Confirmation**: Reads out confirmation and reference ID aloud via SpeechSynthesis.
- **Persistent Tracking Dashboard**: Generates unique reference IDs (e.g., `NV-20261128-XXXX`), stores records in persistent SQLite, and provides an evaluator status transition tool.
- **Welfare Guidance Assistant**: Secondary module answering common questions on Ration Card, PMAY, PM-Kisan, and Ayushman Bharat with mandatory verification disclaimers.

---

## 🎨 Civic-Tech Design System

NagarVaani adheres strictly to an editorial, minimal Indian civic-tech visual identity:
- **Primary Green**: `#183A35` (Deep Civic Pine)
- **Background**: `#F6F5F0` (Linen / Warm Off-White)
- **Secondary**: `#D9E8DF` (Soft Sage)
- **Accent**: `#D18A48` (Terracotta Amber)
- **Typography**: Inter & Manrope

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

---

## 🎬 3-Minute Demonstration Script

| Time | Action | Screen |
| :--- | :--- | :--- |
| **0:00–0:25** | Introduce the problem with complex English municipal forms. | Landing Page |
| **0:25–0:55** | Speak: *"Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai."* | Voice Assistant |
| **0:55–1:35** | Demonstrate AI extraction, landmark recognition, and OpenStreetMap pin. | Review Screen |
| **1:35–2:15** | Confirm complaint, display unique reference ID (`NV-...`), and hear voice readout. | Confirmation |
| **2:15–2:40** | Open Tracking Dashboard, filter by ID, and simulate status progression. | Tracking |
| **2:40–3:00** | Conclude with welfare scheme assistant and municipal integration roadmap. | Welfare / Home |

---

## 📄 License & Hackathon Notice
Created for the Civic Tech Hackathon. All municipal status updates in this prototype are designated as `demo_submission` simulated workflows.
