import os
import secrets
import smtplib
import ssl
from datetime import UTC, date, datetime, timedelta
from email.message import EmailMessage
from hashlib import sha256
from urllib.parse import urlencode
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.events import provider_event
from app.identity import AccountStatus, AccountToken, ParentLearnerLink, Role, User


def today() -> date:
    return datetime.now(ZoneInfo("Europe/Warsaw")).date()


def is_under_13(birth_date: date | None) -> bool:
    if birth_date is None:
        return False
    current = today()
    years = current.year - birth_date.year
    if (current.month, current.day) < (birth_date.month, birth_date.day):
        years -= 1
    return years < 13


def refresh_account_gate(db: Session, user: User) -> None:
    if user.email_verified_at is None or user.status not in (
        AccountStatus.PENDING_EMAIL, AccountStatus.AWAITING_PARENT, AccountStatus.ACTIVE,
    ):
        return
    # Email verification and parental approval are separate steps.
    if user.role == Role.LEARNER and is_under_13(user.birth_date):
        link = db.get(ParentLearnerLink, user.id_user)
        if link is None or link.parent_id is None or link.verified_at is None:
            user.status = AccountStatus.AWAITING_PARENT
            return
    user.status = AccountStatus.ACTIVE


def send_mail(recipient: str, subject: str, body: str) -> None:
    operation_id = uuid4().hex
    host = os.getenv("SMTP_HOST")
    sender = os.getenv("SMTP_FROM")
    if not host or not sender:
        provider_event("smtp", "send_mail", "unavailable", operation_id)
        raise HTTPException(503, "Email delivery is unavailable.")
    message = EmailMessage()
    message["From"] = sender
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=5) as smtp:
            if os.getenv("SMTP_STARTTLS", "true").lower() == "true":
                smtp.starttls(context=ssl.create_default_context())
            if os.getenv("SMTP_USERNAME"):
                smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
            smtp.send_message(message)
    except (OSError, ValueError, KeyError) as exc:
        provider_event("smtp", "send_mail", "failed", operation_id)
        raise HTTPException(503, "Email delivery is unavailable.") from exc
    provider_event("smtp", "send_mail", "sent", operation_id)


def email_action(
    db: Session, user: User, purpose: str, recipient: str,
    subject: str, path: str, lifetime: timedelta,
) -> None:
    token = secrets.token_urlsafe(32)
    db.add(AccountToken(
        user_id=user.id_user, purpose=purpose, token_digest=sha256(token.encode()).hexdigest(),
        expires_at=datetime.now(UTC) + lifetime,
    ))
    db.flush()
    origin = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
    # A fragment keeps the token out of HTTP request paths and referrers.
    send_mail(recipient, subject, f"{subject}\n\n{origin}{path}#{urlencode({'token': token})}")


def redeem_action(db: Session, token: str, purpose: str) -> User:
    digest = sha256(token.encode()).hexdigest()
    now = datetime.now(UTC)
    user_id = db.scalar(select(AccountToken.user_id).where(
        AccountToken.token_digest == digest, AccountToken.purpose == purpose,
    ))
    if user_id is None:
        raise HTTPException(400, "Invalid or expired link.")
    # Lock the account first so two requests cannot redeem the same link.
    user = db.scalar(select(User).where(User.id_user == user_id).with_for_update())
    action = db.scalar(select(AccountToken).where(
        AccountToken.token_digest == digest,
        AccountToken.purpose == purpose,
        AccountToken.expires_at > now,
        AccountToken.consumed_at.is_(None),
    ).with_for_update())
    if user is None or action is None:
        raise HTTPException(400, "Invalid or expired link.")
    action.consumed_at = now
    return user
