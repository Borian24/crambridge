from decimal import Decimal
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field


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