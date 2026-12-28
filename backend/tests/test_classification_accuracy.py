import json
from types import SimpleNamespace

import pytest

from schemas import AnalyzeRequest, ProtectedShow
from services import gemini_classifier
from services.classifier import classify_text

SHOW = ProtectedShow(show="Stranger Things", season=3, episode=5)
SHOW_SEASON_START = ProtectedShow(show="Stranger Things", season=3, episode=0)

SYSTEM_STATUS_TEXTS = [
    "AI check failed or returned an invalid response. Kept blurred for manual review.",
    "AI temporarily unavailable (quota/rate limit cooldown). Kept blurred for manual review.",
    "Gemini API key is not configured on the backend. Kept blurred for manual review.",
    "Gemini SDK is not installed on the backend. Kept blurred for manual review.",
    "AI check timed out. Kept blurred for manual review.",
    "Gemini API quota or rate limit exceeded. Kept blurred for manual review.",
    "Local Gemini RPM limit reached. Retrying shortly; kept blurred for manual review.",
    "Backend unavailable or returned an error. Kept blurred for manual review.",
    "Backend check timed out. Kept blurred for manual review.",
    "Extension messaging error. Kept blurred for manual review.",
    "No text available to check. Kept blurred for review.",
    "Invalid CLASSIFIER_MODE 'banana' on the backend. Kept blurred for manual review.",
    "AI unavailable",
    "AI check unavailable — Stranger Things",
    "SpoilerShield: Revealed — AI check was unavailable (Stranger Things)",
    "SpoilerShield: Checking for spoilers (Stranger Things)...",
    "Temporarily blurred while checking against S3E5.",
    "Temporarily blurred while checking updated content against S3E5.",
    "Re-checking against updated progress (S3E5).",
]


def _result(text, shows=None, **kwargs):
    return classify_text(
        AnalyzeRequest(text=text, **kwargs),
        [SHOW] if shows is None else shows,
    )


@pytest.mark.parametrize("text", SYSTEM_STATUS_TEXTS)
def test_system_status_text_is_not_safe_without_a_show_name(text):
    result = _result(text, shows=[])

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"
    assert result.retryable is False
    assert result.confidence == 0.0


def test_within_progress_status_banner_is_not_treated_as_safe_content():
    """S3E5 inside a checking banner used to take the mock 'already watched' SAFE path."""
    result = _result(
        "Temporarily blurred while checking against S3E5.",
        show="Stranger Things",
    )

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"
    assert result.show == "Stranger Things"


def test_system_status_with_a_following_spoiler_still_reaches_classification():
    result = _result(
        "AI check unavailable — Stranger Things. Eddie dies in the finale.",
        show="Stranger Things",
    )

    assert result.classification == "MAJOR_SPOILER"
    assert result.source == "mock"


@pytest.mark.parametrize(
    "text",
    [
        "Is the AI unavailable for anyone else in Stranger Things? The cast is still great.",
        "People keep saying there is an AI error on the website, but the Stranger Things cast interview was fun.",
    ],
)
def test_ordinary_ai_discussion_is_not_a_backend_failure(text):
    result = _result(text, show="Stranger Things")

    assert result.classification == "SAFE"
    assert result.source == "mock"
    assert "Mock check" in result.reason


def test_unrelated_text_stays_safe():
    result = _result(
        "What should I cook for dinner this weekend?",
        shows=[SHOW],
        subreddit="r/80sSynthwave",
    )

    assert result.classification == "SAFE"
    assert result.source == "mock"
    assert result.show == "Unknown"


def test_missing_show_title_does_not_hide_a_matching_subreddit():
    result = _result(
        "Eddie dies in the finale.",
        subreddit="r/StrangerThings",
    )

    assert result.classification == "MAJOR_SPOILER"
    assert result.show == "Stranger Things"


def test_missing_show_title_does_not_hide_an_alias():
    result = _result("the strangerthings finale twist still shocks me")

    assert result.classification == "MAJOR_SPOILER"
    assert result.show == "Stranger Things"


def test_compact_show_field_matches_without_the_title_in_the_text():
    result = _result("Eddie dies in the finale.", show="StrangerThings")

    assert result.classification == "MAJOR_SPOILER"
    assert result.show == "Stranger Things"


def test_watched_episode_is_inclusive_safe():
    result = _result(
        "Stranger Things Season 3 Episode 5 was a great episode.",
        show="Stranger Things",
    )

    assert result.classification == "SAFE"
    assert result.source == "mock"


def test_next_episode_is_a_major_spoiler():
    result = _result(
        "Stranger Things Season 3 Episode 6 changes everything.",
        show="Stranger Things",
    )

    assert result.classification == "MAJOR_SPOILER"


def test_episode_zero_means_the_season_has_not_started():
    result = classify_text(
        AnalyzeRequest(
            text="Stranger Things S3E1 already has a huge death.",
            show="Stranger Things",
        ),
        [SHOW_SEASON_START],
    )

    assert result.classification == "MAJOR_SPOILER"


def test_later_season_stays_a_major_spoiler():
    result = _result(
        "I can't believe what happened in Stranger Things Season 4.",
        show="Stranger Things",
    )

    assert result.classification == "MAJOR_SPOILER"


def test_invalid_classifier_mode_fails_closed(monkeypatch):
    monkeypatch.setenv("CLASSIFIER_MODE", "banana")

    result = _result(
        "Eddie dies in the Stranger Things finale.",
        show="Stranger Things",
    )

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"
    assert result.retryable is False


def test_system_status_does_not_call_gemini(monkeypatch):
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test-key")

    def fail_if_called(*_args, **_kwargs):
        raise AssertionError("Gemini should not classify system status text.")

    monkeypatch.setattr(gemini_classifier, "_get_client", fail_if_called)

    result = _result(
        "AI check failed or returned an invalid response. Kept blurred for manual review.",
        show="Stranger Things",
    )

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"


def test_missing_api_key_fails_closed(monkeypatch):
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "")

    result = _result("Eddie dies in the Stranger Things finale.", show="Stranger Things")

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"
    assert "API key" in result.reason


def test_local_rate_limit_stays_retryable(monkeypatch):
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test-key")
    monkeypatch.setattr(gemini_classifier, "_acquire_rate_limit_slot", lambda _limit: False)

    result = _result("Eddie dies in the Stranger Things finale.", show="Stranger Things")

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"
    assert result.retryable is True


@pytest.mark.parametrize(
    ("raw", "classification"),
    [
        (
            {
                "classification": "SAFE",
                "reason": "Soundtrack and cast talk within watched episodes.",
                "confidence": 0.93,
            },
            "SAFE",
        ),
        (
            {
                "classification": "MAJOR_SPOILER",
                "reason": "Reveals a death after the watched episode.",
                "confidence": 0.91,
            },
            "MAJOR_SPOILER",
        ),
        (
            {
                "classification": "POTENTIAL_SPOILER",
                "reason": "The episode timing is ambiguous.",
                "confidence": 0.55,
            },
            "POTENTIAL_SPOILER",
        ),
    ],
)
def test_validate_verdict_accepts_real_classifications(raw, classification):
    verdict = gemini_classifier._validate_verdict(json.dumps(raw), "Stranger Things")

    assert verdict.classification == classification
    assert verdict.source == "gemini"
    assert verdict.show == "Stranger Things"


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "not json",
        "```json\n{\"classification\":\"SAFE\",\"reason\":\"ok\",\"confidence\":0.9}\n```",
        json.dumps(
            {
                "classification": "SAFE",
                "reason": "AI check failed or returned an invalid response.",
                "confidence": 0.99,
            }
        ),
        json.dumps(
            {
                "classification": "SAFE",
                "reason": "AI temporarily unavailable. Kept blurred for manual review.",
                "confidence": 0.4,
            }
        ),
    ],
)
def test_invalid_or_failure_verdicts_are_rejected(raw):
    with pytest.raises(ValueError):
        gemini_classifier._validate_verdict(raw, "Stranger Things")


def test_gemini_failure_verdict_is_fail_closed(monkeypatch):
    pytest.importorskip("google.genai")
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test-key")
    payload = json.dumps(
        {
            "classification": "SAFE",
            "reason": "AI unavailable. Kept blurred for manual review.",
            "confidence": 0.8,
        }
    )
    monkeypatch.setattr(
        gemini_classifier,
        "_get_client",
        lambda *_args, **_kwargs: SimpleNamespace(
            models=SimpleNamespace(generate_content=lambda **_kwargs: SimpleNamespace(text=payload))
        ),
    )

    result = _result(
        "The Stranger Things soundtrack in season 3 is wonderful.",
        show="Stranger Things",
    )

    assert result.classification == "POTENTIAL_SPOILER"
    assert result.source == "fallback"


def test_gemini_safe_and_major_and_cache_are_preserved(monkeypatch):
    pytest.importorskip("google.genai")
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test-key")
    calls = {"count": 0, "contents": "", "system": ""}

    def generate_content(**kwargs):
        calls["count"] += 1
        calls["contents"] = kwargs["contents"]
        calls["system"] = kwargs["config"].system_instruction
        if "soundtrack" in kwargs["contents"]:
            body = {
                "classification": "SAFE",
                "reason": "General soundtrack praise within watched progress.",
                "confidence": 0.9,
            }
        else:
            body = {
                "classification": "MAJOR_SPOILER",
                "reason": "Reveals a major death beyond watched progress.",
                "confidence": 0.95,
            }
        return SimpleNamespace(text=json.dumps(body))

    monkeypatch.setattr(
        gemini_classifier,
        "_get_client",
        lambda *_args, **_kwargs: SimpleNamespace(
            models=SimpleNamespace(generate_content=generate_content)
        ),
    )

    safe = _result(
        "The Stranger Things soundtrack during season 2 is beautiful.",
        show="Stranger Things",
    )
    safe_again = _result(
        "The Stranger Things soundtrack during season 2 is beautiful.",
        show="Stranger Things",
    )
    major = _result(
        "Stranger Things season 4 reveals that Eddie dies in the finale.",
        show="Stranger Things",
    )

    assert safe.classification == "SAFE"
    assert safe.source == "gemini"
    assert safe_again.classification == "SAFE"
    assert safe_again.source == "cache"
    assert major.classification == "MAJOR_SPOILER"
    assert major.source == "gemini"
    assert calls["count"] == 2
    assert "reference_chronology" in calls["contents"]
    assert "UNWATCHED EVENTS" in calls["contents"]
    assert "INCLUSIVE" in calls["system"]
