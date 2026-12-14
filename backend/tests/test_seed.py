from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.availability import AvailabilitySlot
from app.db import engine
from app.identity import ParentLearnerLink, Role, User, UserLibrary, password_hash
from app.offers import Subject, TutoringOffer
from app.resources import LearningResource
from app.seed import SEED_PASSWORD, seed_database
from app.tutor_profiles import TutorProfile


@pytest.fixture
def seed_session():
    with engine.connect() as connection, connection.begin() as transaction:
        with Session(bind=connection, join_transaction_mode="create_savepoint") as session:
            yield session
        transaction.rollback()


def test_seed_is_idempotent_and_preserves_family_assignments(seed_session: Session):
    # First run
    seed_database(seed_session)
    seed_session.flush()

    counts_first = {
        "users": seed_session.scalar(select(func.count()).select_from(User)),
        "links": seed_session.scalar(select(func.count()).select_from(ParentLearnerLink)),
        "tutors": seed_session.scalar(select(func.count()).select_from(TutorProfile)),
        "subjects": seed_session.scalar(select(func.count()).select_from(Subject)),
        "offers": seed_session.scalar(select(func.count()).select_from(TutoringOffer)),
        "slots": seed_session.scalar(select(func.count()).select_from(AvailabilitySlot)),
        "resources": seed_session.scalar(select(func.count()).select_from(LearningResource)),
    }

    # Second run
    seed_database(seed_session)
    seed_session.flush()

    counts_second = {
        "users": seed_session.scalar(select(func.count()).select_from(User)),
        "links": seed_session.scalar(select(func.count()).select_from(ParentLearnerLink)),
        "tutors": seed_session.scalar(select(func.count()).select_from(TutorProfile)),
        "subjects": seed_session.scalar(select(func.count()).select_from(Subject)),
        "offers": seed_session.scalar(select(func.count()).select_from(TutoringOffer)),
        "slots": seed_session.scalar(select(func.count()).select_from(AvailabilitySlot)),
        "resources": seed_session.scalar(select(func.count()).select_from(LearningResource)),
    }

    assert counts_first == counts_second

    # Verify all 4 roles exist and passwords work
    roles = set(seed_session.scalars(select(User.role)).all())
    assert {Role.LEARNER, Role.PARENT, Role.TUTOR, Role.MODERATOR}.issubset(roles)

    sample_user = seed_session.scalar(select(User).where(User.email == "anna.kowalska@crambridge.example"))
    assert sample_user is not None
    assert password_hash.verify(SEED_PASSWORD, sample_user.password_hash)

    # Verify private family assignments stay isolated to the right parent
    parent_1 = seed_session.scalar(select(User).where(User.email == "anna.kowalska@crambridge.example"))
    learner_1 = seed_session.scalar(select(User).where(User.email == "jan.kowalski@crambridge.example"))
    parent_2 = seed_session.scalar(select(User).where(User.email == "piotr.nowak@crambridge.example"))
    learner_2 = seed_session.scalar(select(User).where(User.email == "zofia.nowak@crambridge.example"))

    link_1 = seed_session.scalar(select(ParentLearnerLink).where(ParentLearnerLink.learner_id == learner_1.id_user))
    link_2 = seed_session.scalar(select(ParentLearnerLink).where(ParentLearnerLink.learner_id == learner_2.id_user))

    assert link_1 is not None and link_1.parent_id == parent_1.id_user
    assert link_2 is not None and link_2.parent_id == parent_2.id_user
    assert link_1.parent_id != link_2.parent_id

    # Verify free and paid resources exist
    access_types = set(seed_session.scalars(select(LearningResource.access_type)).all())
    assert {"free", "paid"}.issubset(access_types)


def test_insert_referencing_missing_parent_record_fails(seed_session: Session):
    seed_database(seed_session)
    seed_session.flush()

    missing_user_id = 999_999_999

    # Missing parent user for UserLibrary
    with pytest.raises(IntegrityError):
        with seed_session.begin_nested():
            seed_session.add(UserLibrary(learner_id=missing_user_id))
            seed_session.flush()

    # Missing parent user for AvailabilitySlot
    with pytest.raises(IntegrityError):
        with seed_session.begin_nested():
            start = datetime.now(UTC) + timedelta(days=5)
            seed_session.add(
                AvailabilitySlot(
                    tutor_id=missing_user_id,
                    starts_at=start,
                    ends_at=start + timedelta(hours=1),
                )
            )
            seed_session.flush()