import json
import logging
from types import SimpleNamespace
from uuid import UUID

import pytest
from pydantic import ValidationError

from routes import analyze as analyze_route
from schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    BatchAnalyzeItem,
    BatchAnalyzeRequest,
    ProtectedShow,
    SettingsPayload,
)
from services import gemini_classifier
from services.classifier import classify_batch

SHOW = ProtectedShow(show="Stranger Things", season=3, episode=5)
TEST_USER_ID = UUID("00000000-0000-4000-8000-000000000001")


def _item(item_id, text, **kwargs):
    return BatchAnalyzeItem(
        id=item_id,
        text=text,
        show="Stranger Things",
        **kwargs,
    )


def _verdict(item_id, classification, reason=None):
    return {
        "id": item_id,
        "classification": classification,
        "reason": reason or f"Valid {classification.lower()} classification.",
        "confidence": 0.9,
    }


def _install_gemini(monkeypatch, response_factory):
    pytest.importorskip("google.genai")
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test-key")
    calls = []

    def generate_content(**kwargs):
        calls.append(kwargs)
        response = response_factory(kwargs) if callable(response_factory) else response_factory
        if isinstance(response, Exception):
            raise response
        return SimpleNamespace(text=response)

    def get_client(api_key, timeout_seconds):
        assert api_key == "unit-test-key"
        assert timeout_seconds > 0
        return SimpleNamespace(
            models=SimpleNamespace(generate_content=generate_content)
        )

    monkeypatch.setattr(gemini_classifier, "_get_client", get_client)
    return calls


def test_batch_classifies_each_item_and_maps_results_by_id(monkeypatch):
    calls = _install_gemini(
        monkeypatch,
        json.dumps(
            {
                "results": [
                    _verdict("major", "MAJOR_SPOILER"),
                    _verdict("safe", "SAFE"),
                    _verdict("potential", "POTENTIAL_SPOILER"),
                ]
            }
        ),
    )
    items = [
        _item("safe", "A Stranger Things cast interview."),
        _item("potential", "A Stranger Things theory hints at something."),
        _item("major", "Stranger Things S4 reveals a death."),
    ]

    results = classify_batch(items, [SHOW])

    assert len(calls) == 1
    assert [result.classification for result in results] == [
        "SAFE",
        "POTENTIAL_SPOILER",
        "MAJOR_SPOILER",
    ]
    assert all(result.source == "gemini" for result in results)
    assert all(
        item.id in calls[0]["contents"]
        for item in items
    )
    assert len(gemini_classifier._call_timestamps) == 1


def test_batch_response_schema_matches_gemini_sdk_structure():
    pytest.importorskip("google.genai")
    from google.genai import _transformers

    schema = _transformers.t_schema(None, gemini_classifier.GeminiBatchVerdict)
    emitted = schema.model_dump(mode="json", by_alias=True, exclude_none=True)

    def assert_no_additional_properties(value):
        if isinstance(value, dict):
            assert "additional_properties" not in value
            assert "additionalProperties" not in value
            for nested_value in value.values():
                assert_no_additional_properties(nested_value)
        elif isinstance(value, list):
            for nested_value in value:
                assert_no_additional_properties(nested_value)

    assert_no_additional_properties(emitted)
    assert emitted["type"] == "OBJECT"
    results_schema = emitted["properties"]["results"]
    assert results_schema["type"] == "ARRAY"
    item_schema = results_schema["items"]
    assert item_schema["type"] == "OBJECT"
    assert set(item_schema["properties"]) == {
        "id",
        "classification",
        "reason",
        "confidence",
    }
    assert set(item_schema["required"]) == {
        "id",
        "classification",
        "reason",
        "confidence",
    }
    assert item_schema["properties"]["classification"]["enum"] == [
        "SAFE",
        "POTENTIAL_SPOILER",
        "MAJOR_SPOILER",
    ]


def test_identical_text_for_distinct_items_keeps_id_mapping(monkeypatch):
    calls = _install_gemini(
        monkeypatch,
        json.dumps(
            {
                "results": [
                    _verdict("reddit-comment", "MAJOR_SPOILER"),
                    _verdict("reddit-post", "SAFE"),
                ]
            }
        ),
    )
    text = "Stranger Things discussion with repeated text."
    results = classify_batch(
        [_item("reddit-post", text), _item("reddit-comment", text)],
        [SHOW],
    )

    assert len(calls) == 1
    assert [result.classification for result in results] == [
        "SAFE",
        "MAJOR_SPOILER",
    ]


def test_cache_hits_are_mixed_with_one_gemini_cache_miss(monkeypatch):
    calls = _install_gemini(
        monkeypatch,
        lambda kwargs: json.dumps({
            "results": [
                _verdict(
                    entry["id"],
                    "SAFE" if "soundtrack" in entry["analysis"] else "POTENTIAL_SPOILER",
                )
                for entry in json.loads(kwargs["contents"])["items"]
            ]
        }),
    )
    warm = _item("warm-original", "Stranger Things soundtrack discussion.")
    cold = _item("cold", "Stranger Things theory discussion.")
    classify_batch([warm], [SHOW])

    results = classify_batch(
        [
            _item("warm", warm.text),
            cold,
        ],
        [SHOW],
    )

    assert len(calls) == 2
    assert results[0].source == "cache"
    assert results[1].source == "gemini"
    assert len(gemini_classifier._call_timestamps) == 2


@pytest.mark.parametrize(
    ("rows", "expected"),
    [
        (
            [_verdict("present", "SAFE")],
            ["fallback", "gemini"],
        ),
        (
            [
                _verdict("duplicate", "SAFE"),
                _verdict("duplicate", "MAJOR_SPOILER"),
                _verdict("present", "POTENTIAL_SPOILER"),
            ],
            ["fallback", "gemini"],
        ),
        (
            [
                _verdict("present", "SAFE"),
                _verdict("unknown", "MAJOR_SPOILER"),
            ],
            ["fallback", "gemini"],
        ),
    ],
)
def test_missing_duplicate_and_unknown_ids_fail_closed_per_item(
    monkeypatch, rows, expected
):
    _install_gemini(monkeypatch, json.dumps({"results": rows}))

    results = classify_batch(
        [
            _item("duplicate", "Stranger Things discussion one."),
            _item("present", "Stranger Things discussion two."),
        ],
        [SHOW],
    )

    assert [result.source for result in results] == expected
    assert all(
        result.classification == "POTENTIAL_SPOILER"
        for result in results
        if result.source == "fallback"
    )


@pytest.mark.parametrize(
    "response_text",
    [
        "not JSON",
        json.dumps({"results": "not a list"}),
        json.dumps({"results": [{"id": "one", "classification": "SAFE"}]}),
    ],
)
def test_malformed_gemini_batch_fails_closed(monkeypatch, response_text):
    _install_gemini(monkeypatch, response_text)
    results = classify_batch(
        [
            _item("one", "Stranger Things soundtrack discussion."),
            _item("two", "Stranger Things theory discussion."),
        ],
        [SHOW],
    )

    assert all(result.classification == "POTENTIAL_SPOILER" for result in results)
    assert all(result.source == "fallback" for result in results)


def test_batch_result_with_unexpected_fields_fails_closed(monkeypatch):
    extra_field_result = _verdict("one", "SAFE")
    extra_field_result["unexpected"] = "not allowed"
    _install_gemini(
        monkeypatch,
        json.dumps({"results": [extra_field_result]}),
    )

    results = classify_batch(
        [_item("one", "Stranger Things soundtrack discussion.")],
        [SHOW],
    )

    assert results[0].classification == "POTENTIAL_SPOILER"
    assert results[0].source == "fallback"


def test_partial_item_validation_failure_does_not_discard_valid_sibling(monkeypatch):
    _install_gemini(
        monkeypatch,
        json.dumps(
            {
                "results": [
                    _verdict("valid", "MAJOR_SPOILER"),
                    {
                        "id": "invalid",
                        "classification": "NOT_A_CLASSIFICATION",
                        "reason": "Invalid classification.",
                        "confidence": 0.9,
                    },
                ]
            }
        ),
    )
    results = classify_batch(
        [
            _item("valid", "Stranger Things plot details."),
            _item("invalid", "Stranger Things other details."),
        ],
        [SHOW],
    )

    assert results[0].classification == "MAJOR_SPOILER"
    assert results[0].source == "gemini"
    assert results[1].classification == "POTENTIAL_SPOILER"
    assert results[1].source == "fallback"


def test_rate_limited_batch_is_retryable_and_uses_one_slot(monkeypatch):
    calls = _install_gemini(monkeypatch, "{}")
    rate_limits = []

    def reject_rate_limit_slot(limit):
        rate_limits.append(limit)
        return False

    monkeypatch.setattr(
        gemini_classifier, "_acquire_rate_limit_slot", reject_rate_limit_slot
    )

    results = classify_batch(
        [
            _item("one", "Stranger Things first post."),
            _item("two", "Stranger Things second post."),
        ],
        [SHOW],
    )

    assert calls == []
    assert rate_limits == [30]
    assert len(gemini_classifier._call_timestamps) == 0
    assert all(result.retryable for result in results)
    assert all(result.classification == "POTENTIAL_SPOILER" for result in results)


def test_gemini_quota_error_fails_closed_and_starts_cooldown(monkeypatch):
    calls = _install_gemini(
        monkeypatch, RuntimeError("429 RESOURCE_EXHAUSTED quota")
    )

    results = classify_batch(
        [
            _item("one", "Stranger Things first post."),
            _item("two", "Stranger Things second post."),
        ],
        [SHOW],
    )

    assert len(calls) == 1
    assert all(result.source == "fallback" for result in results)
    assert all(not result.retryable for result in results)
    assert gemini_classifier._quota_cooldown_until > 0


def test_batch_gemini_error_logs_diagnostics_without_exposing_api_key(
    monkeypatch, caplog
):
    api_key = f"AIza{'x' * 35}"
    monkeypatch.setenv("CLASSIFIER_MODE", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", api_key)

    class ClientError(Exception):
        code = 403
        response = SimpleNamespace(status_code=403)
        message = f"API key rejected: {api_key}"

    def generate_content(**kwargs):
        assert kwargs["model"] == gemini_classifier.DEFAULT_MODEL
        raise ClientError("Request failed.")

    def get_client(configured_key, timeout_seconds):
        assert configured_key == api_key
        assert timeout_seconds > 0
        return SimpleNamespace(
            models=SimpleNamespace(generate_content=generate_content)
        )

    monkeypatch.setattr(
        gemini_classifier, "_get_client", get_client
    )

    with caplog.at_level(logging.WARNING, logger="spoilershield.gemini"):
        results = classify_batch(
            [_item("auth-error", "Stranger Things discussion.")],
            [SHOW],
        )

    assert results[0].classification == "POTENTIAL_SPOILER"
    assert "exception=ClientError" in caplog.text
    assert "HTTP status=403" in caplog.text
    assert "category=authentication/authorization" in caplog.text
    assert "API key rejected: [REDACTED_API_KEY]" in caplog.text
    assert api_key not in caplog.text


def test_mock_mode_classifies_each_item_without_gemini(monkeypatch):
    monkeypatch.setenv("CLASSIFIER_MODE", "mock")

    results = classify_batch(
        [
            _item("safe", "Stranger Things cast interview."),
            _item("major", "Stranger Things Season 4 reveals a death."),
        ],
        [SHOW],
    )

    assert [result.classification for result in results] == [
        "SAFE",
        "MAJOR_SPOILER",
    ]
    assert all(result.source == "mock" for result in results)


def test_batch_request_requires_unique_ids_and_at_most_five_items():
    with pytest.raises(ValidationError):
        BatchAnalyzeRequest(
            items=[
                _item("duplicate", "Stranger Things post one."),
                _item("duplicate", "Stranger Things post two."),
            ]
        )

    with pytest.raises(ValidationError):
        BatchAnalyzeRequest(
            items=[
                _item(str(index), f"Stranger Things post {index}.")
                for index in range(6)
            ]
        )


def test_batch_endpoint_records_each_non_retryable_result(monkeypatch):
    items = [
        _item("safe", "Stranger Things cast."),
        _item("retry", "Stranger Things theory."),
        _item("major", "Stranger Things finale."),
    ]
    results = [
        AnalyzeResponse(
            show="Stranger Things",
            classification="SAFE",
            reason="Safe.",
            confidence=0.9,
            source="gemini",
        ),
        AnalyzeResponse(
            show="Stranger Things",
            classification="POTENTIAL_SPOILER",
            reason="Retry.",
            confidence=0.0,
            source="fallback",
            retryable=True,
        ),
        AnalyzeResponse(
            show="Stranger Things",
            classification="MAJOR_SPOILER",
            reason="Major.",
            confidence=0.9,
            source="gemini",
        ),
    ]
    recorded = []
    monkeypatch.setattr(
        analyze_route.storage,
        "get_settings",
        lambda user_id: SettingsPayload(protectedShows=[SHOW]),
    )
    monkeypatch.setattr(analyze_route.storage, "record_activity", lambda **entry: recorded.append(entry))
    def fake_classify_batch(batch_items, protected_shows):
        assert batch_items == items
        assert protected_shows == [SHOW]
        return results

    monkeypatch.setattr(
        analyze_route.classifier, "classify_batch", fake_classify_batch
    )

    response = analyze_route.analyze_batch(
        BatchAnalyzeRequest(items=items),
        user_id=TEST_USER_ID,
    )

    assert [entry.id for entry in response.results] == ["safe", "retry", "major"]
    assert [entry.classification for entry in response.results] == [
        "SAFE",
        "POTENTIAL_SPOILER",
        "MAJOR_SPOILER",
    ]
    assert len(recorded) == 2


def test_single_analyze_endpoint_remains_compatible(monkeypatch):
    from routes.analyze import analyze_text

    monkeypatch.setenv("CLASSIFIER_MODE", "mock")
    monkeypatch.setattr(
        analyze_route.storage,
        "get_settings",
        lambda user_id: SettingsPayload(protectedShows=[SHOW]),
    )
    recorded = []
    monkeypatch.setattr(
        analyze_route.storage,
        "record_activity",
        lambda **entry: recorded.append(entry),
    )

    result = analyze_text(
        AnalyzeRequest(
            text="Stranger Things Season 4 reveals a death.",
            show="Stranger Things",
        ),
        user_id=TEST_USER_ID,
    )

    assert result.classification == "MAJOR_SPOILER"
    assert result.source == "mock"
    assert len(recorded) == 1
