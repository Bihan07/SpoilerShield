import hashlib
import json
import logging
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import uuid4

from pydantic import ValidationError

from schemas import (
    ActivityEntry,
    ActivityOrigin,
    ActivityStatsResponse,
    AnalysisOrigin,
    AnalyzeResponse,
    ContentType,
)

logger = logging.getLogger("spoilershield.activity")

PREVIEW_LENGTH = 120
MAX_ACTIVITY_QUERY_LIMIT = 50
_DB_INIT_LOCK = Lock()
_initialized_database: Path | None = None
_last_migration_report: dict[str, Any] | None = None

_SCHEMA = """
CREATE TABLE IF NOT EXISTS activity_records (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id TEXT NOT NULL UNIQUE,
    migration_key TEXT UNIQUE,
    timestamp TEXT NOT NULL,
    show TEXT NOT NULL,
    classification TEXT NOT NULL,
    reason TEXT NOT NULL,
    confidence REAL NOT NULL,
    content_type TEXT NOT NULL,
    subreddit TEXT,
    text_preview TEXT NOT NULL,
    source TEXT NOT NULL,
    origin TEXT NOT NULL CHECK (origin IN ('reddit', 'detection_lab', 'legacy')),
    reddit_item_id TEXT,
    is_confirmed INTEGER NOT NULL CHECK (is_confirmed IN (0, 1)),
    legacy_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_activity_records_recent
    ON activity_records(sequence DESC);
CREATE INDEX IF NOT EXISTS idx_activity_records_origin
    ON activity_records(origin, sequence DESC);

CREATE TABLE IF NOT EXISTS reddit_items (
    reddit_item_id TEXT NOT NULL,
    content_type TEXT NOT NULL,
    first_seen_at TEXT NOT NULL,
    last_analyzed_at TEXT NOT NULL,
    show TEXT NOT NULL,
    subreddit TEXT,
    text_preview TEXT NOT NULL,
    latest_confirmed_classification TEXT,
    latest_confirmed_source TEXT,
    latest_confirmed_at TEXT,
    PRIMARY KEY (reddit_item_id)
);

CREATE TABLE IF NOT EXISTS migration_reports (
    migration_name TEXT PRIMARY KEY,
    source_path TEXT NOT NULL,
    records_seen INTEGER NOT NULL,
    records_imported INTEGER NOT NULL,
    records_already_imported INTEGER NOT NULL,
    records_without_reddit_id INTEGER NOT NULL,
    completed_at TEXT NOT NULL
);
"""


def _connect(database_path: Path) -> sqlite3.Connection:
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(
        str(database_path),
        timeout=10,
        isolation_level=None,
    )
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA busy_timeout = 10000")
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _make_preview(text: str) -> str:
    collapsed = " ".join(text.split())
    if len(collapsed) <= PREVIEW_LENGTH:
        return collapsed
    return f"{collapsed[:PREVIEW_LENGTH].rstrip()}..."


def _is_confirmed(source: str) -> bool:
    return source in {"gemini", "cache"}


def _read_legacy_rows(legacy_file: Path) -> list[tuple[ActivityEntry, str, str]]:
    if not legacy_file.exists():
        return []

    try:
        with legacy_file.open("r", encoding="utf-8") as file:
            raw_data = json.load(file)
    except (OSError, json.JSONDecodeError) as error:
        raise RuntimeError(
            f"Cannot migrate legacy activity file {legacy_file}: {error}"
        ) from error

    if not isinstance(raw_data, list):
        raise RuntimeError(
            f"Cannot migrate legacy activity file {legacy_file}: expected a JSON array."
        )

    occurrences: Counter[str] = Counter()
    migrated: list[tuple[ActivityEntry, str, str]] = []
    for index, raw_entry in enumerate(raw_data):
        if not isinstance(raw_entry, dict):
            raise RuntimeError(
                f"Cannot migrate legacy activity record {index}: expected a JSON object."
            )

        serialized = json.dumps(
            raw_entry,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
        digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
        occurrence = occurrences[digest]
        occurrences[digest] += 1
        migration_key = f"activity-json-v1:{digest}:{occurrence}"
        confirmed = _is_confirmed(str(raw_entry.get("source", "")))

        entry_data = {
            **raw_entry,
            "origin": "legacy",
            "redditItemId": None,
            "isConfirmed": confirmed,
        }
        try:
            entry = ActivityEntry.model_validate(entry_data)
        except ValidationError as error:
            raise RuntimeError(
                f"Cannot migrate legacy activity record {index}: "
                "record does not match the existing activity schema."
            ) from error
        migrated.append((entry, migration_key, serialized))

    return migrated


def initialize_activity_store(
    database_path: Path,
    legacy_file: Path,
) -> dict[str, Any]:
    """Create the SQLite schema and import JSON history without modifying it."""
    global _initialized_database, _last_migration_report

    resolved_database = database_path.resolve()
    with _DB_INIT_LOCK:
        if _initialized_database == resolved_database and _last_migration_report:
            return dict(_last_migration_report)

        connection = _connect(resolved_database)
        try:
            connection.execute("PRAGMA journal_mode = WAL")
            connection.executescript(_SCHEMA)
            connection.execute("BEGIN IMMEDIATE")

            existing_report = connection.execute(
                """
                SELECT source_path, records_seen, records_imported,
                       records_already_imported, records_without_reddit_id,
                       completed_at
                FROM migration_reports
                WHERE migration_name = 'activity-json-v1'
                """
            ).fetchone()
            if existing_report is not None:
                records_seen = existing_report["records_seen"]
                records_imported = existing_report["records_imported"]
                records_already_imported = max(
                    0,
                    records_seen - records_imported,
                )
                if (
                    records_already_imported
                    != existing_report["records_already_imported"]
                ):
                    connection.execute(
                        """
                        UPDATE migration_reports
                        SET records_already_imported = ?
                        WHERE migration_name = 'activity-json-v1'
                        """,
                        (records_already_imported,),
                    )
                report = {
                    "source_path": existing_report["source_path"],
                    "records_seen": records_seen,
                    "records_imported": records_imported,
                    "records_already_imported": records_already_imported,
                    "records_without_reddit_id": existing_report[
                        "records_without_reddit_id"
                    ],
                    "completed_at": existing_report["completed_at"],
                    "original_file_preserved": True,
                }
            else:
                legacy_rows = _read_legacy_rows(legacy_file)
                imported = 0
                for entry, migration_key, raw_json in legacy_rows:
                    legacy_timestamp = json.loads(raw_json).get("timestamp")
                    cursor = connection.execute(
                        """
                        INSERT INTO activity_records (
                            record_id, migration_key, timestamp, show, classification,
                            reason, confidence, content_type, subreddit, text_preview,
                            source, origin, reddit_item_id, is_confirmed, legacy_json
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'legacy', NULL, ?, ?)
                        ON CONFLICT(migration_key) DO NOTHING
                        """,
                        (
                            entry.id,
                            migration_key,
                            legacy_timestamp
                            if isinstance(legacy_timestamp, str)
                            else entry.timestamp.isoformat(),
                            entry.show,
                            entry.classification,
                            entry.reason,
                            entry.confidence,
                            entry.contentType,
                            entry.subreddit,
                            entry.textPreview,
                            entry.source,
                            int(entry.isConfirmed),
                            raw_json,
                        ),
                    )
                    imported += cursor.rowcount

                already_imported = len(legacy_rows) - imported
                report = {
                    "source_path": str(legacy_file.resolve()),
                    "records_seen": len(legacy_rows),
                    "records_imported": imported,
                    "records_already_imported": already_imported,
                    "records_without_reddit_id": len(legacy_rows),
                    "original_file_preserved": True,
                }
                completed_at = datetime.now(timezone.utc).isoformat()
                connection.execute(
                    """
                    INSERT INTO migration_reports (
                        migration_name, source_path, records_seen, records_imported,
                        records_already_imported, records_without_reddit_id,
                        completed_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        "activity-json-v1",
                        report["source_path"],
                        report["records_seen"],
                        report["records_imported"],
                        report["records_already_imported"],
                        report["records_without_reddit_id"],
                        completed_at,
                    ),
                )
                report["completed_at"] = completed_at
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

        _initialized_database = resolved_database
        _last_migration_report = report
        logger.info(
            "Activity JSON migration: seen=%d imported=%d already_imported=%d "
            "without_reddit_id=%d original_preserved=true",
            report["records_seen"],
            report["records_imported"],
            report["records_already_imported"],
            report["records_without_reddit_id"],
        )
        return dict(report)


def get_migration_report(database_path: Path) -> dict[str, Any] | None:
    connection = _connect(database_path)
    try:
        row = connection.execute(
            """
            SELECT source_path, records_seen, records_imported,
                   records_already_imported, records_without_reddit_id,
                   completed_at
            FROM migration_reports
            WHERE migration_name = 'activity-json-v1'
            """
        ).fetchone()
        if row is None:
            return None
        return {
            "source_path": row["source_path"],
            "records_seen": row["records_seen"],
            "records_imported": row["records_imported"],
            "records_already_imported": row["records_already_imported"],
            "records_without_reddit_id": row["records_without_reddit_id"],
            "completed_at": row["completed_at"],
            "original_file_preserved": True,
        }
    finally:
        connection.close()


def _ensure_initialized(database_path: Path, legacy_file: Path) -> None:
    initialize_activity_store(database_path, legacy_file)


def record_activity(
    *,
    database_path: Path,
    legacy_file: Path,
    text: str,
    content_type: ContentType,
    subreddit: str | None,
    result: AnalyzeResponse,
    origin: AnalysisOrigin,
    reddit_item_id: str | None,
) -> ActivityEntry:
    _ensure_initialized(database_path, legacy_file)
    clean_item_id = reddit_item_id.strip() if reddit_item_id else None
    if not clean_item_id:
        clean_item_id = None
    if origin != "reddit" and clean_item_id is not None:
        raise ValueError("reddit_item_id can only be stored for Reddit activity.")

    confirmed = _is_confirmed(result.source)
    entry = ActivityEntry(
        id=str(uuid4()),
        show=result.show,
        classification=result.classification,
        reason=result.reason,
        confidence=result.confidence,
        contentType=content_type,
        subreddit=subreddit,
        textPreview=_make_preview(text),
        source=result.source,
        origin=origin,
        redditItemId=clean_item_id,
        isConfirmed=confirmed,
    )
    timestamp = entry.timestamp.isoformat()
    connection = _connect(database_path)
    try:
        connection.execute("BEGIN IMMEDIATE")
        connection.execute(
            """
            INSERT INTO activity_records (
                record_id, migration_key, timestamp, show, classification, reason,
                confidence, content_type, subreddit, text_preview, source, origin,
                reddit_item_id, is_confirmed, legacy_json
            ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            """,
            (
                entry.id,
                timestamp,
                entry.show,
                entry.classification,
                entry.reason,
                entry.confidence,
                entry.contentType,
                entry.subreddit,
                entry.textPreview,
                entry.source,
                entry.origin,
                entry.redditItemId,
                int(confirmed),
            ),
        )

        if origin == "reddit" and clean_item_id is not None:
            connection.execute(
                """
                INSERT INTO reddit_items (
                    reddit_item_id, content_type, first_seen_at, last_analyzed_at,
                    show, subreddit, text_preview
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(reddit_item_id) DO UPDATE SET
                    last_analyzed_at = excluded.last_analyzed_at,
                    show = excluded.show,
                    subreddit = excluded.subreddit,
                    text_preview = excluded.text_preview
                """,
                (
                    clean_item_id,
                    content_type,
                    timestamp,
                    timestamp,
                    entry.show,
                    entry.subreddit,
                    entry.textPreview,
                ),
            )
            if confirmed:
                connection.execute(
                    """
                    UPDATE reddit_items
                    SET latest_confirmed_classification = ?,
                        latest_confirmed_source = ?,
                        latest_confirmed_at = ?
                    WHERE reddit_item_id = ?
                    """,
                    (
                        entry.classification,
                        entry.source,
                        timestamp,
                        clean_item_id,
                    ),
                )

        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()

    return entry


def _row_to_activity(row: sqlite3.Row) -> ActivityEntry:
    return ActivityEntry(
        id=row["record_id"],
        timestamp=row["timestamp"],
        show=row["show"],
        classification=row["classification"],
        reason=row["reason"],
        confidence=row["confidence"],
        contentType=row["content_type"],
        subreddit=row["subreddit"],
        textPreview=row["text_preview"],
        source=row["source"],
        origin=row["origin"],
        redditItemId=row["reddit_item_id"],
        isConfirmed=bool(row["is_confirmed"]),
    )


def get_activity(
    *,
    database_path: Path,
    legacy_file: Path,
    limit: int = 20,
    origin: ActivityOrigin | None = None,
) -> list[ActivityEntry]:
    entries, _, _ = get_activity_page(
        database_path=database_path,
        legacy_file=legacy_file,
        limit=limit,
        origin=origin,
    )
    return entries


def get_activity_page(
    *,
    database_path: Path,
    legacy_file: Path,
    limit: int = 20,
    origin: ActivityOrigin | None = None,
    cursor: int | None = None,
) -> tuple[list[ActivityEntry], int | None, bool]:
    _ensure_initialized(database_path, legacy_file)
    safe_limit = max(1, min(limit, MAX_ACTIVITY_QUERY_LIMIT))
    connection = _connect(database_path)
    try:
        query = """
            SELECT sequence, record_id, timestamp, show, classification, reason,
                   confidence, content_type, subreddit, text_preview, source,
                   origin, reddit_item_id, is_confirmed
            FROM activity_records
        """
        conditions: list[str] = []
        parameters: list[Any] = []
        if origin is not None:
            conditions.append("origin = ?")
            parameters.append(origin)
        if cursor is not None:
            conditions.append("sequence < ?")
            parameters.append(cursor)
        if conditions:
            query += " WHERE " + " AND ".join(conditions)
        query += " ORDER BY sequence DESC LIMIT ?"
        parameters.append(safe_limit + 1)
        rows = connection.execute(query, parameters).fetchall()

        has_more = len(rows) > safe_limit
        page_rows = rows[:safe_limit]
        next_cursor = (
            int(page_rows[-1]["sequence"])
            if has_more and page_rows
            else None
        )
        return (
            [_row_to_activity(row) for row in page_rows],
            next_cursor,
            has_more,
        )
    finally:
        connection.close()


def get_stats(
    *,
    database_path: Path,
    legacy_file: Path,
) -> ActivityStatsResponse:
    _ensure_initialized(database_path, legacy_file)
    connection = _connect(database_path)
    try:
        connection.execute("BEGIN")
        stats_row = connection.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM reddit_items) AS content_analysed,
                (SELECT COUNT(*) FROM reddit_items
                    WHERE latest_confirmed_classification IN
                    ('POTENTIAL_SPOILER', 'MAJOR_SPOILER')) AS spoilers_detected,
                (SELECT COUNT(*) FROM reddit_items
                    WHERE latest_confirmed_classification = 'SAFE') AS safe,
                (SELECT COUNT(*) FROM reddit_items
                    WHERE latest_confirmed_classification = 'POTENTIAL_SPOILER')
                    AS potential_spoilers,
                (SELECT COUNT(*) FROM reddit_items
                    WHERE latest_confirmed_classification = 'MAJOR_SPOILER')
                    AS major_spoilers,
                (SELECT COUNT(*) FROM reddit_items
                    WHERE latest_confirmed_classification IS NULL)
                    AS unclassified_reddit_items,
                (SELECT COUNT(*) FROM activity_records
                    WHERE origin = 'reddit' AND reddit_item_id IS NULL)
                    AS unidentified_reddit_analyses,
                (SELECT COUNT(*) FROM activity_records
                    WHERE origin = 'detection_lab') AS detection_lab_submissions,
                (SELECT COUNT(*) FROM activity_records
                    WHERE origin = 'reddit' AND source = 'fallback')
                    AS fallback_results
            """
        ).fetchone()

        weekday_rows = connection.execute(
            """
            SELECT CAST(strftime('%w', first_seen_at) AS INTEGER) AS weekday,
                   COUNT(*) AS item_count
            FROM reddit_items
            GROUP BY weekday
            """
        ).fetchall()
        monday_first_counts = [0] * 7
        for weekday_row in weekday_rows:
            sqlite_weekday = weekday_row["weekday"]
            if sqlite_weekday is None or not 0 <= sqlite_weekday <= 6:
                raise RuntimeError(
                    "Cannot calculate Reddit activity weekday for an invalid "
                    "first_seen_at timestamp."
                )
            monday_first_index = (sqlite_weekday + 6) % 7
            monday_first_counts[monday_first_index] = weekday_row["item_count"]

        if sum(monday_first_counts) != stats_row["content_analysed"]:
            raise RuntimeError(
                "Reddit activity weekday counts do not match contentAnalysed."
            )

        connection.commit()
        return ActivityStatsResponse(
            contentAnalysed=stats_row["content_analysed"],
            spoilersDetected=stats_row["spoilers_detected"],
            safe=stats_row["safe"],
            potentialSpoilers=stats_row["potential_spoilers"],
            majorSpoilers=stats_row["major_spoilers"],
            unclassifiedRedditItems=stats_row["unclassified_reddit_items"],
            unidentifiedRedditAnalyses=stats_row["unidentified_reddit_analyses"],
            detectionLabSubmissions=stats_row["detection_lab_submissions"],
            fallbackResults=stats_row["fallback_results"],
            redditActivityByWeekday=[
                {
                    "weekday": weekday,
                    "count": monday_first_counts[index],
                }
                for index, weekday in enumerate(
                    ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
                )
            ],
        )
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
