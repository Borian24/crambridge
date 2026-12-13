# Crambridge

Crambridge — A full-stack private tutoring and self-study marketplace built with React, TypeScript, FastAPI, and PostgreSQL. Developed by a team of 6 for the Software Engineering course at Wrocław University of Science and Technology (PWr).


## Running locally

### Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1        # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API: http://localhost:8000/health, docs: http://localhost:8000/docs

### Frontend (React + TypeScript)
```powershell
cd frontend
npm install
npm run dev
```
App: http://localhost:5173 (requires `frontend/.env.development` with `VITE_API_URL=http://localhost:8000`)
