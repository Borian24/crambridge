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

## Quick start with Docker (backend + database)
```powershell
copy .env.example .env        # Linux/macOS: cp .env.example .env
docker compose up --build
```
API: http://localhost:8000/health
Stop: `Ctrl+C`, then `docker compose down` (add `-v` to wipe the database).

## Free accounts and paid-service substitutes used in development
| Service | What we use in development | Cost |
|---|---|---|
| PostgreSQL | Local Docker container (`postgres:16`) instead of a hosted database | 0 PLN |
| Stripe | Test mode (`sk_test_` keys, test cards such as `4242 4242 4242 4242`) | 0 PLN, no real charges |
| Zoom | Free Basic account + free Zoom Marketplace developer app | 0 PLN |
| Google Calendar API | Google Cloud project with no billing account, OAuth app in Testing mode | 0 PLN |
| Cloudflare R2 | Free tier (or a local S3-compatible substitute such as MinIO) | 0 PLN within free tier |

## Verifying the development bill stays at 0 PLN
- `.env.example` contains no credentials; live keys are never committed (`git grep sk_live_` returns nothing).
- Stripe Dashboard: "Test mode" is on and all keys start with `sk_test_`.
- Zoom: Account → Plans & Billing shows the free Basic plan.
- Google Cloud Console: Billing → the project has no linked billing account.
- Cloudflare Dashboard: R2 → usage stays within the free tier limits.

## Database migrations (Alembic)
```powershell
docker compose exec backend alembic upgrade head                      # apply migrations
docker compose exec backend alembic revision --autogenerate -m "msg"  # new migration from models
docker compose exec backend alembic downgrade -1                      # undo last migration
```
Tests: `docker compose exec backend pytest`