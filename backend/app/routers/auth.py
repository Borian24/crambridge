from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError

from app.access import ActiveUser, Database, LoginSession, require_roles, start_session
from app.account_actions import email_action, is_under_13, redeem_action, refresh_account_gate, today
from app.errors import VALIDATION_ERROR_RESPONSE, field_error
from app.identity import AccountStatus, AccountToken, AuthSession, ParentLearnerLink, Role, User, UserLibrary, password_hash
from app.schemas.auth import Account, EmailRequest, EmailToken, Login, Registration, SessionResponse, SetPassword

router = APIRouter(prefix="/auth", tags=["auth"], responses=VALIDATION_ERROR_RESPONSE)
DUMMY_HASH = password_hash.hash("Placeholder credential")


def account_response(user: User) -> Account:
    return Account(id=str(user.id_user), name=user.name, email=user.email, role=user.role, status=user.status)


@router.post("/register", status_code=201, response_model=Account)
def register(payload: Registration, db: Database):
    learner = payload.role == Role.LEARNER
    if learner and (payload.birth_date is None or payload.birth_date > today()):
        return field_error("birth_date", "invalid_birth_date", "Enter a valid date of birth.")
    underage = learner and is_under_13(payload.birth_date)
    if underage and (not payload.parent_email or payload.parent_email.lower() == payload.email.lower()):
        return field_error("parent_email", "parent_email_required", "Enter a distinct parent email.")

    email = payload.email.lower()
    user = User(
        name=payload.name,
        email=email,
        password_hash=password_hash.hash(payload.password),
        role=payload.role,
        birth_date=payload.birth_date if learner else None,
    )
    try:
        db.add(user)
        db.flush()
        if user.role == Role.LEARNER:
            db.add(UserLibrary(learner_id=user.id_user))
        if underage:
            db.add(ParentLearnerLink(learner_id=user.id_user, parent_email=payload.parent_email.lower()))
        db.flush()
    except IntegrityError:
        db.rollback()
        if db.scalar(select(User.id_user).where(User.email == email)) is None:
            raise
        return field_error("email", "duplicate_email", "An account with this email already exists.")
    email_action(db, user, "verify_email", user.email, "Verify your Crambridge email", "/verify-email", timedelta(days=1))
    if underage:
        email_action(
            db, user, "approve_learner", payload.parent_email.lower(),
            "Approve a Crambridge learner account", "/approve-learner", timedelta(days=7),
        )
    return account_response(user)


@router.post("/verify-email", response_model=Account)
def verify_email(payload: EmailToken, db: Database):
    user = redeem_action(db, payload.token, "verify_email")
    if user.status != AccountStatus.PENDING_EMAIL:
        raise HTTPException(400, "Invalid or expired link.")
    user.email_verified_at = datetime.now(UTC)
    refresh_account_gate(db, user)
    return account_response(user)


@router.post("/approve-learner", status_code=204)
def approve_learner(payload: EmailToken, db: Database, parent: Annotated[User, Depends(require_roles(Role.PARENT))]):
    learner = redeem_action(db, payload.token, "approve_learner")
    link = db.get(ParentLearnerLink, learner.id_user)
    if link is None or link.parent_email != parent.email or link.verified_at is not None:
        raise HTTPException(400, "This invitation is unavailable for your account.")
    link.parent_id = parent.id_user
    link.verified_at = datetime.now(UTC)
    refresh_account_gate(db, learner)


@router.post("/login", response_model=SessionResponse)
def login(payload: Login, db: Database, response: Response):
    user = db.scalar(select(User).where(User.email == payload.email.lower()).with_for_update())
    stored_hash = user.password_hash if user else None
    valid = password_hash.verify(payload.password, stored_hash or DUMMY_HASH)
    if not valid or stored_hash is None:
        raise HTTPException(401, "Email or password is incorrect.")
    refresh_account_gate(db, user)
    if user.status == AccountStatus.PENDING_EMAIL:
        raise HTTPException(403, "Verify your email before signing in.")
    if user.status == AccountStatus.AWAITING_PARENT:
        raise HTTPException(403, "Your parent must approve your account before you can sign in.")
    if user.status != AccountStatus.ACTIVE or user.email_verified_at is None:
        raise HTTPException(403, "This account cannot sign in.")
    response.headers["Cache-Control"] = "no-store"
    return SessionResponse(access_token=start_session(db, user, payload.remember), user=account_response(user))


@router.post("/logout", status_code=204)
def logout(db: Database, session: LoginSession):
    db.delete(session)


@router.get("/tutor-access", response_model=Account)
def tutor_access(user: Annotated[User, Depends(require_roles(Role.TUTOR))]):
    return account_response(user)


@router.get("/moderator-access", response_model=Account)
def moderator_access(user: Annotated[User, Depends(require_roles(Role.MODERATOR))]):
    return account_response(user)


@router.post("/forgot-password", status_code=202)
def forgot_password(payload: EmailRequest, db: Database):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user and user.password_hash and user.status in (
        AccountStatus.ACTIVE, AccountStatus.PENDING_EMAIL, AccountStatus.AWAITING_PARENT,
    ):
        try:
            email_action(
                db, user, "reset_password", user.email,
                "Reset your Crambridge password", "/reset-password", timedelta(hours=1),
            )
        except HTTPException as exc:
            if exc.status_code != 503:
                raise
            db.rollback()
    return {"message": "If this email has an account, you will receive a reset link."}


@router.post("/reset-password", status_code=204)
def reset_password(payload: SetPassword, db: Database):
    user = redeem_action(db, payload.token, "reset_password")
    if user.status not in (AccountStatus.ACTIVE, AccountStatus.PENDING_EMAIL, AccountStatus.AWAITING_PARENT):
        raise HTTPException(400, "Invalid or expired link.")
    user.password_hash = password_hash.hash(payload.password)
    db.execute(update(AccountToken).where(
        AccountToken.user_id == user.id_user,
        AccountToken.purpose == "reset_password",
        AccountToken.consumed_at.is_(None),
    ).values(consumed_at=datetime.now(UTC)))
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id_user))


@router.post("/accept-moderator", response_model=Account)
def accept_moderator(payload: SetPassword, db: Database):
    user = redeem_action(db, payload.token, "invite_moderator")
    if user.role != Role.MODERATOR or user.status != AccountStatus.PENDING_EMAIL or user.password_hash:
        raise HTTPException(400, "Invalid or expired link.")
    user.password_hash = password_hash.hash(payload.password)
    user.email_verified_at = datetime.now(UTC)
    refresh_account_gate(db, user)
    return account_response(user)
