from fastapi import APIRouter, HTTPException
from pydantic import PositiveInt
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.access import Database, Tutor
from app.errors import VALIDATION_ERROR_RESPONSE, field_error
from app.offers import EducationLevel, Subject, TutoringOffer
from app.schemas.tutoring_offers import OfferDraft, PublicationStatus, SavedOffer
from app.tutor_profiles import TutorProfile

router = APIRouter(tags=["tutoring offers"], responses=VALIDATION_ERROR_RESPONSE)
DRAFTS = "/tutors/me/offers"


def offer_response(offer: TutoringOffer) -> SavedOffer:
    return SavedOffer(
        id=offer.id_tutoring_offer, title=offer.title, description=offer.description,
        subject_ids=[subject.id_subject for subject in offer.subjects],
        education_level_id=offer.education_level_id, lesson_format=offer.lesson_format,
        hourly_price_amount=offer.hourly_price_amount, lesson_conditions=offer.lesson_conditions,
        visibility_status=offer.visibility_status,
    )


def owned_offer(db: Database, tutor: Tutor, offer_id: int, *, for_update: bool = False) -> TutoringOffer:
    query = select(TutoringOffer).where(
        TutoringOffer.id_tutoring_offer == offer_id, TutoringOffer.tutor_id == tutor.id_user,
    )
    offer = db.scalar(query.with_for_update() if for_update else query)
    if offer is None:
        raise HTTPException(404, "This offer was not found.")
    return offer


@router.get("/catalogue/lesson-options")
def lesson_options(db: Database):
    subjects = db.scalars(select(Subject).order_by(Subject.name))
    levels = db.scalars(select(EducationLevel).order_by(EducationLevel.id_education_level))
    return {
        "subjects": [{"id": item.id_subject, "name": item.name} for item in subjects],
        "levels": [{"id": item.id_education_level, "name": item.name} for item in levels],
    }


@router.get(DRAFTS, response_model=list[SavedOffer])
def own_offers(db: Database, tutor: Tutor):
    rows = db.scalars(select(TutoringOffer).options(selectinload(TutoringOffer.subjects)).where(
        TutoringOffer.tutor_id == tutor.id_user,
    ).order_by(TutoringOffer.id_tutoring_offer.desc()))
    return [offer_response(row) for row in rows]


@router.get(DRAFTS + "/{offer_id}", response_model=SavedOffer)
def own_offer(offer_id: PositiveInt, db: Database, tutor: Tutor):
    return offer_response(owned_offer(db, tutor, offer_id))


def save_draft(payload: OfferDraft, offer: TutoringOffer, db: Database):
    subject_ids = set(payload.subject_ids)
    subjects = list(db.scalars(select(Subject).where(Subject.id_subject.in_(subject_ids)).order_by(Subject.id_subject)))
    if len(subjects) != len(subject_ids):
        return field_error("subject_ids", "unknown_subject", "Choose subjects from the catalogue.")
    if payload.education_level_id is not None and db.get(EducationLevel, payload.education_level_id) is None:
        return field_error("education_level_id", "unknown_level", "Choose an education level from the catalogue.")
    offer.title = payload.title
    offer.description = payload.description
    offer.education_level_id = payload.education_level_id
    offer.lesson_format = payload.lesson_format
    offer.hourly_price_amount = payload.hourly_price_amount
    offer.lesson_conditions = payload.lesson_conditions
    offer.subjects = subjects
    db.add(offer)
    db.flush()
    return offer_response(offer)


@router.post(DRAFTS, status_code=201, response_model=SavedOffer)
def create_draft(payload: OfferDraft, db: Database, tutor: Tutor):
    if db.scalar(select(TutorProfile.id_tutor_profile).where(TutorProfile.tutor_id == tutor.id_user)) is None:
        raise HTTPException(409, "Create your tutor profile before creating an offer.")
    return save_draft(payload, TutoringOffer(tutor_id=tutor.id_user), db)


@router.put(DRAFTS + "/{offer_id}", response_model=SavedOffer)
def update_draft(offer_id: PositiveInt, payload: OfferDraft, db: Database, tutor: Tutor):
    offer = owned_offer(db, tutor, offer_id, for_update=True)
    if offer.visibility_status != PublicationStatus.draft:
        raise HTTPException(409, "Only draft offers can be changed here.")
    return save_draft(payload, offer, db)


@router.delete(DRAFTS + "/{offer_id}", status_code=204)
def delete_draft(offer_id: PositiveInt, db: Database, tutor: Tutor):
    offer = owned_offer(db, tutor, offer_id, for_update=True)
    if offer.visibility_status != PublicationStatus.draft:
        raise HTTPException(409, "Only draft offers can be deleted here.")
    db.delete(offer)
