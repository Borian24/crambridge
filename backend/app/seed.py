from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

from app.availability import AvailabilitySlot
from app.db import SessionLocal
from app.identity import (
    AccountStatus,
    ParentLearnerLink,
    Role,
    User,
    UserLibrary,
    password_hash,
)
from app.notifications import Notification
from app.offers import EducationLevel, Subject, TutoringOffer
from app.resources import LearningResource
from app.storage import StoredFile
from app.tutor_profiles import Qualification, TutorProfile

SEED_PASSWORD = "CrambridgeSeed123!"


def _get_or_create_user(
    db: Session,
    *,
    email: str,
    name: str,
    role: Role,
    birth_date: date | None = None,
    hashed_password: str,
    now: datetime,
) -> User:
    normalized = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized))
    if user is None:
        user = User(
            name=name,
            email=normalized,
            password_hash=hashed_password,
            role=role,
            status=AccountStatus.ACTIVE,
            birth_date=birth_date,
            email_verified_at=now,
        )
        db.add(user)
        db.flush()
    else:
        user.name = name
        user.role = role
        user.status = AccountStatus.ACTIVE
        user.birth_date = birth_date
        if user.email_verified_at is None:
            user.email_verified_at = now
        if not user.password_hash:
            user.password_hash = hashed_password
        db.flush()

    if role == Role.LEARNER:
        library = db.scalar(select(UserLibrary).where(UserLibrary.learner_id == user.id_user))
        if library is None:
            db.add(UserLibrary(learner_id=user.id_user))
            db.flush()

    return user


def _link_family(db: Session, *, parent: User, learner: User, now: datetime) -> ParentLearnerLink:
    link = db.scalar(select(ParentLearnerLink).where(ParentLearnerLink.learner_id == learner.id_user))
    if link is None:
        link = ParentLearnerLink(
            learner_id=learner.id_user,
            parent_email=parent.email,
            parent_id=parent.id_user,
            verified_at=now,
        )
        db.add(link)
    else:
        link.parent_email = parent.email
        link.parent_id = parent.id_user
        if link.verified_at is None:
            link.verified_at = now
    db.flush()
    return link


def _get_or_create_subject(db: Session, name: str) -> Subject:
    subject = db.scalar(select(Subject).where(Subject.name == name))
    if subject is None:
        subject = Subject(name=name)
        db.add(subject)
        db.flush()
    return subject


def _get_or_create_level(db: Session, name: str) -> EducationLevel:
    level = db.scalar(select(EducationLevel).where(EducationLevel.name == name))
    if level is None:
        level = EducationLevel(name=name)
        db.add(level)
        db.flush()
    return level


def _get_or_create_stored_file(
    db: Session,
    *,
    object_key: str,
    uploader_id: int,
    file_name: str,
    media_type: str,
    size_bytes: int,
    record_type: str | None = None,
    record_id: int | None = None,
    now: datetime,
) -> StoredFile:
    stored = db.scalar(select(StoredFile).where(StoredFile.object_key == object_key))
    if stored is None:
        stored = StoredFile(
            uploader_id=uploader_id,
            record_type=record_type,
            record_id=record_id,
            object_key=object_key,
            file_name=file_name,
            media_type=media_type,
            size_bytes=size_bytes,
            status="available",
            uploaded_at=now,
        )
        db.add(stored)
    else:
        stored.uploader_id = uploader_id
        stored.record_type = record_type
        stored.record_id = record_id
        stored.file_name = file_name
        stored.media_type = media_type
        stored.size_bytes = size_bytes
        stored.status = "available"
    db.flush()
    return stored


def seed_database(db: Session) -> None:
    now = datetime.now(UTC)
    hashed_pw = password_hash.hash(SEED_PASSWORD)

    # 1. Accounts for all 4 roles + 2 distinct families + 2 tutors
    moderator = _get_or_create_user(
        db,
        email="moderator@crambridge.example",
        name="Marek Moderator",
        role=Role.MODERATOR,
        hashed_password=hashed_pw,
        now=now,
    )

    # Family 1: Kowalski
    parent_1 = _get_or_create_user(
        db,
        email="anna.kowalska@crambridge.example",
        name="Anna Kowalska",
        role=Role.PARENT,
        hashed_password=hashed_pw,
        now=now,
    )
    learner_1 = _get_or_create_user(
        db,
        email="jan.kowalski@crambridge.example",
        name="Jan Kowalski",
        role=Role.LEARNER,
        birth_date=date(2015, 5, 10),
        hashed_password=hashed_pw,
        now=now,
    )
    _link_family(db, parent=parent_1, learner=learner_1, now=now)

    # Family 2: Nowak
    parent_2 = _get_or_create_user(
        db,
        email="piotr.nowak@crambridge.example",
        name="Piotr Nowak",
        role=Role.PARENT,
        hashed_password=hashed_pw,
        now=now,
    )
    learner_2 = _get_or_create_user(
        db,
        email="zofia.nowak@crambridge.example",
        name="Zofia Nowak",
        role=Role.LEARNER,
        birth_date=date(2014, 9, 22),
        hashed_password=hashed_pw,
        now=now,
    )
    _link_family(db, parent=parent_2, learner=learner_2, now=now)

    # 2 Tutors
    tutor_1 = _get_or_create_user(
        db,
        email="katarzyna.math@crambridge.example",
        name="Katarzyna Zielińska",
        role=Role.TUTOR,
        hashed_password=hashed_pw,
        now=now,
    )
    tutor_2 = _get_or_create_user(
        db,
        email="tomasz.english@crambridge.example",
        name="Tomasz Wiśniewski",
        role=Role.TUTOR,
        hashed_password=hashed_pw,
        now=now,
    )

    # 2. Tutor Profiles & Qualifications
    for tutor, desc, qual_label in [
        (tutor_1, "5 years teaching high school and primary mathematics.", "MSc in Mathematics"),
        (tutor_2, "Certified English philologist preparing for Matura and FCE.", "MA in English Philology"),
    ]:
        profile = db.scalar(select(TutorProfile).where(TutorProfile.tutor_id == tutor.id_user))
        if profile is None:
            profile = TutorProfile(tutor_id=tutor.id_user, experience_description=desc)
            db.add(profile)
            db.flush()
        else:
            profile.experience_description = desc

        qual = db.scalar(
            select(Qualification).where(
                Qualification.tutor_profile_id == profile.id_tutor_profile,
                Qualification.label == qual_label,
            )
        )
        if qual is None:
            db.add(
                Qualification(
                    tutor_profile_id=profile.id_tutor_profile,
                    label=qual_label,
                    verification_status="verified",
                )
            )
        db.flush()

    # 3. Distinct Subjects & Education Levels
    math = _get_or_create_subject(db, "Mathematics")
    physics = _get_or_create_subject(db, "Physics")
    english = _get_or_create_subject(db, "English")

    primary = _get_or_create_level(db, "Primary School")
    high_school = _get_or_create_level(db, "High School")

    # 4. Tutoring Offers
    offers_spec = [
        {
            "tutor": tutor_1,
            "level": primary,
            "title": "Mathematics & Logic Foundations",
            "description": "Step-by-step problem solving and homework support.",
            "lesson_format": "online",
            "hourly_price_amount": Decimal("80.00"),
            "lesson_conditions": "Interactive whiteboard provided.",
            "subjects": [math, physics],
        },
        {
            "tutor": tutor_2,
            "level": high_school,
            "title": "Conversational English & Exam Prep",
            "description": "Speaking fluency, grammar, and exam strategies.",
            "lesson_format": "hybrid",
            "hourly_price_amount": Decimal("95.00"),
            "lesson_conditions": "Materials included before each session.",
            "subjects": [english],
        },
    ]

    for spec in offers_spec:
        offer = db.scalar(
            select(TutoringOffer).where(
                TutoringOffer.tutor_id == spec["tutor"].id_user,
                TutoringOffer.title == spec["title"],
            )
        )
        if offer is None:
            offer = TutoringOffer(
                tutor_id=spec["tutor"].id_user,
                education_level_id=spec["level"].id_education_level,
                title=spec["title"],
                description=spec["description"],
                lesson_format=spec["lesson_format"],
                hourly_price_amount=spec["hourly_price_amount"],
                lesson_conditions=spec["lesson_conditions"],
                visibility_status="published",
                subjects=spec["subjects"],
            )
            db.add(offer)
        else:
            offer.visibility_status = "published"
            offer.subjects = spec["subjects"]
        db.flush()

    # 5. Available Slots (fixed deterministic timestamps relative to a fixed anchor date)
    anchor = datetime(2026, 12, 20, 10, 0, tzinfo=UTC)
    slots_spec = [
        (tutor_1.id_user, anchor, anchor + timedelta(hours=1)),
        (tutor_1.id_user, anchor + timedelta(hours=2), anchor + timedelta(hours=3)),
        (tutor_2.id_user, anchor + timedelta(days=1), anchor + timedelta(days=1, hours=1)),
        (tutor_2.id_user, anchor + timedelta(days=1, hours=2), anchor + timedelta(days=1, hours=3)),
    ]
    for tutor_id, starts_at, ends_at in slots_spec:
        slot = db.scalar(
            select(AvailabilitySlot).where(
                AvailabilitySlot.tutor_id == tutor_id,
                AvailabilitySlot.starts_at == starts_at,
                AvailabilitySlot.ends_at == ends_at,
            )
        )
        if slot is None:
            db.add(
                AvailabilitySlot(
                    tutor_id=tutor_id,
                    starts_at=starts_at,
                    ends_at=ends_at,
                    status="free",
                )
            )
        db.flush()

    # 6. Free and Paid Learning Resources (with private StoredFile records)
    free_file = _get_or_create_stored_file(
        db,
        object_key="seed-resource-math-cheatsheet-v1",
        uploader_id=tutor_1.id_user,
        file_name="algebra-cheatsheet.pdf",
        media_type="application/pdf",
        size_bytes=102400,
        now=now,
    )
    paid_file = _get_or_create_stored_file(
        db,
        object_key="seed-resource-english-workbook-v1",
        uploader_id=tutor_2.id_user,
        file_name="english-exam-workbook.pdf",
        media_type="application/pdf",
        size_bytes=204800,
        now=now,
    )

    resources_spec = [
        {
            "tutor": tutor_1,
            "file": free_file,
            "level": primary,
            "title": "Free Algebra Starter Cheatsheet",
            "description": "Essential formulas and worked examples.",
            "access_type": "free",
            "base_amount": Decimal("0.00"),
            "subjects": [math],
        },
        {
            "tutor": tutor_2,
            "file": paid_file,
            "level": high_school,
            "title": "Complete B2 Exam Workbook",
            "description": "Practice tests with answer key and audio scripts.",
            "access_type": "paid",
            "base_amount": Decimal("30.00"),
            "subjects": [english],
        },
    ]

    for spec in resources_spec:
        resource = db.scalar(
            select(LearningResource).where(
                LearningResource.tutor_id == spec["tutor"].id_user,
                LearningResource.title == spec["title"],
            )
        )
        if resource is None:
            resource = LearningResource(
                tutor_id=spec["tutor"].id_user,
                stored_file_id=spec["file"].id_stored_file,
                education_level_id=spec["level"].id_education_level,
                title=spec["title"],
                description=spec["description"],
                access_type=spec["access_type"],
                base_amount=spec["base_amount"],
                visibility_status="published",
                subjects=spec["subjects"],
            )
            db.add(resource)
            db.flush()
        else:
            resource.stored_file_id = spec["file"].id_stored_file
            resource.visibility_status = "published"
            resource.subjects = spec["subjects"]
            db.flush()

        spec["file"].record_type = "learning_resource"
        spec["file"].record_id = resource.id_learning_resource
        db.flush()

    # 7. Notifications and Messages
    notifications_spec = [
        (parent_1.id_user, "family_link", f"Child account {learner_1.name} is linked to your family."),
        (parent_2.id_user, "family_link", f"Child account {learner_2.name} is linked to your family."),
        (moderator.id_user, "system", "Platform seed data initialized."),
    ]
    for recipient_id, notif_type, alert_text in notifications_spec:
        exists = db.scalar(
            select(Notification).where(
                Notification.recipient_id == recipient_id,
                Notification.type == notif_type,
                Notification.alert_text == alert_text,
            )
        )
        if exists is None:
            db.add(Notification(recipient_id=recipient_id, type=notif_type, alert_text=alert_text))
        db.flush()

    bind = db.get_bind()
    if bind is not None and inspect(bind).has_table("messages"):
        db.execute(
            text(
                """
                INSERT INTO messages (sender_id, recipient_id, body)
                SELECT :sender_id, :recipient_id, :body
                WHERE NOT EXISTS (
                    SELECT 1 FROM messages
                    WHERE sender_id = :sender_id AND recipient_id = :recipient_id AND body = :body
                )
                """
            ),
            {
                "sender_id": parent_1.id_user,
                "recipient_id": tutor_1.id_user,
                "body": "Hello, I would like to schedule a math lesson for my son Jan.",
            },
        )


def main() -> None:
    with SessionLocal.begin() as db:
        seed_database(db)
    print("Seed completed successfully.")


if __name__ == "__main__":
    main()