from fastapi import APIRouter

from schemas import AnalyzeRequest, AnalyzeResponse
from services import classifier, storage

router = APIRouter(tags=["Analyze"])


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_text(payload: AnalyzeRequest) -> AnalyzeResponse:
    """Classify text for spoilers based on the user's viewing progress.

    Uses Gemini by default (CLASSIFIER_MODE=gemini), or local mock rules when
    CLASSIFIER_MODE=mock. Always fails closed to POTENTIAL_SPOILER on errors.
    """
    settings = storage.get_settings()
    result = classifier.classify_text(payload, settings.protectedShows)

    # Local Gemini rate-limit refusals are retryable and are not real verdicts.
    if not result.retryable:
        storage.record_activity(
            text=payload.text,
            content_type=payload.contentType,
            subreddit=payload.subreddit,
            result=result,
        )

    return result
