import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from uuid import UUID

import pytest

from routes import activity as activity_route
from routes import analyze as analyze_route
from schemas import (
    AnalyzeResponse,
    BatchAnalyzeItem,
    BatchAnalyzeRequest,
    ProtectedShow,
    SettingsPayload,
)
from services import activity_store, storage

SHOW = ProtectedShow(show="Stranger Things", season=3, episode=5)
TEST_USER_ID = UUID("00000000-0000-4000-8000-000000000001")


@pytest.fixture
def isolated_activity_store(tmp_path, monkeypatch):
    database_path = tmp_path / "activity.sqlite3"
    legacy_file = tmp_path / "activity.json"
    monkeypatch.setattr(storage, "ACTIVITY_DB_FILE", database_path)
    monkeypatch.setattr(storage, "ACTIVITY_FILE", legacy_file)
    return database_path, legacy_file


def _result(classification, source="gemini"):
    return AnalyzeResponse(
        show="Stranger Things",
        classification=classification,
        reason=f"Verified {classification.lower()} result.",
        confidence=0.9 if source != "fallback" else 0.0,
        source=source,
    )


def _record(
    item_id,
    classification,
    *,
    source="gemini",
    origin="reddit",
    text=None,
    content_type="post",
):
    return storage.record_activity(
        text=text or "An identical sample Reddit post.",
        content_type=content_type,
        subreddit="r/StrangerThings",
        result=_result(classification, source),
        origin=origin,
        reddit_item_id=item_id,
    )


def test_repeated_reddit_analysis_counts_one_item_and_uses_latest_confirmed_result(
    isolated_activity_store,
):
    _record("t3_repeat", "POTENTIAL_SPOILER")
    _record("t3_repeat", "POTENTIAL_SPOILER")
    stats = storage.get_activity_stats()

    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 1
    assert len(storage.get_activity(limit=50)) == 2

    _record("t3_repeat", "SAFE")
    stats = storage.get_activity_stats()
    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 0
    assert stats.safe == 1


def test_different_reddit_ids_with_identical_text_count_separately(
    isolated_activity_store,
):
    identical_text = "Two Reddit items with the same text."
    _record("t3_post_a", "SAFE", text=identical_text)
    _record("t1_comment_b", "MAJOR_SPOILER", text=identical_text)

    stats = storage.get_activity_stats()
    assert stats.contentAnalysed == 2
    assert stats.spoilersDetected == 1


def test_reddit_item_id_is_unique_even_if_content_type_changes(
    isolated_activity_store,
):
    _record("t3_single_id", "SAFE", content_type="post")
    _record("t3_single_id", "MAJOR_SPOILER", content_type="comment")

    stats = storage.get_activity_stats()
    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 1
    assert stats.majorSpoilers == 1


def test_safe_potential_and_major_verdicts_are_counted_by_unique_item(
    isolated_activity_store,
):
    _record("t3_safe", "SAFE")
    _record("t1_potential", "POTENTIAL_SPOILER")
    _record("t1_major", "MAJOR_SPOILER")

    stats = storage.get_activity_stats()
    assert stats.contentAnalysed == 3
    assert stats.safe == 1
    assert stats.potentialSpoilers == 1
    assert stats.majorSpoilers == 1
    assert stats.spoilersDetected == 2


def test_daily_reddit_stats_use_unique_items_and_utc_first_seen_weekday(
    isolated_activity_store,
):
    database_path, legacy_file = isolated_activity_store
    legacy_file.write_text(
        json.dumps(
            [
                {
                    "id": "legacy-daily-record",
                    "timestamp": "2026-12-28T10:00:00+00:00",
                    "show": SHOW.show,
                    "classification": "SAFE",
                    "reason": "Legacy activity.",
                    "confidence": 0.9,
                    "contentType": "post",
                    "subreddit": None,
                    "textPreview": "A legacy record.",
                    "source": "gemini",
                }
            ]
        ),
        encoding="utf-8",
    )

    _record("t3_repeat_day", "SAFE")
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            """
            UPDATE reddit_items
            SET first_seen_at = ?
            WHERE reddit_item_id = ?
            """,
            ("2026-12-28T00:30:00+02:00", "t3_repeat_day"),
        )
    _record("t3_repeat_day", "SAFE")

    _record("t1_tuesday", "SAFE")
    _record("t3_fallback_monday", "POTENTIAL_SPOILER", source="fallback")
    _record(None, "MAJOR_SPOILER", origin="detection_lab")

    with sqlite3.connect(database_path) as connection:
        connection.executemany(
            """
            UPDATE reddit_items
            SET first_seen_at = ?
            WHERE reddit_item_id = ?
            """,
            [
                ("2026-12-29T12:00:00+00:00", "t1_tuesday"),
                ("2026-12-28T12:00:00+00:00", "t3_fallback_monday"),
            ],
        )

    stats = storage.get_activity_stats()
    weekday_counts = stats.redditActivityByWeekday

    assert [item.weekday for item in weekday_counts] == [
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
        "Sun",
    ]
    assert [item.count for item in weekday_counts] == [1, 1, 0, 0, 0, 0, 1]
    assert stats.contentAnalysed == 3
    assert sum(item.count for item in weekday_counts) == stats.contentAnalysed
    assert stats.fallbackResults == 1


def test_fallback_result_is_stored_but_excluded_from_spoiler_total(
    isolated_activity_store,
):
    entry = _record(
        "t3_unavailable",
        "POTENTIAL_SPOILER",
        source="fallback",
    )

    stats = storage.get_activity_stats()
    assert entry.isConfirmed is False
    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 0
    assert stats.unclassifiedRedditItems == 1
    assert stats.fallbackResults == 1


def test_fallback_reanalysis_does_not_replace_confirmed_classification(
    isolated_activity_store,
):
    _record("t3_confirmed", "POTENTIAL_SPOILER")
    _record("t3_confirmed", "MAJOR_SPOILER", source="fallback")

    stats = storage.get_activity_stats()
    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 1
    assert stats.potentialSpoilers == 1
    assert stats.majorSpoilers == 0


def test_detection_lab_is_separate_from_reddit_statistics(
    isolated_activity_store,
):
    entry = storage.record_activity(
        text="Manual Detection Lab input.",
        content_type="post",
        subreddit=None,
        result=_result("MAJOR_SPOILER"),
        origin="detection_lab",
    )

    stats = storage.get_activity_stats()
    assert entry.origin == "detection_lab"
    assert stats.contentAnalysed == 0
    assert stats.spoilersDetected == 0
    assert stats.detectionLabSubmissions == 1

    _record(
        None,
        "POTENTIAL_SPOILER",
        source="fallback",
        origin="detection_lab",
    )
    assert storage.get_activity_stats().fallbackResults == 0


def test_activity_route_can_filter_by_origin(isolated_activity_store):
    _record("t3_activity_filter", "SAFE")
    _record(
        None,
        "SAFE",
        origin="detection_lab",
    )

    reddit_entries = activity_route.get_activity(
        user_id=TEST_USER_ID, limit=50, origin="reddit"
    )
    lab_entries = activity_route.get_activity(
        user_id=TEST_USER_ID, limit=50, origin="detection_lab"
    )

    assert len(reddit_entries.activity) == 1
    assert reddit_entries.activity[0].origin == "reddit"
    assert len(lab_entries.activity) == 1
    assert lab_entries.activity[0].origin == "detection_lab"


def test_activity_cursor_pages_preserve_newest_first_order_and_page_boundary(
    isolated_activity_store,
):
    item_ids = [f"t3_paged_{index}" for index in range(23)]
    for item_id in item_ids:
        _record(item_id, "SAFE")

    first_page = activity_route.get_activity(user_id=TEST_USER_ID, limit=20)
    second_page = activity_route.get_activity(
        user_id=TEST_USER_ID,
        limit=20,
        cursor=first_page.nextCursor,
    )

    assert len(first_page.activity) == 20
    assert first_page.total == 20
    assert first_page.hasMore is True
    assert first_page.nextCursor is not None
    assert len(second_page.activity) == 3
    assert second_page.total == 3
    assert second_page.hasMore is False
    assert second_page.nextCursor is None
    assert [
        entry.redditItemId
        for entry in first_page.activity + second_page.activity
    ] == list(reversed(item_ids))


def test_activity_cursor_applies_origin_filter_on_every_page(
    isolated_activity_store,
):
    _record("t3_reddit_old", "SAFE")
    _record(None, "SAFE", origin="detection_lab")
    _record("t3_reddit_new", "SAFE")
    _record(None, "SAFE", origin="detection_lab")

    first_page = activity_route.get_activity(
        user_id=TEST_USER_ID, limit=1, origin="reddit"
    )
    second_page = activity_route.get_activity(
        user_id=TEST_USER_ID,
        limit=1,
        origin="reddit",
        cursor=first_page.nextCursor,
    )

    assert first_page.hasMore is True
    assert first_page.activity[0].redditItemId == "t3_reddit_new"
    assert second_page.hasMore is False
    assert second_page.activity[0].redditItemId == "t3_reddit_old"
    assert all(
        entry.origin == "reddit"
        for entry in first_page.activity + second_page.activity
    )


def test_batch_route_records_each_reddit_item_once(isolated_activity_store, monkeypatch):
    items = [
        BatchAnalyzeItem(
            id="analysis-a",
            redditItemId="t3_batch_a",
            text="Batch item A.",
            show=SHOW.show,
            origin="reddit",
        ),
        BatchAnalyzeItem(
            id="analysis-b",
            redditItemId="t1_batch_b",
            text="Batch item B.",
            show=SHOW.show,
            origin="reddit",
        ),
    ]
    settings_users = []

    def get_settings(user_id):
        settings_users.append(user_id)
        return SettingsPayload(protectedShows=[SHOW])

    monkeypatch.setattr(
        analyze_route.storage,
        "get_settings",
        get_settings,
    )

    recorded_users = []
    original_record_activity = storage.record_activity

    def record_activity(**activity):
        recorded_users.append(activity["user_id"])
        return original_record_activity(**activity)

    monkeypatch.setattr(
        analyze_route.storage,
        "record_activity",
        record_activity,
    )

    def classify_batch(batch_items, protected_shows):
        assert batch_items == items
        assert protected_shows == [SHOW]
        return [
            _result("SAFE"),
            _result("POTENTIAL_SPOILER"),
        ]

    monkeypatch.setattr(
        analyze_route.classifier,
        "classify_batch",
        classify_batch,
    )

    response = analyze_route.analyze_batch(
        BatchAnalyzeRequest(items=items),
        user_id=TEST_USER_ID,
    )
    stats = storage.get_activity_stats()

    assert [result.id for result in response.results] == ["analysis-a", "analysis-b"]
    assert settings_users == [TEST_USER_ID]
    assert recorded_users == [TEST_USER_ID, TEST_USER_ID]
    assert stats.contentAnalysed == 2
    assert stats.spoilersDetected == 1
    activity_entries = storage.get_activity(limit=50)
    assert {entry.redditItemId for entry in activity_entries} == {
        "t3_batch_a",
        "t1_batch_b",
    }


def test_reddit_item_without_stable_id_is_retained_but_not_counted_as_unique(
    isolated_activity_store,
):
    entry = _record(None, "POTENTIAL_SPOILER")
    stats = storage.get_activity_stats()

    assert entry.redditItemId is None
    assert stats.contentAnalysed == 0
    assert stats.unidentifiedRedditAnalyses == 1


def test_sqlite_activity_persists_after_reopening_store(
    isolated_activity_store,
):
    database_path, legacy_file = isolated_activity_store
    _record("t3_persistent", "MAJOR_SPOILER")

    activity_store._initialized_database = None
    activity_store._last_migration_report = None
    report = activity_store.initialize_activity_store(database_path, legacy_file)
    stats = storage.get_activity_stats()

    assert report["records_seen"] == 0
    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 1
    assert storage.get_activity(limit=1)[0].redditItemId == "t3_persistent"


def test_concurrent_duplicate_recording_counts_one_reddit_item(
    isolated_activity_store,
):
    with ThreadPoolExecutor(max_workers=8) as executor:
        entries = list(
            executor.map(
                lambda _index: _record("t3_concurrent", "POTENTIAL_SPOILER"),
                range(24),
            )
        )

    stats = storage.get_activity_stats()
    assert len(entries) == 24
    assert stats.contentAnalysed == 1
    assert stats.spoilersDetected == 1
    assert len(storage.get_activity(limit=50)) == 24


def test_json_migration_preserves_records_and_original_file(
    isolated_activity_store,
):
    database_path, legacy_file = isolated_activity_store
    historical = [
        {
            "id": "legacy-a",
            "timestamp": "2026-01-01T00:00:00+00:00",
            "show": "Stranger Things",
            "classification": "SAFE",
            "reason": "Historical safe record.",
            "confidence": 0.9,
            "contentType": "post",
            "subreddit": "r/StrangerThings",
            "textPreview": "Historical text A.",
            "source": "gemini",
        },
        {
            "id": "legacy-b",
            "timestamp": "2026-01-01T00:01:00+00:00",
            "show": "Stranger Things",
            "classification": "POTENTIAL_SPOILER",
            "reason": "Historical fallback record.",
            "confidence": 0.0,
            "contentType": "comment",
            "subreddit": None,
            "textPreview": "Historical text B.",
            "source": "fallback",
        },
    ]
    original_bytes = json.dumps(historical, indent=2).encode("utf-8")
    legacy_file.write_bytes(original_bytes)

    report = storage.initialize_activity_store()
    entries = storage.get_activity(limit=50)
    stats = storage.get_activity_stats()

    assert report["records_seen"] == 2
    assert report["records_imported"] == 2
    assert report["records_without_reddit_id"] == 2
    assert report["original_file_preserved"] is True
    assert legacy_file.read_bytes() == original_bytes
    assert {entry.id for entry in entries} == {"legacy-a", "legacy-b"}
    assert all(entry.origin == "legacy" for entry in entries)
    assert stats.contentAnalysed == 0
    assert stats.spoilersDetected == 0
    assert stats.fallbackResults == 0

    legacy_file.write_text("unreadable after completed migration", encoding="utf-8")
    activity_store._initialized_database = None
    activity_store._last_migration_report = None
    repeated_report = activity_store.initialize_activity_store(
        database_path, legacy_file
    )
    assert repeated_report["records_imported"] == 2
    assert repeated_report["records_already_imported"] == 0


def test_single_analyze_defaults_to_detection_lab_origin(monkeypatch):
    from schemas import AnalyzeRequest

    request = AnalyzeRequest(text="Manual test.", show=SHOW.show)
    assert request.origin == "detection_lab"
    assert request.redditItemId is None


def test_single_retryable_fallback_is_not_recorded_as_a_final_result(
    isolated_activity_store,
    monkeypatch,
):
    from routes.analyze import analyze_text
    from schemas import AnalyzeRequest

    monkeypatch.setattr(
        analyze_route.storage,
        "get_settings",
        lambda user_id: SettingsPayload(protectedShows=[SHOW]),
    )
    monkeypatch.setattr(
        analyze_route.classifier,
        "classify_text",
        lambda *_args: AnalyzeResponse(
            show=SHOW.show,
            classification="POTENTIAL_SPOILER",
            reason="Retry after service recovery.",
            confidence=0,
            source="fallback",
            retryable=True,
        ),
    )

    response = analyze_text(
        AnalyzeRequest(
            text="Reddit post content.",
            show=SHOW.show,
            origin="reddit",
            redditItemId="t3_retryable",
        ),
        user_id=TEST_USER_ID,
    )
    activity = storage.get_activity(limit=50)

    assert response.retryable is True
    assert activity == []


def test_activity_stats_route_exposes_persistent_counts(isolated_activity_store):
    _record("t3_stats_route", "MAJOR_SPOILER")

    response = activity_route.get_activity_stats(user_id=TEST_USER_ID)

    assert response.contentAnalysed == 1
    assert response.spoilersDetected == 1


def test_local_sqlite_settings_keep_the_existing_shared_file_behavior(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("STORAGE_BACKEND", "sqlite")
    monkeypatch.setattr(storage, "SETTINGS_FILE", tmp_path / "settings.json")
    first_user = TEST_USER_ID
    second_user = UUID("00000000-0000-4000-8000-000000000002")

    assert storage.get_settings(user_id=first_user).protectedShows[0].show == (
        "Stranger Things"
    )
    payload = SettingsPayload(protectedShows=[SHOW])
    storage.save_settings(payload, user_id=first_user)

    assert storage.get_settings(user_id=second_user) == payload


def test_production_requires_an_explicit_postgres_backend(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("STORAGE_BACKEND", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="explicitly configured"):
        storage.initialize_storage()

    monkeypatch.setenv("STORAGE_BACKEND", "sqlite")
    with pytest.raises(RuntimeError, match="must use STORAGE_BACKEND=postgres"):
        storage.initialize_storage()

    monkeypatch.setenv("STORAGE_BACKEND", "postgres")
    with pytest.raises(RuntimeError, match="DATABASE_URL is required"):
        storage.initialize_storage()
