import pytest
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError

from app.db import get_db


def test_failed_transaction_rolls_back_and_next_session_is_healthy():
    # request 1: query fails inside the dependency
    gen = get_db()
    db = next(gen)
    with pytest.raises(ProgrammingError):
        try:
            db.execute(text("SELECT * FROM table_that_does_not_exist"))
        except ProgrammingError as e:
            gen.throw(e)  # what FastAPI does when the handler raises

    # request 2: a fresh session works
    gen2 = get_db()
    db2 = next(gen2)
    assert db2.execute(text("SELECT 1")).scalar() == 1
    gen2.close()