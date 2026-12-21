from fastapi import APIRouter

from schemas import AnalyzeRequest, AnalyzeResponse
from services import classifier, storage

router = APIRouter(tags=["Analyze"])


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_text(payload: AnalyzeRequest) -> AnalyzeResponse:
    """Classify text for spoilers based on the user's viewing progress.

    Milestone 4 uses a local mock classifier. Milestone 5 plugs in Gemini.
    """
    settings = storage.get_settings()
    result = classifier.classify_with_mock(payload, settings.protectedShows)

    storage.record_activity(
        text=payload.text,
        content_type=payload.contentType,
        subreddit=payload.subreddit,
        result=result,
    )

    return result
