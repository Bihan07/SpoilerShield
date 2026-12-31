from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from auth import get_current_user
from schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    BatchAnalyzeRequest,
    BatchAnalyzeResponse,
    BatchAnalyzeResult,
)
from services import classifier, storage

router = APIRouter(tags=["Analyze"])


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_text(
    payload: AnalyzeRequest,
    user_id: Annotated[UUID, Depends(get_current_user)],
) -> AnalyzeResponse:
    """Classify text for spoilers based on the user's viewing progress.

    Uses Gemini by default (CLASSIFIER_MODE=gemini), or local mock rules when
    CLASSIFIER_MODE=mock. Always fails closed to POTENTIAL_SPOILER on errors.
    """
    settings = storage.get_settings(user_id=user_id)
    result = classifier.classify_text(payload, settings.protectedShows)

    # Retryable rate-limit refusals are not final analysis results.
    if not result.retryable:
        storage.record_activity(
            text=payload.text,
            content_type=payload.contentType,
            subreddit=payload.subreddit,
            result=result,
            origin=payload.origin,
            reddit_item_id=payload.redditItemId,
            user_id=user_id,
        )

    return result


@router.post("/analyze/batch", response_model=BatchAnalyzeResponse)
def analyze_batch(
    payload: BatchAnalyzeRequest,
    user_id: Annotated[UUID, Depends(get_current_user)],
) -> BatchAnalyzeResponse:
    """Classify up to five items while preserving a result for each input ID."""
    settings = storage.get_settings(user_id=user_id)
    results = classifier.classify_batch(payload.items, settings.protectedShows)

    response_results = []
    for item, result in zip(payload.items, results):
        if not result.retryable:
            storage.record_activity(
                text=item.text,
                content_type=item.contentType,
                subreddit=item.subreddit,
                result=result,
                origin=item.origin,
                reddit_item_id=item.redditItemId,
                user_id=user_id,
            )
        response_results.append(
            BatchAnalyzeResult(id=item.id, **result.model_dump())
        )

    return BatchAnalyzeResponse(results=response_results)
