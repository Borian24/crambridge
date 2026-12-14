from decimal import Decimal
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, PositiveInt


class LessonFormat(str, Enum):
    online = "online"
    in_person = "in_person"
    hybrid = "hybrid"


class PublicationStatus(str, Enum):
    draft = "draft"
    published = "published"
    hidden = "hidden"


class TutoringOfferCreate(BaseModel):
    """Payload of the offer editor (OfferEditorPage)."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=3, max_length=120, description="Offer title")
    description: str = Field(min_length=1, max_length=5000, description="Syllabus and teaching method")
    subject_ids: list[int] = Field(min_length=1, description="IDs of subjects; at least one is required")
    education_level_id: int = Field(gt=0, description="ID from the education_levels lookup")
    lesson_format: LessonFormat
    hourly_price_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2, description="Hourly price in PLN")
    visibility_status: PublicationStatus = PublicationStatus.draft


class OfferDraft(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field("", max_length=120)
    description: str = Field("", max_length=5000)
    subject_ids: list[PositiveInt] = Field(default_factory=list, max_length=25)
    education_level_id: PositiveInt | None = None
    lesson_format: LessonFormat | None = None
    hourly_price_amount: Decimal | None = Field(None, ge=0, max_digits=12, decimal_places=2)
    lesson_conditions: str = Field("", max_length=5000)


class SavedOffer(OfferDraft):
    id: PositiveInt
    visibility_status: PublicationStatus
