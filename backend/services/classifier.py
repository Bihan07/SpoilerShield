import os
import re

from schemas import AnalyzeRequest, AnalyzeResponse, ProtectedShow
from services import gemini_classifier

MAJOR_KEYWORDS = ("dies", "died", "dead", "kills", "killed", "death", "finale", "twist")
SAFE_KEYWORDS = ("no spoilers", "trailer", "cast", "release date", "merch", "fan art")
SEASON_PATTERN = re.compile(r"\b(?:season\s*|s)(\d{1,2})\b", re.IGNORECASE)
EPISODE_PATTERN = re.compile(r"\b(?:episode\s*|ep\.?\s*|e)(\d{1,3})\b", re.IGNORECASE)


def find_target_show(
    request: AnalyzeRequest,
    protected_shows: list[ProtectedShow],
) -> ProtectedShow | None:
    if request.show:
        requested = request.show.strip().lower()
        for item in protected_shows:
            if item.show.lower() == requested:
                return item

    lower_text = request.text.lower()
    for item in protected_shows:
        if item.show.lower() in lower_text:
            return item

    return None


def classify_with_mock(
    request: AnalyzeRequest,
    protected_shows: list[ProtectedShow],
) -> AnalyzeResponse:
    """Temporary Milestone 4 mock classifier.

    Replaced with Gemini AI classification in Milestone 5.
    """
    target = find_target_show(request, protected_shows)
    if target is None:
        return AnalyzeResponse(
            show=request.show or "Unknown",
            classification="SAFE",
            reason="This text does not match any show in your protected list.",
            confidence=0.90,
            source="mock",
        )

    lower_text = request.text.lower()

    season_match = SEASON_PATTERN.search(request.text)
    episode_match = EPISODE_PATTERN.search(request.text)
    mentioned_season = int(season_match.group(1)) if season_match else None
    mentioned_episode = int(episode_match.group(1)) if episode_match else None

    if mentioned_season is not None:
        if mentioned_season > target.season:
            return AnalyzeResponse(
                show=target.show,
                classification="MAJOR_SPOILER",
                reason=(
                    f"Mock check: mentions Season {mentioned_season}, which is beyond "
                    f"your progress (Season {target.season}, Episode {target.episode})."
                ),
                confidence=0.88,
                source="mock",
            )
        if mentioned_season == target.season and mentioned_episode is not None:
            if mentioned_episode > target.episode:
                return AnalyzeResponse(
                    show=target.show,
                    classification="MAJOR_SPOILER",
                    reason=(
                        f"Mock check: mentions S{mentioned_season}E{mentioned_episode}, "
                        f"which is beyond your watched episode "
                        f"(S{target.season}E{target.episode})."
                    ),
                    confidence=0.88,
                    source="mock",
                )
            return AnalyzeResponse(
                show=target.show,
                classification="SAFE",
                reason=(
                    f"Mock check: mentions S{mentioned_season}E{mentioned_episode}, "
                    f"which is within your watched progress "
                    f"(S{target.season}E{target.episode})."
                ),
                confidence=0.80,
                source="mock",
            )

    if any(keyword in lower_text for keyword in MAJOR_KEYWORDS):
        return AnalyzeResponse(
            show=target.show,
            classification="MAJOR_SPOILER",
            reason=(
                f"Mock check: mentions {target.show} with a major plot keyword."
            ),
            confidence=0.78,
            source="mock",
        )

    if any(keyword in lower_text for keyword in SAFE_KEYWORDS):
        return AnalyzeResponse(
            show=target.show,
            classification="SAFE",
            reason=(
                f"Mock check: looks like general {target.show} discussion "
                "without plot spoilers."
            ),
            confidence=0.75,
            source="mock",
        )

    return AnalyzeResponse(
        show=target.show,
        classification="POTENTIAL_SPOILER",
        reason=(
            f"Mock check: mentions {target.show}. Kept blurred for review until "
            "Gemini AI classification is connected in Milestone 5."
        ),
        confidence=0.60,
        source="mock",
    )


def classify_text(
    request: AnalyzeRequest,
    protected_shows: list[ProtectedShow],
) -> AnalyzeResponse:
    """Route classification to either mock rules or Gemini based on CLASSIFIER_MODE.

    Text that does not match any protected show returns SAFE immediately without
    calling Gemini to protect API quota and privacy.
    """
    target = find_target_show(request, protected_shows)
    if target is None:
        return AnalyzeResponse(
            show=request.show or "Unknown",
            classification="SAFE",
            reason="This text does not match any show in your protected list.",
            confidence=0.90,
            source="mock",
        )

    mode = os.getenv("CLASSIFIER_MODE", "gemini").strip().lower()
    if mode == "mock":
        return classify_with_mock(request, protected_shows)
    if mode == "gemini":
        return gemini_classifier.classify_with_gemini(request, target)

    return AnalyzeResponse(
        show=target.show,
        classification="POTENTIAL_SPOILER",
        reason=(
            f"Invalid CLASSIFIER_MODE '{mode}' on the backend. "
            "Kept blurred for manual review."
        ),
        confidence=0.0,
        source="fallback",
    )
