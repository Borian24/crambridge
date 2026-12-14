import json
import logging

from fastapi.testclient import TestClient

from app.main import app


def test_failures_have_correlated_logs_without_private_values(caplog, monkeypatch):
    caplog.set_level(logging.INFO, logger="uvicorn.error.crambridge")
    monkeypatch.delenv("SMTP_HOST", raising=False)
    monkeypatch.setenv("AUTH_JWT_SECRET", "test-only-signing-key-that-is-long-enough")
    with TestClient(app) as client:
        invalid = client.post("/auth/register", json={
            "email": "tutor@example.com", "role": "tutor", "password": "short",
        })
        denied = client.get("/users/me", headers={"Authorization": "Bearer private-token"})
        provider_failure = client.post("/auth/register", json={
            "name": "Fictional Tutor", "email": "log-test@example.com", "role": "tutor",
            "password": "sensitive passphrase",
        })
    assert [invalid.status_code, denied.status_code, provider_failure.status_code] == [422, 401, 503]
    captured = [
        json.loads(record.getMessage()) for record in caplog.records
        if record.name == "uvicorn.error.crambridge"
    ]
    assert any(log["request_id"] == invalid.headers["X-Request-ID"] and log["event"] == "validation_failed" for log in captured)
    assert any(log["request_id"] == denied.headers["X-Request-ID"] and log["event"] == "access_denied" for log in captured)
    assert any(
        log["request_id"] == provider_failure.headers["X-Request-ID"]
        and log["provider"] == "smtp" and log["operation_id"]
        for log in captured if log["event"] == "provider_operation"
    )
    for private in ("sensitive passphrase", "private-token", "log-test@example.com"):
        assert private not in caplog.text


def test_api_accepts_configured_browser_origin_and_rejects_other_origins():
    from app.main import frontend_origin

    with TestClient(app) as client:
        allowed = client.get("/health", headers={"Origin": frontend_origin})
        denied = client.get("/health", headers={"Origin": "https://different.example"})
        missing = client.get("/health")
    assert allowed.status_code == missing.status_code == 200
    assert allowed.headers["Access-Control-Allow-Origin"] == frontend_origin
    assert denied.status_code == 403
