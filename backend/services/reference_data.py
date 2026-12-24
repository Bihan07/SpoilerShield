import hashlib
import json
from pathlib import Path
from threading import Lock
from typing import Literal

from pydantic import BaseModel, Field

DEFAULT_REFERENCE_PATH = (
    Path(__file__).resolve().parent.parent.parent
    / "data"
    / "spoiler_reference_data.json"
)

EventCategory = Literal["death", "revelation", "plot", "character"]
EventSeverity = Literal["major", "moderate"]
ProgressStatus = Literal["WATCHED", "UNWATCHED"]


class ReferenceEvent(BaseModel):
    id: str = Field(..., min_length=1)
    season: int = Field(..., ge=1, le=100)
    episode: int = Field(..., ge=1, le=2000)
    episodeTitle: str = Field(..., min_length=1)
    category: EventCategory
    severity: EventSeverity
    summary: str = Field(..., min_length=1)
    keywords: list[str] = Field(default_factory=list)


class ShowReference(BaseModel):
    show: str = Field(..., min_length=1)
    aliases: list[str] = Field(default_factory=list)
    coverage: str = Field(default="")
    notes: str = Field(default="")
    events: list[ReferenceEvent] = Field(default_factory=list)


class ReferenceDatabase(BaseModel):
    version: str = Field(..., min_length=1)
    updatedAt: str = Field(..., min_length=1)
    shows: list[ShowReference] = Field(default_factory=list)


_cache_lock = Lock()
_cached_path: Path | None = None
_cached_mtime: float | None = None
_cached_db: ReferenceDatabase | None = None
_cached_fingerprint: str | None = None


def _normalize_name(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


def _validate_progress(watched_season: int, watched_episode: int) -> None:
    if watched_season < 1:
        raise ValueError("watched_season must be >= 1.")
    if watched_episode < 0:
        raise ValueError("watched_episode must be >= 0.")


def load_reference_data(path: Path | None = None) -> ReferenceDatabase:
    """Load and validate the local spoiler reference JSON database.

    Caches in memory and automatically reloads if the file modification time changes.
    """
    global _cached_path, _cached_mtime, _cached_db, _cached_fingerprint

    target_path = (path or DEFAULT_REFERENCE_PATH).resolve()
    if not target_path.exists():
        raise FileNotFoundError(
            f"Spoiler reference database not found: {target_path}"
        )

    mtime = target_path.stat().st_mtime
    with _cache_lock:
        if (
            _cached_db is not None
            and _cached_path == target_path
            and _cached_mtime == mtime
        ):
            return _cached_db

        raw_bytes = target_path.read_bytes()
        raw_data = json.loads(raw_bytes.decode("utf-8"))

        db = ReferenceDatabase.model_validate(raw_data)
        content_hash = hashlib.sha256(raw_bytes).hexdigest()[:16]
        _cached_path = target_path
        _cached_mtime = mtime
        _cached_db = db
        _cached_fingerprint = f"{db.version}:{content_hash}"
        return db


def get_reference_fingerprint(path: Path | None = None) -> str:
    """Return a version+content fingerprint for cache invalidation."""
    load_reference_data(path)
    with _cache_lock:
        return _cached_fingerprint or "unknown"


def get_show_reference(
    show_name: str,
    path: Path | None = None,
) -> ShowReference | None:
    """Find reference data for a show by canonical name or alias (case-insensitive)."""
    needle = _normalize_name(show_name)
    if not needle:
        return None

    db = load_reference_data(path)
    for show_ref in db.shows:
        if _normalize_name(show_ref.show) == needle:
            return show_ref
        if any(_normalize_name(alias) == needle for alias in show_ref.aliases):
            return show_ref
    return None


def is_event_beyond_progress(
    event: ReferenceEvent,
    watched_season: int,
    watched_episode: int,
) -> bool:
    """Return True if an event occurs strictly after the user's watched episode.

    The selected episode is INCLUSIVE:
    - S3E5 watched -> S3E5 is False (safe), S3E6 is True (spoiler), S4E1 is True (spoiler).
    - S3E0 watched -> user has only finished Seasons 1-2; all S3E1+ events return True.
    """
    _validate_progress(watched_season, watched_episode)
    return (event.season, event.episode) > (watched_season, watched_episode)


def compare_event_progress(
    event: ReferenceEvent,
    watched_season: int,
    watched_episode: int,
) -> ProgressStatus:
    """Return 'UNWATCHED' if event is beyond viewing progress, else 'WATCHED'."""
    if is_event_beyond_progress(event, watched_season, watched_episode):
        return "UNWATCHED"
    return "WATCHED"


def split_events_by_progress(
    show_name: str,
    watched_season: int,
    watched_episode: int,
    path: Path | None = None,
) -> dict:
    """Split a show's reference events into watched (safe) and unwatched (spoiler) lists."""
    _validate_progress(watched_season, watched_episode)
    show_ref = get_show_reference(show_name, path=path)
    if show_ref is None:
        return {
            "show": show_name,
            "showFound": False,
            "coverage": "",
            "watched": [],
            "unwatched": [],
            "totalEvents": 0,
        }

    sorted_events = sorted(show_ref.events, key=lambda e: (e.season, e.episode, e.id))
    watched: list[ReferenceEvent] = []
    unwatched: list[ReferenceEvent] = []

    for event in sorted_events:
        if is_event_beyond_progress(event, watched_season, watched_episode):
            unwatched.append(event)
        else:
            watched.append(event)

    return {
        "show": show_ref.show,
        "showFound": True,
        "coverage": show_ref.coverage,
        "watched": watched,
        "unwatched": unwatched,
        "totalEvents": len(sorted_events),
    }


def _rank_events_for_text(
    events: list[ReferenceEvent],
    text: str | None,
    limit: int,
) -> list[ReferenceEvent]:
    """Select up to `limit` events, prioritizing keyword matches if text is provided."""
    if len(events) <= limit:
        return events
    if not text or not text.strip():
        return events[:limit]

    lower_text = text.lower()
    matched = [
        event
        for event in events
        if any(keyword.lower() in lower_text for keyword in event.keywords)
    ]
    unmatched = [event for event in events if event not in matched]
    selected = (matched + unmatched)[:limit]
    return sorted(selected, key=lambda e: (e.season, e.episode, e.id))


def format_reference_context(
    show_name: str,
    watched_season: int,
    watched_episode: int,
    *,
    text: str | None = None,
    max_events_per_section: int = 12,
    path: Path | None = None,
) -> str:
    """Build a prompt-ready episode chronology block for Gemini integration.

    Returns an empty string when no reference data exists for the given show.
    """
    split = split_events_by_progress(
        show_name,
        watched_season,
        watched_episode,
        path=path,
    )
    if not split["showFound"]:
        return ""

    watched = _rank_events_for_text(split["watched"], text, max_events_per_section)
    unwatched = _rank_events_for_text(split["unwatched"], text, max_events_per_section)

    lines = [
        f"Verified Reference Chronology for {split['show']} ({split['coverage']}):",
    ]
    if watched_episode == 0:
        lines.append(
            f"User progress: Has NOT watched any episode of Season {watched_season} yet."
        )
    else:
        lines.append(
            f"User progress: Watched up to and including S{watched_season}E{watched_episode}."
        )

    lines.append("WATCHED EVENTS (already seen / SAFE):")
    if watched:
        for event in watched:
            lines.append(
                f"- [S{event.season}E{event.episode}] ({event.category}/{event.severity}) {event.summary}"
            )
    else:
        lines.append("- (None before current progress in reference data.)")

    lines.append("UNWATCHED EVENTS (NOT seen yet / SPOILER):")
    if unwatched:
        for event in unwatched:
            lines.append(
                f"- [S{event.season}E{event.episode}] ({event.category}/{event.severity}) {event.summary}"
            )
    else:
        lines.append("- (None beyond current progress in documented coverage.)")

    return "\n".join(lines)
