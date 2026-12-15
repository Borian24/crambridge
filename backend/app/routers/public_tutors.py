from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, PositiveInt
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.access import Database
from app.identity import AccountStatus, Role, User
from app.offers import EducationLevel, TutoringOffer
from app.resources import LearningResource, resource_prices
from app.schemas.tutoring_offers import LessonFormat, PublicationStatus
from app.tutor_profiles import TutorProfile

router = APIRouter(prefix="/tutors", tags=["tutor profiles"])


class PublicQualification(BaseModel):
    label: str
    verified: bool


class PublicOffer(BaseModel):
    id: PositiveInt
    title: str
    description: str
    lesson_format: LessonFormat
    hourly_price_amount: Decimal
    lesson_conditions: str
    subject_names: list[str] = Field(default_factory=list)
    education_level: str | None = None


class PublicResource(BaseModel):
    id: PositiveInt
    title: str
    buyer_price: Decimal
    subject_names: list[str]
    education_level: str | None


class PublicReview(BaseModel):
    rating: int
    comment: str


class PublicProfile(BaseModel):
    name: str
    experience_description: str
    verified: bool
    qualifications: list[PublicQualification]
    offer: PublicOffer | None
    offers: list[PublicOffer]
    resources: list[PublicResource]
    reviews: list[PublicReview]


@router.get("/{tutor_id}/profile", response_model=PublicProfile)
def public_profile(
    tutor_id: PositiveInt, db: Database,
    offer_id: Annotated[PositiveInt | None, Query()] = None,
):
    row = db.execute(select(TutorProfile, User.name).join(User, User.id_user == TutorProfile.tutor_id).where(
        TutorProfile.tutor_id == tutor_id, User.role == Role.TUTOR,
        User.status == AccountStatus.ACTIVE, User.email_verified_at.is_not(None),
    )).one_or_none()
    if row is None:
        raise HTTPException(404, "Tutor profile not found.")
    profile, name = row
    offers = [
        PublicOffer(
            id=record.id_tutoring_offer, title=record.title, description=record.description,
            lesson_format=record.lesson_format, hourly_price_amount=record.hourly_price_amount,
            lesson_conditions=record.lesson_conditions, subject_names=[item.name for item in record.subjects],
            education_level=level,
        ) for record, level in db.execute(
            select(TutoringOffer, EducationLevel.name).outerjoin(EducationLevel)
            .options(selectinload(TutoringOffer.subjects)).where(
            TutoringOffer.tutor_id == tutor_id,
            TutoringOffer.visibility_status == PublicationStatus.published,
            TutoringOffer.lesson_format.is_not(None), TutoringOffer.hourly_price_amount.is_not(None),
        ).order_by(TutoringOffer.id_tutoring_offer))
    ]
    offer = next((record for record in offers if record.id == offer_id), None)
    if offer_id is not None and offer is None:
        raise HTTPException(404, "Lesson offer not found.")
    resources = [
        PublicResource(
            id=record.id_learning_resource, title=record.title,
            buyer_price=resource_prices(record.base_amount, record.access_type)[2],
            subject_names=[item.name for item in record.subjects], education_level=level,
        ) for record, level in db.execute(
            select(LearningResource, EducationLevel.name).outerjoin(EducationLevel)
            .options(selectinload(LearningResource.subjects)).where(
                LearningResource.tutor_id == tutor_id, LearningResource.visibility_status == "published",
            ).order_by(LearningResource.id_learning_resource)
        )
    ]
    labels = [PublicQualification(label=claim.label, verified=claim.verification_status == "approved")
              for claim in profile.qualifications]
    return PublicProfile(
        name=name, experience_description=profile.experience_description,
        verified=any(label.verified for label in labels), qualifications=labels,
        offer=offer, offers=offers, resources=resources, reviews=[],
    )
