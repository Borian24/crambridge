import json

import pytest
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import engine
from app.exports import build_export
from app.identity import User
from app.seed import seed_database


@pytest.fixture
def seed_session():
    with engine.connect() as connection, connection.begin() as transaction:
        with Session(bind=connection, join_transaction_mode="create_savepoint") as session:
            seed_database(session)
            session.flush()
            yield session
        transaction.rollback()


def export_json(db: Session, email: str) -> str:
    user = db.scalar(select(User).where(User.email == email))
    return json.dumps(jsonable_encoder(build_export(db, user)))


def test_export_is_valid_json_with_own_records(seed_session: Session):
    data = json.loads(export_json(seed_session, "jan.kowalski@crambridge.example"))
    assert data["profile"]["email"] == "jan.kowalski@crambridge.example"
    assert data["library"] is not None
    for key in ("bookings", "payments", "messages", "reviews"):
        assert key in data


def test_export_excludes_other_family_and_secrets(seed_session: Session):
    jan = seed_session.scalar(select(User).where(User.email == "jan.kowalski@crambridge.example"))
    data = export_json(seed_session, jan.email)
    # another family seeded in the same database
    assert "zofia.nowak@crambridge.example" not in data
    assert "piotr.nowak@crambridge.example" not in data
    # no credentials or tokens
    assert jan.password_hash not in data
    assert "password" not in data
    assert "token" not in data