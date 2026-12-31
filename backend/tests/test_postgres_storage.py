import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from schemas import AnalyzeResponse, ProtectedShow, SettingsPayload
from services import storage

pytest.importorskip("psycopg")


@pytest.fixture
def isolated_postgres(monkeypatch):
    test_database_url = os.getenv("TEST_DATABASE_URL", "").strip()
    if not test_database_url:
        pytest.skip("Set TEST_DATABASE_URL to run PostgreSQL isolation tests.")

    import psycopg
    from psycopg.conninfo import make_conninfo
    from psycopg import sql

    schema_name = f"spoilershield_test_{uuid4().hex}"
    with psycopg.connect(test_database_url, autocommit=True) as connection:
        connection.execute(
            sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema_name))
        )

    database_url = make_conninfo(
        test_database_url,
        options=f"-c search_path={schema_name}",
    )
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("STORAGE_BACKEND", "postgres")
    monkeypatch.setenv("DATABASE_URL", database_url)

    try:
        storage.initialize_storage()
        yield
    finally:
        with psycopg.connect(test_database_url, autocommit=True) as connection:
            connection.execute(
                sql.SQL("DROP SCHEMA {} CASCADE").format(
                    sql.Identifier(schema_name)
                )
            )


def _result(classification: str) -> AnalyzeResponse:
    return AnalyzeResponse(
        show="Example Show",
        classification=classification,
        reason="Test classification.",
        confidence=0.9,
        source="gemini",
    )


def test_settings_and_empty_workspace_are_isolated(isolated_postgres):
    first_user = uuid4()
    second_user = uuid4()
    first_settings = SettingsPayload(
        protectedShows=[
            ProtectedShow(show="First Show", season=1, episode=2)
        ]
    )
    second_settings = SettingsPayload(
        protectedShows=[
            ProtectedShow(show="Second Show", season=2, episode=3)
        ]
    )

    assert storage.get_settings(first_user).protectedShows == []
    assert storage.get_settings(second_user).protectedShows == []
    storage.save_settings(first_settings, user_id=first_user)
    storage.save_settings(second_settings, user_id=second_user)

    assert storage.get_settings(first_user) == first_settings
    assert storage.get_settings(second_user) == second_settings


def test_same_reddit_item_and_detection_lab_activity_are_user_scoped(
    isolated_postgres,
):
    first_user = uuid4()
    second_user = uuid4()
    shared_item_id = "t3_shared"

    storage.record_activity(
        user_id=first_user,
        text="First user's Reddit text.",
        content_type="post",
        subreddit="r/Example",
        result=_result("MAJOR_SPOILER"),
        origin="reddit",
        reddit_item_id=shared_item_id,
    )
    storage.record_activity(
        user_id=second_user,
        text="Second user's Reddit text.",
        content_type="post",
        subreddit="r/Example",
        result=_result("SAFE"),
        origin="reddit",
        reddit_item_id=shared_item_id,
    )
    storage.record_activity(
        user_id=first_user,
        text="First user's lab submission.",
        content_type="comment",
        subreddit=None,
        result=_result("POTENTIAL_SPOILER"),
        origin="detection_lab",
    )

    first_entries = storage.get_activity_page(
        user_id=first_user, limit=20, origin="reddit"
    )[0]
    second_entries = storage.get_activity_page(
        user_id=second_user, limit=20, origin="reddit"
    )[0]
    assert len(first_entries) == 1
    assert len(second_entries) == 1
    assert first_entries[0].classification == "MAJOR_SPOILER"
    assert second_entries[0].classification == "SAFE"

    first_stats = storage.get_activity_stats(first_user)
    second_stats = storage.get_activity_stats(second_user)
    assert first_stats.contentAnalysed == 1
    assert first_stats.majorSpoilers == 1
    assert first_stats.detectionLabSubmissions == 1
    assert second_stats.contentAnalysed == 1
    assert second_stats.safe == 1
    assert second_stats.detectionLabSubmissions == 0


def test_activity_pagination_is_scoped_to_the_user(isolated_postgres):
    first_user = uuid4()
    second_user = uuid4()
    first_ids = [f"t3_first_{index}" for index in range(3)]

    for item_id in first_ids:
        storage.record_activity(
            user_id=first_user,
            text="First user's item.",
            content_type="post",
            subreddit=None,
            result=_result("SAFE"),
            origin="reddit",
            reddit_item_id=item_id,
        )
    storage.record_activity(
        user_id=second_user,
        text="Second user's item.",
        content_type="post",
        subreddit=None,
        result=_result("SAFE"),
        origin="reddit",
        reddit_item_id="t3_second_only",
    )

    entries = []
    cursor = None
    while True:
        page, cursor, has_more = storage.get_activity_page(
            user_id=first_user,
            limit=1,
            cursor=cursor,
        )
        entries.extend(page)
        if not has_more:
            break

    assert [entry.redditItemId for entry in entries] == list(reversed(first_ids))
    assert all(entry.redditItemId != "t3_second_only" for entry in entries)


def test_routes_scope_spoofed_settings_and_batch_calls_to_verified_user(
    isolated_postgres, monkeypatch
):
    from auth import get_current_user
    from main import app
    from routes import analyze as analyze_route

    first_user = uuid4()
    second_user = uuid4()
    first_settings = SettingsPayload(
        protectedShows=[
            ProtectedShow(show="First Show", season=1, episode=2)
        ]
    )
    second_settings = SettingsPayload(
        protectedShows=[
            ProtectedShow(show="Second Show", season=8, episode=1)
        ]
    )
    storage.save_settings(first_settings, user_id=first_user)
    storage.save_settings(second_settings, user_id=second_user)

    prior_override = app.dependency_overrides.get(get_current_user)
    app.dependency_overrides[get_current_user] = lambda: first_user
    try:
        with TestClient(app) as client:
            response = client.post(
                "/settings",
                json={
                    "user_id": str(second_user),
                    "protectedShows": [
                        {"show": "First Show", "season": 4, "episode": 2}
                    ],
                },
            )
            assert response.status_code == 200
            assert storage.get_settings(first_user).protectedShows[0].season == 4
            assert storage.get_settings(second_user) == second_settings

            response = client.get(f"/settings?user_id={second_user}")
            assert response.status_code == 200
            assert response.json()["protectedShows"][0]["show"] == "First Show"

            seen_settings = []

            def classify_batch(items, protected_shows):
                seen_settings.append(protected_shows)
                return [_result("SAFE") for _ in items]

            monkeypatch.setattr(
                analyze_route.classifier,
                "classify_batch",
                classify_batch,
            )
            response = client.post(
                "/analyze/batch",
                json={
                    "user_id": str(second_user),
                    "items": [
                        {
                            "id": "batch-user-a",
                            "text": "First user's Reddit item.",
                            "show": "First Show",
                            "redditItemId": "t3_batch_shared",
                            "origin": "reddit",
                        }
                    ],
                },
            )
            assert response.status_code == 200
            assert seen_settings == [first_settings.protectedShows]
            assert storage.get_activity_stats(first_user).contentAnalysed == 1
            assert storage.get_activity_stats(second_user).contentAnalysed == 0
    finally:
        if prior_override is None:
            app.dependency_overrides.pop(get_current_user, None)
        else:
            app.dependency_overrides[get_current_user] = prior_override


def test_extension_credentials_use_the_paired_users_settings(
    isolated_postgres, monkeypatch
):
    from main import app
    from routes import analyze as analyze_route
    from services import pairing

    first_user = uuid4()
    second_user = uuid4()
    first_settings = SettingsPayload(
        protectedShows=[
            ProtectedShow(show="First User Show", season=2, episode=4)
        ]
    )
    second_settings = SettingsPayload(
        protectedShows=[
            ProtectedShow(show="Second User Show", season=7, episode=9)
        ]
    )
    storage.save_settings(first_settings, user_id=first_user)
    storage.save_settings(second_settings, user_id=second_user)

    generated = pairing.generate_pairing_code(first_user)
    paired = pairing.exchange_pairing_code(
        generated.code,
        pairing.make_pairing_rate_limit_key("postgres-test-client"),
    )
    assert paired is not None
    _, extension = paired

    response_settings = []

    def classify_text(payload, protected_shows):
        response_settings.append(protected_shows)
        return _result("SAFE")

    monkeypatch.setattr(analyze_route.classifier, "classify_text", classify_text)
    headers = {"Authorization": f"Bearer {extension.credential}"}
    with TestClient(app) as client:
        response = client.get(
            f"/settings?user_id={second_user}",
            headers=headers,
        )
        assert response.status_code == 200
        assert response.json()["protectedShows"][0]["show"] == "First User Show"

        response = client.post(
            "/analyze",
            headers=headers,
            json={
                "text": "A test post.",
                "show": "First User Show",
                "user_id": str(second_user),
            },
        )
        assert response.status_code == 200
        assert response_settings == [first_settings.protectedShows]
        assert storage.get_activity_stats(first_user).detectionLabSubmissions == 1
        assert storage.get_activity_stats(second_user).detectionLabSubmissions == 0

        dashboard_devices = client.get("/extension/devices", headers=headers)
        assert dashboard_devices.status_code == 401
