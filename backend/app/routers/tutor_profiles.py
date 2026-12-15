from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field, PositiveInt, StringConstraints
from sqlalchemy import select

from app.access import Database, Tutor
from app.errors import VALIDATION_ERROR_RESPONSE
from app.identity import User
from app.routers.uploads import UploadReference, stage_upload
from app.storage import bind_file, owned_file_name
from app.tutor_profiles import Qualification, TutorProfile

router = APIRouter(prefix="/tutors/me/profile", tags=["tutor profiles"], responses=VALIDATION_ERROR_RESPONSE)


class ClaimInput(BaseModel):
    id: PositiveInt | None = None
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    proof_file_id: PositiveInt | None = None


class ProfileInput(BaseModel):
    experience_description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)] = ""
    profile_image_id: PositiveInt | None = None
    qualifications: list[ClaimInput] = Field(default_factory=list, max_length=30)


class Claim(ClaimInput):
    id: PositiveInt
    verification_status: str
    proof_file_name: str | None = None


class Profile(ProfileInput):
    id: PositiveInt
    qualifications: list[Claim]
    profile_image_name: str | None = None


def profile_response(profile: TutorProfile, db: Database) -> Profile:
    return Profile(
        id=profile.id_tutor_profile,
        experience_description=profile.experience_description,
        profile_image_id=profile.profile_image_id,
        profile_image_name=owned_file_name(db, profile.profile_image_id, profile.tutor_id),
        qualifications=[Claim(
            id=claim.id_qualification, label=claim.label, proof_file_id=claim.proof_file_id,
            verification_status=claim.verification_status,
            proof_file_name=owned_file_name(db, claim.proof_file_id, profile.tutor_id),
        ) for claim in profile.qualifications],
    )


def find_profile(db: Database, tutor: Tutor) -> TutorProfile | None:
    return db.scalar(select(TutorProfile).where(TutorProfile.tutor_id == tutor.id_user))


@router.get("", response_model=Profile | None)
def own_profile(db: Database, tutor: Tutor):
    profile = find_profile(db, tutor)
    return profile_response(profile, db) if profile is not None else None


@router.post("/files", status_code=201, response_model=UploadReference)
async def upload_profile_file(
    request: Request,
    tutor: Tutor,
    name: Annotated[str, Query(min_length=1, max_length=255)],
    content_type: Annotated[str, Header()],
):
    return await stage_upload(request, tutor.id_user, name, content_type)


@router.put("", response_model=Profile)
def save_profile(payload: ProfileInput, db: Database, tutor: Tutor):
    db.scalar(select(User.id_user).where(User.id_user == tutor.id_user).with_for_update())
    profile = find_profile(db, tutor)
    if profile is None:
        profile = TutorProfile(tutor_id=tutor.id_user, experience_description="")
        db.add(profile)
        db.flush()
    bind_file(
        db, tutor.id_user, profile.profile_image_id, payload.profile_image_id,
        "tutor_profile", profile.id_tutor_profile,
    )
    profile.experience_description = payload.experience_description
    profile.profile_image_id = payload.profile_image_id

    existing = {claim.id_qualification: claim for claim in profile.qualifications}
    for submitted in payload.qualifications:
        if submitted.id is None:
            claim = Qualification(label=submitted.label)
            profile.qualifications.append(claim)
            db.flush()
        else:
            claim = existing.pop(submitted.id, None)
            if claim is None:
                raise HTTPException(422, "Select a qualification from your own profile.")
            if (claim.label, claim.proof_file_id) != (submitted.label, submitted.proof_file_id):
                claim.verification_status = "pending"
            claim.label = submitted.label
        bind_file(
            db, tutor.id_user, claim.proof_file_id, submitted.proof_file_id,
            "qualification", claim.id_qualification,
        )
        claim.proof_file_id = submitted.proof_file_id
    for removed in existing.values():
        bind_file(db, tutor.id_user, removed.proof_file_id, None, "qualification", removed.id_qualification)
        profile.qualifications.remove(removed)
    db.flush()
    return profile_response(profile, db)
