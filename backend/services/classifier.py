import os
import re

from schemas import AnalyzeRequest, AnalyzeResponse, BatchAnalyzeItem, ProtectedShow
from services import gemini_classifier, reference_data

MAJOR_KEYWORDS = ("dies", "died", "dead", "kills", "killed", "death", "finale", "twist")
SAFE_KEYWORDS = ("no spoilers", "trailer", "cast", "release date", "merch", "fan art")
SEASON_PATTERN = re.compile(r"\b(?:season\s*|s)(\d{1,2})\b", re.IGNORECASE)
EPISODE_PATTERN = re.compile(r"\b(?:episode\s*|ep\.?\s*|e)(\d{1,3})\b", re.IGNORECASE)

# Whole-text labels that are SpoilerShield chrome, not viewer discussion.
_EXACT_STATUS_TEXTS = {
    "ai unavailable",
    "ai check unavailable",
    "kept blurred for manual review.",
    "kept blurred for review.",
    "gemini api key is not configured on the backend. kept blurred for manual review.",
    "ai temporarily unavailable (quota/rate limit cooldown). kept blurred for manual review.",
    "local gemini rpm limit reached. retrying shortly; kept blurred for manual review.",
    "gemini sdk is not installed on the backend. kept blurred for manual review.",
    "ai check timed out. kept blurred for manual review.",
    "gemini api quota or rate limit exceeded. kept blurred for manual review.",
    "ai check failed or returned an invalid response. kept blurred for manual review.",
    "this text does not match any show in your protected list.",
    "backend unavailable or returned an error. kept blurred for manual review.",
    "backend check timed out. kept blurred for manual review.",
    "backend returned no result. kept blurred for manual review.",
    "extension messaging error. kept blurred for manual review.",
    "no text available to check. kept blurred for review.",
    "system-generated ai status text is not a spoiler verdict. kept blurred for manual review.",
}

# Distinctive system sentences. Ordinary posts that merely mention an AI
# problem do not match these, and any real leftover words keep normal classification.
_STATUS_PATTERNS = (
    re.compile(r"gemini api key is not configured on the backend", re.IGNORECASE),
    re.compile(r"ai temporarily unavailable \(quota/rate limit cooldown\)", re.IGNORECASE),
    re.compile(r"local gemini rpm limit reached", re.IGNORECASE),
    re.compile(r"gemini sdk is not installed on the backend", re.IGNORECASE),
    re.compile(r"\bai check timed out\b", re.IGNORECASE),
    re.compile(r"gemini api quota or rate limit exceeded", re.IGNORECASE),
    re.compile(r"ai check failed or returned an invalid response", re.IGNORECASE),
    re.compile(r"invalid classifier_mode '[^']{0,40}' on the backend", re.IGNORECASE),
    re.compile(r"this text does not match any show in your protected list", re.IGNORECASE),
    re.compile(r"backend unavailable or returned an error", re.IGNORECASE),
    re.compile(r"backend check timed out", re.IGNORECASE),
    re.compile(r"backend returned no result", re.IGNORECASE),
    re.compile(r"extension messaging error", re.IGNORECASE),
    re.compile(r"no text available to check", re.IGNORECASE),
    re.compile(r"kept blurred for (?:manual )?review", re.IGNORECASE),
    re.compile(
        r"temporarily blurred while checking(?: updated content)? against s\d{1,2}\s*e\d{1,3}",
        re.IGNORECASE,
    ),
    re.compile(
        r"re-checking against updated progress \(s\d{1,2}\s*e\d{1,3}\)",
        re.IGNORECASE,
    ),
    re.compile(r"spoilershield:\s*checking for spoilers\s*\([^)]{1,80}\)", re.IGNORECASE),
    re.compile(
        r"spoilershield:\s*revealed\s*[—\-–]\s*ai check was unavailable\s*\([^)]{1,80}\)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bai check unavailable\b(?:\s*[—\-–:]\s*[^.,!;?]{1,80})?",
        re.IGNORECASE,
    ),
    re.compile(
        r"system-generated ai status text is not a spoiler verdict",
        re.IGNORECASE,
    ),
)

_STATUS_LEFTOVER_WORDS = {
    "a",
    "an",
    "the",
    "for",
    "to",
    "of",
    "and",
    "or",
    "review",
    "reveal",
    "hide",
    "again",
    "spoiler",
    "spoilers",
    "shield",
    "spoilershield",
    "checking",
    "manual",
    "kept",
    "blurred",
    "ai",
    "unavailable",
    "source",
    "mock",
    "gemini",
    "cached",
    "cache",
    "fallback",
}

SYSTEM_STATUS_REASON = (
    "System-generated AI status text is not a spoiler verdict. "
    "Kept blurred for manual review."
)


def _compact(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum())


def _aliases_for_show(show_name: str) -> list[str]:
    try:
        ref = reference_data.get_show_reference(show_name)
    except Exception:
        return []
    if ref is None:
        return []
    return [alias.strip() for alias in ref.aliases if alias and alias.strip()]


def _label_matches_show(label: str, show_name: str, aliases: list[str]) -> bool:
    requested = label.strip().lower()
    if not requested:
        return False
    candidates = [show_name, *aliases]
    if any(requested == candidate.strip().lower() for candidate in candidates):
        return True
    requested_slug = _compact(label)
    if len(requested_slug) < 4:
        return False
    return any(
        len(_compact(candidate)) >= 4 and _compact(candidate) == requested_slug
        for candidate in candidates
    )


def _subreddit_slug(subreddit: str | None) -> str:
    if not subreddit:
        return ""
    raw = subreddit.strip()
    if raw.lower().startswith("r/"):
        raw = raw[2:]
    return _compact(raw)


def _text_mentions_alias(text: str, alias: str) -> bool:
    if len(_compact(alias)) < 4:
        return False
    pattern = re.compile(rf"(?<!\w){re.escape(alias.strip())}(?!\w)", re.IGNORECASE)
    return pattern.search(text) is not None


def _is_system_generated_status_text(text: str) -> bool:
    """True only when the text is SpoilerShield's own status copy.

    A longer discussion that quotes an error and then talks about the show
    keeps its leftover words and is classified normally.
    """
    normalized = " ".join(text.split()).strip().lower()
    if not normalized:
        return False
    if normalized.strip(" .!-") in _EXACT_STATUS_TEXTS or normalized in _EXACT_STATUS_TEXTS:
        return True

    remaining = normalized
    matched = False
    for pattern in _STATUS_PATTERNS:
        if pattern.search(remaining):
            matched = True
            remaining = pattern.sub(" ", remaining)
    if not matched:
        return False

    words = re.sub(r"[^a-z0-9]+", " ", remaining).split()
    return all(word in _STATUS_LEFTOVER_WORDS for word in words)


def find_target_show(
    request: AnalyzeRequest,
    protected_shows: list[ProtectedShow],
) -> ProtectedShow | None:
    prepared = [(item, _aliases_for_show(item.show)) for item in protected_shows]

    if request.show and request.show.strip():
        for item, aliases in prepared:
            if _label_matches_show(request.show, item.show, aliases):
                return item

    lower_text = request.text.lower()
    for item, aliases in prepared:
        if item.show.lower() in lower_text:
            return item
        if any(_text_mentions_alias(request.text, alias) for alias in aliases):
            return item

    subreddit_slug = _subreddit_slug(request.subreddit)
    if len(subreddit_slug) >= 4:
        for item, aliases in prepared:
            names = [item.show, *aliases]
            if any(
                len(_compact(name)) >= 4 and _compact(name) == subreddit_slug
                for name in names
            ):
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


def _system_status_response(show: str) -> AnalyzeResponse:
    return AnalyzeResponse(
        show=show,
        classification="POTENTIAL_SPOILER",
        reason=SYSTEM_STATUS_REASON,
        confidence=0.0,
        source="fallback",
    )


def _classify_before_gemini(
    request: AnalyzeRequest,
    protected_shows: list[ProtectedShow],
    mode: str | None = None,
) -> tuple[ProtectedShow | None, AnalyzeResponse | None, str]:
    target = find_target_show(request, protected_shows)
    if _is_system_generated_status_text(request.text):
        show_name = target.show if target is not None else (request.show or "").strip() or "Unknown"
        return target, _system_status_response(show_name), mode or ""

    if target is None:
        return target, AnalyzeResponse(
            show=request.show or "Unknown",
            classification="SAFE",
            reason="This text does not match any show in your protected list.",
            confidence=0.90,
            source="mock",
        ), mode or ""

    mode = mode or os.getenv("CLASSIFIER_MODE", "gemini").strip().lower()
    if mode == "mock":
        return target, classify_with_mock(request, protected_shows), mode
    if mode == "gemini":
        return target, None, mode

    return target, AnalyzeResponse(
        show=target.show,
        classification="POTENTIAL_SPOILER",
        reason=(
            f"Invalid CLASSIFIER_MODE '{mode}' on the backend. "
            "Kept blurred for manual review."
        ),
        confidence=0.0,
        source="fallback",
    ), mode


def classify_text(
    request: AnalyzeRequest,
    protected_shows: list[ProtectedShow],
) -> AnalyzeResponse:
    """Route one item through the existing mock or Gemini classification flow."""
    target, result, mode = _classify_before_gemini(request, protected_shows)
    if result is not None:
        return result
    if target is None:
        return AnalyzeResponse(
            show=request.show or "Unknown",
            classification="POTENTIAL_SPOILER",
            reason="Could not identify a protected show. Kept blurred for manual review.",
            confidence=0.0,
            source="fallback",
        )
    if mode == "gemini":
        return gemini_classifier.classify_with_gemini(request, target)
    return AnalyzeResponse(
        show=target.show,
        classification="POTENTIAL_SPOILER",
        reason="Could not classify this item. Kept blurred for manual review.",
        confidence=0.0,
        source="fallback",
    )


def classify_batch(
    items: list[BatchAnalyzeItem],
    protected_shows: list[ProtectedShow],
) -> list[AnalyzeResponse]:
    """Classify each batch item independently, sharing one Gemini invocation."""
    mode = os.getenv("CLASSIFIER_MODE", "gemini").strip().lower()
    results: list[AnalyzeResponse | None] = []
    gemini_items: list[tuple[str, AnalyzeRequest, ProtectedShow]] = []

    for item in items:
        target, result, item_mode = _classify_before_gemini(item, protected_shows, mode)
        results.append(result)
        if result is None and target is not None and item_mode == "gemini":
            gemini_items.append((item.id, item, target))
        elif result is None:
            results[-1] = AnalyzeResponse(
                show=target.show if target is not None else item.show or "Unknown",
                classification="POTENTIAL_SPOILER",
                reason="Could not classify this item. Kept blurred for manual review.",
                confidence=0.0,
                source="fallback",
            )

    if gemini_items:
        gemini_results = gemini_classifier.classify_with_gemini_batch(gemini_items)
        for index, item in enumerate(items):
            if results[index] is None:
                results[index] = gemini_results.get(
                    item.id,
                    AnalyzeResponse(
                        show=item.show or "Unknown",
                        classification="POTENTIAL_SPOILER",
                        reason="No reliable batch result. Kept blurred for manual review.",
                        confidence=0.0,
                        source="fallback",
                    ),
                )

    return [
        result
        if result is not None
        else AnalyzeResponse(
            show=item.show or "Unknown",
            classification="POTENTIAL_SPOILER",
            reason="No reliable batch result. Kept blurred for manual review.",
            confidence=0.0,
            source="fallback",
        )
        for item, result in zip(items, results)
    ]
