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

## Local accounts

Set `AUTH_JWT_SECRET` in your local `.env` to a random secret as shown in
`.env.example`. Run the Alembic upgrade before registering an account.
When running the API directly with Uvicorn, load the same settings into its
environment and use `127.0.0.1` for `SMTP_HOST` and your local PostgreSQL host
and port for `DATABASE_URL`.

The Compose stack includes Mailpit at [localhost:8025](http://localhost:8025).
Open that inbox to retrieve verification, parental approval and account recovery
links. Use an SMTP server with STARTTLS for normal delivery. Configure
`FRONTEND_URL` to match the browser application.

An operator with backend shell access can invite a moderator:

```powershell
docker compose exec backend python -m app.invite_moderator moderator@example.com "Demo Moderator"
```

Set `VITE_TERMS_URL`, `VITE_PRIVACY_URL` and `VITE_SUPPORT_URL` in the frontend
environment when those destinations are available.

## Private uploads

The storage service uses a private Cloudflare R2 bucket configured with the
`R2_*` environment variables. It validates PDF, PNG and JPEG content before
uploading. The default `UPLOAD_MAX_BYTES` is exactly 25,000,000 bytes inclusive.
Feature code must check ownership of the associated record before calling
`store_upload`. An interrupted upload stays unavailable and can be identified
by its database status.

Run `docker compose exec backend python -m app.cleanup_uploads` to remove up to
100 unreferenced uploads at least 24 hours old. Failed removals record a retry
time. Attached files and files still referenced by tutor profiles or
qualifications are retained.

## Database backups

The Compose backup service runs daily at 02:00 UTC while the stack is running.
It writes PostgreSQL custom-format archives under `/backups` in the
`db-backups` volume. Preserve that volume and copy the archives to separate,
access-controlled storage if the deployment must recover from host loss.

```powershell
docker compose run --rm db-backup once
docker compose logs db-backup
```

The job output records the UTC completion time and archive path or the stage
that failed. Each run verifies the archive with `pg_restore --list` before
publishing it. A failure leaves earlier archives intact. For a recovery drill,
copy a completed archive and restore it into a separate empty database before
comparing records.
