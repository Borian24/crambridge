from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import account_actions
from app.availability import AvailabilitySlot
from app.db import engine, get_db
from app.identity import AccountToken, User, UserLibrary, password_hash
from app.invite_moderator import main as invite_moderator
from app.main import app
from app.notifications import Notification
from app.offers import TutoringOffer
from app.storage import StoredFile

PASSWORD = "a test passphrase"
KEY = "a-long-key-for-the-isolated-identity-tests"


@pytest.fixture
def identity(monkeypatch):
    emails = []
    monkeypatch.setenv("AUTH_JWT_SECRET", KEY)
    monkeypatch.setattr(account_actions, "send_mail", lambda *message: emails.append(message))
    with engine.connect() as connection, connection.begin() as transaction:
        def db_override():
            with Session(bind=connection, join_transaction_mode="create_savepoint") as session:
                try:
                    yield session
                    session.commit()
                except Exception:
                    session.rollback()
                    raise

        app.dependency_overrides[get_db] = db_override
        try:
            with TestClient(app) as client:
                yield client, connection, emails
        finally:
            app.dependency_overrides.pop(get_db)
            transaction.rollback()


def register(client, email, role="learner", **extra):
    birth_date = {"birth_date": "2000-01-01"} if role == "learner" else {}
    return client.post("/auth/register", json={
        "name": " Fictional Account ", "role": role, "email": email, "password": PASSWORD,
        **birth_date, **extra,
    })


def token_from(email):
    link = email[2].splitlines()[-1]
    return parse_qs(urlsplit(link).fragment)["token"][0]


def sign_in(client, email, password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def bearer(session_response):
    assert session_response.status_code == 200, session_response.text
    return {"Authorization": f"Bearer {session_response.json()['access_token']}"}


def test_registration_normalizes_email_and_creates_one_library(identity):
    client, connection, emails = identity
    created = register(client, "  Learner@Example.COM  ")
    assert created.status_code == 201, created.text
    assert created.json()["status"] == "pending_email_verification"
    duplicate = register(client, " learner@example.com ")
    assert duplicate.status_code == 422
    assert duplicate.json()["error"]["fields"][0]["path"] == "body.email"
    short = register(client, "another@example.com", password="short")
    assert short.status_code == 422
    assert short.json()["error"]["fields"][0]["path"] == "body.password"
    assert register(client, "fake-mod@example.com", "moderator").status_code == 422
    user_id, stored_hash = connection.execute(
        select(User.id_user, User.password_hash).where(User.email == "learner@example.com")
    ).one()
    assert password_hash.verify(PASSWORD, stored_hash)
    assert stored_hash != PASSWORD
    assert connection.execute(select(UserLibrary.learner_id).where(UserLibrary.learner_id == user_id)).one()
    assert len(emails) == 1
    assert emails[0][0] == "learner@example.com"


def test_verification_role_enforcement_and_logout(identity):
    client, connection, emails = identity
    assert register(client, "tutor@example.com", "tutor").status_code == 201
    assert sign_in(client, "tutor@example.com").status_code == 403
    token = token_from(emails[-1])
    assert client.post("/auth/verify-email", json={"token": token}).json()["status"] == "active"
    assert client.post("/auth/verify-email", json={"token": token}).status_code == 400
    assert client.post("/auth/verify-email", json={"token": "unknown"}).status_code == 400
    tutor = sign_in(client, "tutor@example.com")
    tutor_headers = bearer(tutor)
    assert client.get("/auth/tutor-access", headers=tutor_headers).status_code == 200
    assert client.get("/auth/tutor-access").status_code == 401
    claims = jwt.decode(tutor.json()["access_token"], KEY, algorithms=["HS256"], audience="crambridge")
    claims["exp"] = datetime.now(UTC) - timedelta(seconds=1)
    expired_jwt = jwt.encode(claims, KEY, algorithm="HS256")
    assert client.get("/users/me", headers={"Authorization": f"Bearer {expired_jwt}"}).status_code == 401
    assert register(client, "learner@example.com").status_code == 201
    assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    assert client.get("/auth/tutor-access", headers=bearer(sign_in(client, "learner@example.com"))).status_code == 403
    assert client.post("/auth/logout", headers=tutor_headers).status_code == 204
    assert client.get("/users/me", headers=tutor_headers).status_code == 401
    assert register(client, "expired@example.com", "parent").status_code == 201
    connection.execute(AccountToken.__table__.update().where(
        AccountToken.user_id == select(User.id_user).where(User.email == "expired@example.com").scalar_subquery()
    ).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
    assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 400


def test_underage_learner_requires_intended_verified_parent(identity, monkeypatch):
    client, _, emails = identity
    monkeypatch.setattr(account_actions, "today", lambda: datetime(2026, 12, 14).date())
    assert register(client, "minor@example.com", birth_date="2013-12-15").status_code == 422
    registration = register(
        client, "minor@example.com", birth_date="2013-12-15", parent_email="parent@example.com",
    )
    assert registration.status_code == 201
    child = {"id": registration.json()["id"], "name": registration.json()["name"]}
    verify, invite = map(token_from, emails[-2:])
    assert client.post("/auth/verify-email", json={"token": verify}).json()["status"] == "awaiting_parent_link"
    assert sign_in(client, "minor@example.com").status_code == 403
    for email, expected in [("other@example.com", 400), ("parent@example.com", 204)]:
        assert register(client, email, "parent").status_code == 201
        assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
        headers = bearer(sign_in(client, email))
        assert client.get("/users/me/children", headers=headers).json() == []
        sent = len(emails)
        assert client.post("/parents/children/link", json={"email": "minor@example.com"}, headers=headers).status_code == 202
        assert len(emails) == sent + (1 if expected == 204 else 0)
        if expected == 204:
            assert emails[-1][0] == email
            invite = token_from(emails[-1])
        assert client.post("/auth/approve-learner", json={"token": invite}, headers=headers).status_code == expected
        assert client.get("/users/me/children", headers=headers).json() == ([child] if expected == 204 else [])
    assert sign_in(client, "minor@example.com").status_code == 200
    assert client.get("/users/me/children", headers=bearer(sign_in(client, "minor@example.com"))).status_code == 403
    assert register(client, "birthday@example.com", birth_date="2013-12-14").status_code == 201
    assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).json()["status"] == "active"


def test_reset_password_is_single_use_and_revokes_existing_sessions(identity):
    client, _, emails = identity
    assert register(client, "parent@example.com", "parent").status_code == 201
    assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    existing_session = bearer(sign_in(client, "parent@example.com"))
    known = client.post("/auth/forgot-password", json={"email": "parent@example.com"})
    unknown = client.post("/auth/forgot-password", json={"email": "unknown@example.com"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    reset = {"token": token_from(emails[-1]), "password": "a new test passphrase"}
    assert client.post("/auth/reset-password", json=reset).status_code == 204
    assert client.post("/auth/reset-password", json=reset).status_code == 400
    assert client.get("/users/me", headers=existing_session).status_code == 401
    assert sign_in(client, "parent@example.com").status_code == 401
    assert sign_in(client, "parent@example.com", reset["password"]).status_code == 200


def test_only_operator_invitation_can_activate_moderator(identity, monkeypatch):
    client, connection, emails = identity
    from app import invite_moderator as command
    from sqlalchemy.orm import sessionmaker

    monkeypatch.setattr(
        command, "SessionLocal", sessionmaker(bind=connection, join_transaction_mode="create_savepoint"),
    )
    monkeypatch.setattr("sys.argv", ["invite_moderator", "moderator@example.com", "Fictional Moderator"])
    invite_moderator()
    assert sign_in(client, "moderator@example.com").status_code == 401
    payload = {"token": token_from(emails[-1]), "password": PASSWORD}
    assert client.post("/auth/accept-moderator", json=payload).status_code == 200
    assert client.post("/auth/accept-moderator", json=payload).status_code == 400
    headers = bearer(sign_in(client, "moderator@example.com"))
    assert client.get("/auth/moderator-access", headers=headers).status_code == 200


def test_tutor_profile_is_persisted_and_private_files_are_owned(identity):
    client, connection, emails = identity
    for email in ("tutor-one@example.com", "tutor-two@example.com"):
        assert register(client, email, "tutor").status_code == 201
        assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    tutor = sign_in(client, "tutor-one@example.com")
    headers = bearer(tutor)
    tutor_id = int(tutor.json()["user"]["id"])
    proof_id = connection.execute(StoredFile.__table__.insert().values(
        uploader_id=tutor_id, object_key="owned-test-proof", file_name="proof.pdf",
        media_type="application/pdf", size_bytes=100, status="available",
    ).returning(StoredFile.id_stored_file)).scalar_one()
    profile_url = "/tutors/me/profile"
    payload = {
        "experience_description": "Calculus and algebra",
        "qualifications": [{"label": "Mathematics degree", "proof_file_id": proof_id}],
    }
    saved = client.put(profile_url, json=payload, headers=headers)
    assert saved.status_code == 200, saved.text
    assert "object_key" not in saved.text
    assert saved.json()["qualifications"][0]["proof_file_name"] == "proof.pdf"
    assert client.post("/auth/logout", headers=headers).status_code == 204
    headers = bearer(sign_in(client, "tutor-one@example.com"))
    assert client.get(profile_url, headers=headers).json() == saved.json()
    edited = saved.json()
    edited["experience_description"] = "Six years teaching"
    assert client.put(profile_url, json=edited, headers=headers).json()["id"] == saved.json()["id"]
    other = bearer(sign_in(client, "tutor-two@example.com"))
    assert client.put(profile_url, json=payload, headers=other).status_code == 422
    assert client.get(profile_url, headers=other).json() is None
    assert client.get(profile_url).status_code == 401


def test_tutor_availability_rejects_conflicts_and_protects_occupied_slots(identity):
    client, connection, emails = identity
    for email in ("schedule@example.com", "another-schedule@example.com"):
        assert register(client, email, "tutor").status_code == 201
        assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    owner = sign_in(client, "schedule@example.com")
    headers = bearer(owner)
    other = bearer(sign_in(client, "another-schedule@example.com"))
    tutor_id = owner.json()["user"]["id"]
    url = "/tutors/me/availability"
    start = datetime.now(UTC) + timedelta(days=2)
    payload = {"starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=1)).isoformat()}
    assert client.post(url, json={**payload, "ends_at": payload["starts_at"]}, headers=headers).status_code == 422
    created = client.post(url, json=payload, headers=headers)
    assert created.status_code == 201, created.text
    slot_id = created.json()["id"]
    assert client.post(url, json=payload, headers=headers).status_code == 409
    assert client.put(f"{url}/{slot_id}", json=payload, headers=other).status_code == 404
    updated = {**payload, "ends_at": (start + timedelta(hours=2)).isoformat()}
    assert client.put(f"{url}/{slot_id}", json=updated, headers=headers).status_code == 200
    public = f"/tutors/{tutor_id}/availability"
    assert client.get(public).json()[0]["id"] == slot_id
    connection.execute(AvailabilitySlot.__table__.update().where(
        AvailabilitySlot.id_availability_slot == slot_id,
    ).values(status="reserved"))
    assert client.delete(f"{url}/{slot_id}", headers=headers).status_code == 409
    assert client.get(public).json() == []
    assert client.get(url, headers=headers).json()[0]["status"] == "reserved"
    connection.execute(AvailabilitySlot.__table__.update().where(
        AvailabilitySlot.id_availability_slot == slot_id,
    ).values(status="free"))
    assert client.delete(f"{url}/{slot_id}", headers=headers).status_code == 204
    assert client.get(url, headers=headers).json() == []
    following_week = {
        "starts_at": (start + timedelta(days=7)).isoformat(),
        "ends_at": (start + timedelta(days=7, hours=1)).isoformat(),
    }
    batch = f"{url}/batch"
    assert client.post(batch, json={"windows": [payload, payload]}, headers=headers).status_code == 409
    assert client.get(url, headers=headers).json() == []
    assert client.post(batch, json={"windows": [payload, following_week]}, headers=headers).status_code == 201
    assert len(client.get(url, headers=headers).json()) == 2


def test_tutor_can_reopen_only_their_own_draft_offer(identity):
    client, connection, emails = identity
    for email in ("offer-one@example.com", "offer-two@example.com"):
        assert register(client, email, "tutor").status_code == 201
        assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    owner_session = sign_in(client, "offer-one@example.com")
    owner = bearer(owner_session)
    other = bearer(sign_in(client, "offer-two@example.com"))
    for headers in (owner, other):
        assert client.put("/tutors/me/profile", json={}, headers=headers).status_code == 200
    choices = client.get("/catalogue/lesson-options").json()
    draft = {
        "title": "Intensive algebra", "description": "Review quadratic equations",
        "subject_ids": [choices["subjects"][0]["id"]],
        "education_level_id": choices["levels"][0]["id"],
        "lesson_format": "online", "hourly_price_amount": "65.50",
        "lesson_conditions": "Bring a calculator",
    }
    offers = "/tutors/me/offers"
    saved = client.post(offers, json=draft, headers=owner)
    assert saved.status_code == 201, saved.text
    location = f"{offers}/{saved.json()['id']}"
    assert client.get(location, headers=owner).json() == saved.json()
    changed = client.put(location, json={**draft, "hourly_price_amount": "80.20"}, headers=owner)
    assert changed.status_code == 200
    assert changed.json() == {**saved.json(), "hourly_price_amount": "80.20"}
    for invalid in ({"hourly_price_amount": "-1"}, {"lesson_format": "video"}):
        assert client.put(location, json={**draft, **invalid}, headers=owner).status_code == 422
    assert client.put(location, json=draft, headers=other).status_code == 404
    assert client.delete(location, headers=other).status_code == 404
    assert client.post(offers, json={}, headers=owner).status_code == 201
    offer_id = saved.json()["id"]
    public = f"/tutors/{owner_session.json()['user']['id']}/profile?offer_id={offer_id}"
    assert client.get(public).status_code == 404
    connection.execute(TutoringOffer.__table__.update().where(
        TutoringOffer.id_tutoring_offer == offer_id,
    ).values(visibility_status="published"))
    profile = client.get(public)
    assert profile.status_code == 200
    assert profile.json()["offer"]["hourly_price_amount"] == "80.20"
    assert profile.json()["offer"]["lesson_format"] == "online"
    assert profile.json()["reviews"] == []
    assert "email" not in profile.json() and "proof_file_id" not in profile.text
    assert client.delete(location, headers=owner).status_code == 409
    another = client.post(offers, json={}, headers=owner).json()
    assert client.delete(f"{offers}/{another['id']}", headers=owner).status_code == 204
    assert client.get(f"{offers}/{another['id']}", headers=owner).status_code == 404


def test_notification_reads_stay_with_recipient(identity):
    client, connection, emails = identity
    for email in ("notify-one@example.com", "notify-two@example.com"):
        assert register(client, email, "tutor").status_code == 201
        assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    owner = sign_in(client, "notify-one@example.com")
    other = sign_in(client, "notify-two@example.com")
    owner_id = int(owner.json()["user"]["id"])
    other_id = int(other.json()["user"]["id"])
    headers = bearer(owner)
    profile = client.put("/tutors/me/profile", json={}, headers=headers).json()
    connection.execute(Notification.__table__.insert(), [
        {"recipient_id": owner_id, "type": "profile", "alert_text": "Review your profile", "target_type": "tutor_profile", "target_id": profile["id"]},
        {"recipient_id": owner_id, "type": "availability", "alert_text": "Availability changed", "target_type": "availability", "target_id": 10000000},
        {"recipient_id": other_id, "type": "profile", "alert_text": "Another recipient", "target_type": "tutor_profile", "target_id": profile["id"]},
    ])
    unread = client.get("/notifications", headers=headers).json()
    assert unread["unread_count"] == 2
    items = {item["type"]: item["id"] for item in unread["items"]}
    opened = client.post(f"/notifications/{items['profile']}/read", headers=headers)
    assert opened.json()["destination"] == "/tutor/profile"
    assert client.get("/notifications", headers=headers).json()["unread_count"] == 1
    assert client.post(f"/notifications/{items['profile']}/read", headers=bearer(other)).status_code == 404
    unavailable = client.post(f"/notifications/{items['availability']}/read", headers=headers).json()
    assert unavailable["destination"] is None and unavailable["message"]
    assert client.post("/notifications/read-all", headers=headers).status_code == 204
    assert client.get("/notifications", headers=headers).json()["unread_count"] == 0
    assert client.get("/notifications", headers=bearer(other)).json()["unread_count"] == 1


def test_resource_drafts_keep_exact_buyer_prices_and_tutor_ownership(identity):
    client, connection, emails = identity
    for email in ("resource-one@example.com", "resource-two@example.com"):
        assert register(client, email, "tutor").status_code == 201
        assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    session = sign_in(client, "resource-one@example.com")
    owner = bearer(session)
    other = bearer(sign_in(client, "resource-two@example.com"))
    base = "/tutors/me/resources"
    attachment_id = connection.execute(StoredFile.__table__.insert().values(
        uploader_id=int(session.json()["user"]["id"]), object_key="resource-test-file",
        file_name="Notes.pdf", media_type="application/pdf", size_bytes=100, status="available",
    ).returning(StoredFile.id_stored_file)).scalar_one()
    draft = {"title": "Notes", "access_type": "paid", "base_amount": "20.00", "stored_file_id": attachment_id}
    paid = client.post(base, json=draft, headers=owner)
    assert paid.status_code == 201, paid.text
    assert paid.json()["platform_markup"] == "2.00"
    assert paid.json()["buyer_price"] == "22.00"
    assert paid.json()["stored_file_name"] == "Notes.pdf"
    private = f"{base}/{paid.json()['id']}"
    assert client.get(private, headers=owner).json() == paid.json()
    assert client.get(private, headers=other).status_code == 404
    assert client.put(private, json=draft, headers=other).status_code == 404
    assert client.delete(private, headers=other).status_code == 404
    tiny = client.put(private, json={**draft, "base_amount": "0.05"}, headers=owner).json()
    assert tiny["platform_markup"] == "0.01"
    assert tiny["buyer_price"] == "0.06"
    free = client.put(private, json={**draft, "access_type": "free"}, headers=owner).json()
    assert (free["base_amount"], free["platform_markup"], free["buyer_price"]) == ("0.00", "0.00", "0.00")
    assert client.post(base, json={}, headers=owner).status_code == 201
    assert client.delete(private, headers=owner).status_code == 204
    assert client.get(private, headers=owner).status_code == 404
    assert connection.execute(select(StoredFile.record_type).where(
        StoredFile.id_stored_file == attachment_id,
    )).scalar_one() is None
