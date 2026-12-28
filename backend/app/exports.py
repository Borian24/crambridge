from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.identity import ParentLearnerLink, Role, User, UserLibrary
from app.tutor_profiles import TutorProfile


def build_export(db: Session, user: User) -> dict:
    """Everything stored about `user`, read only through rows that belong to them."""
    profile = {
        "id": user.id_user,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "status": user.status,
        "birth_date": user.birth_date,
        "created_at": user.created_at,
        "email_verified_at": user.email_verified_at,
    }
    if user.role == Role.TUTOR:
        tutor = db.scalar(select(TutorProfile).where(TutorProfile.tutor_id == user.id_user))
        if tutor:
            profile["tutor_profile"] = {
                "experience_description": tutor.experience_description,
                "qualifications": [
                    {"label": q.label, "verification_status": q.verification_status}
                    for q in tutor.qualifications
                ],
            }
    if user.role == Role.PARENT:
        profile["linked_children"] = list(db.scalars(
            select(User.name)
            .join(ParentLearnerLink, ParentLearnerLink.learner_id == User.id_user)
            .where(ParentLearnerLink.parent_id == user.id_user, ParentLearnerLink.verified_at.is_not(None))
        ))

    library = db.scalar(select(UserLibrary).where(UserLibrary.learner_id == user.id_user))
    return {
        "exported_at": datetime.now(UTC),
        "profile": profile,
        "library": {"created_at": library.created_at, "resources": []} if library else None,
        # TODO(<booking ticket>): bookings where the user is the learner, parent payer or tutor
        "bookings": [],
        # TODO(<payment ticket>): payments where payer_id == user.id_user
        "payments": [],
        # TODO(<chat ticket>): messages the user sent or received
        "messages": [],
        # TODO(<review ticket>): reviews written by the user
        "reviews": [],
    }