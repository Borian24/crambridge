from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, PositiveInt
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.access import Database, Tutor
from app.errors import VALIDATION_ERROR_RESPONSE, field_error
from app.offers import EducationLevel, Subject
from app.resources import LearningResource, resource_prices
from app.routers.uploads import UploadReference, stage_upload
from app.storage import bind_file, owned_file

router = APIRouter(prefix="/tutors/me/resources", tags=["learning resources"], responses=VALIDATION_ERROR_RESPONSE)


class ResourceDraft(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field("", max_length=120)
    description: str = Field("", max_length=5000)
    subject_ids: list[PositiveInt] = Field(default_factory=list, max_length=25)
    education_level_id: PositiveInt | None = None
    stored_file_id: PositiveInt | None = None
    access_type: Literal["free", "paid"] = "free"
    base_amount: Decimal = Field(Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)


class SavedResource(ResourceDraft):
    id: PositiveInt
    platform_markup: Decimal
    buyer_price: Decimal
    visibility_status: str
    stored_file_name: str | None = None
    stored_file_size: int | None = None


def resource_response(record: LearningResource, db: Database) -> SavedResource:
    base, markup, total = resource_prices(record.base_amount, record.access_type)
    file = owned_file(db, record.stored_file_id, record.tutor_id)
    return SavedResource(
        id=record.id_learning_resource, title=record.title, description=record.description,
        subject_ids=[subject.id_subject for subject in record.subjects],
        education_level_id=record.education_level_id, stored_file_id=record.stored_file_id,
        access_type=record.access_type, base_amount=base, platform_markup=markup,
        buyer_price=total, visibility_status=record.visibility_status,
        stored_file_name=file.file_name if file else None, stored_file_size=file.size_bytes if file else None,
    )


def own_resource(db: Database, tutor: Tutor, resource_id: int, *, for_update: bool = False) -> LearningResource:
    query = select(LearningResource).where(
        LearningResource.id_learning_resource == resource_id, LearningResource.tutor_id == tutor.id_user,
    )
    resource = db.scalar(query.with_for_update() if for_update else query)
    if resource is None:
        raise HTTPException(404, "This resource was not found.")
    return resource


def save_resource(payload: ResourceDraft, resource: LearningResource, db: Database):
    ids = set(payload.subject_ids)
    subjects = list(db.scalars(select(Subject).where(Subject.id_subject.in_(ids)).order_by(Subject.id_subject)))
    if len(subjects) != len(ids):
        return field_error("subject_ids", "unknown_subject", "Choose subjects from the catalogue.")
    if payload.education_level_id is not None and db.get(EducationLevel, payload.education_level_id) is None:
        return field_error("education_level_id", "unknown_level", "Choose an education level from the catalogue.")
    resource.title = payload.title
    resource.description = payload.description
    resource.education_level_id = payload.education_level_id
    resource.access_type = payload.access_type
    resource.base_amount, _, _ = resource_prices(payload.base_amount, payload.access_type)
    resource.subjects = subjects
    db.add(resource)
    db.flush()
    bind_file(
        db, resource.tutor_id, resource.stored_file_id, payload.stored_file_id,
        "learning_resource", resource.id_learning_resource,
    )
    resource.stored_file_id = payload.stored_file_id
    return resource_response(resource, db)


@router.get("", response_model=list[SavedResource])
def own_resources(db: Database, tutor: Tutor):
    rows = db.scalars(select(LearningResource).options(selectinload(LearningResource.subjects)).where(
        LearningResource.tutor_id == tutor.id_user,
    ).order_by(LearningResource.id_learning_resource.desc()))
    return [resource_response(row, db) for row in rows]


@router.post("", status_code=201, response_model=SavedResource)
def create_draft(payload: ResourceDraft, db: Database, tutor: Tutor):
    return save_resource(payload, LearningResource(tutor_id=tutor.id_user), db)


@router.post("/files", status_code=201, response_model=UploadReference)
async def upload_resource_file(
    request: Request,
    tutor: Tutor,
    name: Annotated[str, Query(min_length=1, max_length=255)],
    content_type: Annotated[str, Header()],
):
    return await stage_upload(request, tutor.id_user, name, content_type)


@router.get("/{resource_id}", response_model=SavedResource)
def load_draft(resource_id: PositiveInt, db: Database, tutor: Tutor):
    return resource_response(own_resource(db, tutor, resource_id), db)


@router.put("/{resource_id}", response_model=SavedResource)
def update_draft(resource_id: PositiveInt, payload: ResourceDraft, db: Database, tutor: Tutor):
    resource = own_resource(db, tutor, resource_id, for_update=True)
    if resource.visibility_status != "draft":
        raise HTTPException(409, "Only draft resources can be changed here.")
    return save_resource(payload, resource, db)


@router.delete("/{resource_id}", status_code=204)
def delete_draft(resource_id: PositiveInt, db: Database, tutor: Tutor):
    resource = own_resource(db, tutor, resource_id, for_update=True)
    if resource.visibility_status != "draft":
        raise HTTPException(409, "Only draft resources can be deleted here.")
    bind_file(
        db, tutor.id_user, resource.stored_file_id, None,
        "learning_resource", resource.id_learning_resource,
    )
    db.delete(resource)
