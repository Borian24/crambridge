from fastapi import APIRouter

from app.errors import VALIDATION_ERROR_RESPONSE
from app.schemas.tutoring_offers import TutoringOfferCreate

router = APIRouter(prefix="/examples", tags=["examples"], responses=VALIDATION_ERROR_RESPONSE)


@router.post(
    "/tutoring-offers/validate",
    response_model=TutoringOfferCreate,
    summary="Validate a tutoring offer (sample typed route, nothing is saved)",
)
def validate_tutoring_offer(offer: TutoringOfferCreate) -> TutoringOfferCreate:
    return offer