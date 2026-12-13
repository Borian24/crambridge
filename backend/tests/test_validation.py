from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
URL = "/examples/tutoring-offers/validate"
VALID = {
    "title": "Calculus for high school",
    "description": "Limits, derivatives and integrals.",
    "subject_ids": [1],
    "education_level_id": 2,
    "lesson_format": "online",
    "hourly_price_amount": "85.00",
}


def test_valid_request_succeeds():
    r = client.post(URL, json=VALID)
    assert r.status_code == 200
    assert r.json()["lesson_format"] == "online"


def test_invalid_value_returns_documented_error_with_field_path():
    r = client.post(URL, json={**VALID, "hourly_price_amount": -5, "lesson_format": "video"})
    assert r.status_code == 422
    error = r.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    paths = {f["path"] for f in error["fields"]}
    assert {"body.hourly_price_amount", "body.lesson_format"} <= paths


def test_same_contract_in_openapi():
    spec = client.get("/openapi.json").json()
    response_422 = spec["paths"][URL]["post"]["responses"]["422"]
    assert response_422["content"]["application/json"]["schema"]["$ref"].endswith("/ErrorResponse")