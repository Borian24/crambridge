from sqlalchemy import func, select

from app import deletion
from app.deletion import DeletionRequest
from app.identity import User
from tests.test_identity import bearer, identity, register, sign_in, token_from  # noqa: F401


def active_account(client, emails, email, role="learner", **extra):
    assert register(client, email, role, **extra).status_code == 201
    assert client.post("/auth/verify-email", json={"token": token_from(emails[-1])}).status_code == 200
    return bearer(sign_in(client, email))


def requests_for(connection, email):
    return connection.execute(
        select(func.count()).select_from(DeletionRequest)
        .join(User, User.id_user == DeletionRequest.user_id).where(User.email == email)
    ).scalar()


def test_approved_deletion_revokes_access_immediately(identity):
    client, connection, emails = identity
    headers = active_account(client, emails, "leaving@example.com")
    response = client.delete("/users/me", headers=headers)
    assert response.status_code == 202
    body = response.json()
    assert body["status"] == "approved"
    assert body["approved_at"] and body["erasure_due_at"]
    assert client.get("/users/me", headers=headers).status_code == 401
    assert sign_in(client, "leaving@example.com").status_code == 403
    assert requests_for(connection, "leaving@example.com") == 1


def test_unsettled_finances_show_reason_and_never_duplicate_the_request(identity, monkeypatch):
    client, connection, emails = identity
    monkeypatch.setattr(deletion, "has_unsettled_finances", lambda db, user: True)
    headers = active_account(client, emails, "owes@example.com", "tutor")
    for _ in range(2):
        body = client.delete("/users/me", headers=headers).json()
        assert body["status"] == "pending_financial_resolution"
        assert body["reason"] and body["next_action"]
    assert client.get("/users/me", headers=headers).status_code == 200
    assert requests_for(connection, "owes@example.com") == 1


def test_child_deletion_waits_for_parent_approval(identity):
    client, _, emails = identity
    assert register(client, "kid@example.com", birth_date="2016-05-01", parent_email="mum@example.com").status_code == 201
    verify, invite = map(token_from, emails[-2:])
    assert client.post("/auth/verify-email", json={"token": verify}).status_code == 200
    parent = active_account(client, emails, "mum@example.com", "parent")
    assert client.post("/auth/approve-learner", json={"token": invite}, headers=parent).status_code == 204
    kid = bearer(sign_in(client, "kid@example.com"))

    body = client.delete("/users/me", headers=kid).json()
    assert body["status"] == "pending_parent_approval"
    assert "parent" in body["next_action"].lower()
    assert client.get("/users/me", headers=kid).status_code == 200

    pending = client.get("/parents/children/deletion-requests", headers=parent).json()
    assert len(pending) == 1
    approved = client.post(f"/parents/children/{pending[0]['id']}/deletion/approve", headers=parent)
    assert approved.json()["status"] == "approved"
    assert client.get("/users/me", headers=kid).status_code == 401