import os
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import uuid4

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.account_actions import refresh_account_gate
from app.db import get_db
from app.identity import AccountStatus, AuthSession, Role, User

Database = Annotated[Session, Depends(get_db, scope="function")]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]
SESSION_LIFETIME = timedelta(hours=12)
REMEMBERED_SESSION_LIFETIME = timedelta(days=14)


def signing_key() -> str:
    key = os.getenv("AUTH_JWT_SECRET", "")
    if len(key.encode()) < 32:
        raise HTTPException(503, "Sign-in is unavailable.")
    return key


def start_session(db: Session, user: User, remember: bool) -> str:
    session_id = uuid4().hex
    now = datetime.now(UTC)
    lifetime = REMEMBERED_SESSION_LIFETIME if remember else SESSION_LIFETIME
    expires = now + lifetime
    token = jwt.encode(
        {"sub": str(user.id_user), "jti": session_id, "iat": now, "exp": expires, "aud": "crambridge"},
        signing_key(), algorithm="HS256",
    )
    db.add(AuthSession(id_session=session_id, user_id=user.id_user, expires_at=expires))
    return token


def invalid_session() -> HTTPException:
    return HTTPException(401, "Sign in to continue.", headers={"WWW-Authenticate": "Bearer"})


def current_session(db: Database, bearer: Bearer) -> AuthSession:
    if bearer is None:
        raise invalid_session()
    try:
        claims = jwt.decode(
            bearer.credentials, signing_key(), algorithms=["HS256"], audience="crambridge",
            options={"require": ["sub", "jti", "iat", "exp", "aud"]},
        )
    except jwt.InvalidTokenError as exc:
        raise invalid_session() from exc
    # Deleting this row at sign-out revokes the token before it expires.
    session = db.scalar(select(AuthSession).where(
        AuthSession.id_session == claims["jti"], AuthSession.expires_at > datetime.now(UTC),
    ))
    if session is None or str(session.user_id) != claims["sub"]:
        raise invalid_session()
    return session


LoginSession = Annotated[AuthSession, Depends(current_session)]


def current_user(db: Database, session: LoginSession) -> User:
    user = db.get(User, session.user_id)
    if user is None:
        raise invalid_session()
    refresh_account_gate(db, user)
    if user.status != AccountStatus.ACTIVE or user.email_verified_at is None:
        raise HTTPException(403, "This account cannot access protected features.")
    return user


ActiveUser = Annotated[User, Depends(current_user)]


def require_roles(*roles: Role):
    def check(user: ActiveUser) -> User:
        if user.role not in roles:
            raise HTTPException(403, "This action is unavailable for your role.")
        return user

    return check


Tutor = Annotated[User, Depends(require_roles(Role.TUTOR))]
Parent = Annotated[User, Depends(require_roles(Role.PARENT))]
