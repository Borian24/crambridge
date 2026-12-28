import os
from datetime import timedelta

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel
from sqlalchemy import select

from app.access import Database, Parent
from app.account_actions import email_action
from app.errors import validation_error_handler
from app.events import identify_request
from app.identity import AccountStatus, ParentLearnerLink, Role, User
from app.origins import BrowserOrigins
from app.routers import auth, availability, examples, notifications, offers, public_tutors, resources, tutor_profiles
from app.schemas.auth import EmailRequest
from app.exports import build_export

app = FastAPI(title="Crambridge API")
frontend_origin = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
browser_origins = [frontend_origin]

app.add_middleware(
    CORSMiddleware,
    allow_origins=browser_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)
app.add_middleware(BrowserOrigins, allowed=browser_origins)
app.middleware("http")(identify_request)

@app.get("/health")
def health():
    return {"status": "ok"}

app.add_exception_handler(RequestValidationError, validation_error_handler)
app.include_router(examples.router)
app.include_router(auth.router)
app.include_router(tutor_profiles.router)
app.include_router(availability.router)
app.include_router(offers.router)
app.include_router(notifications.router)
app.include_router(resources.router)
app.include_router(public_tutors.router)


@app.get("/users/me", response_model=auth.Account)
def own_account(user: auth.ActiveUser, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return auth.account_response(user)


@app.get("/users/me/export")
def export_own_data(user: auth.ActiveUser, db: Database, response: Response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Content-Disposition"] = 'attachment; filename="crambridge-export.json"'
    return build_export(db, user)


class LinkedChild(BaseModel):
    id: str
    name: str


@app.get("/users/me/children", response_model=list[LinkedChild])
def linked_children(parent: Parent, db: Database, response: Response):
    response.headers["Cache-Control"] = "no-store"
    children = db.execute(select(User.id_user, User.name).join(
        ParentLearnerLink, ParentLearnerLink.learner_id == User.id_user,
    ).where(
        ParentLearnerLink.parent_id == parent.id_user,
        ParentLearnerLink.verified_at.is_not(None),
        User.role == Role.LEARNER,
        User.status == AccountStatus.ACTIVE,
    ).order_by(User.name, User.id_user))
    return [LinkedChild(id=str(child.id_user), name=child.name) for child in children]


@app.post("/parents/children/link", status_code=202)
def resend_child_invitation(payload: EmailRequest, parent: Parent, db: Database):
    learner = db.scalar(select(User).join(
        ParentLearnerLink, ParentLearnerLink.learner_id == User.id_user,
    ).where(
        User.email == payload.email.lower(), User.role == Role.LEARNER,
        User.status.in_([AccountStatus.PENDING_EMAIL, AccountStatus.AWAITING_PARENT]),
        ParentLearnerLink.parent_email == parent.email,
        ParentLearnerLink.verified_at.is_(None),
    ))
    # Registration names the parent. Knowing a child's address cannot change that relationship.
    if learner is not None:
        email_action(
            db, learner, "approve_learner", parent.email, "Approve a Crambridge learner account",
            "/approve-learner", timedelta(days=7),
        )
    return {"message": "If a learner signed up with your email, a new approval link has been sent to you."}
