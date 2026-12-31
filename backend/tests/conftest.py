import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from services import gemini_classifier, pairing_store


@pytest.fixture(autouse=True)
def _isolated_classifier(monkeypatch, tmp_path):
    """Keep tests off the network and off Gemini's process-wide cache."""
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("STORAGE_BACKEND", "sqlite")
    monkeypatch.setenv("CLASSIFIER_MODE", "mock")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    monkeypatch.delenv("GEMINI_MAX_CALLS_PER_MINUTE", raising=False)
    monkeypatch.delenv("GEMINI_TIMEOUT_SECONDS", raising=False)
    monkeypatch.delenv("GEMINI_CACHE_TTL_SECONDS", raising=False)
    monkeypatch.setattr(
        pairing_store,
        "PAIRING_DB_FILE",
        tmp_path / "extension_pairing.sqlite3",
    )
    pairing_store.initialize_schema()
    gemini_classifier._cache.clear()
    gemini_classifier._call_timestamps.clear()
    gemini_classifier._quota_cooldown_until = 0.0
    gemini_classifier._cached_client = None
    gemini_classifier._cached_client_config = None
    yield
    gemini_classifier._cache.clear()
    gemini_classifier._call_timestamps.clear()
    gemini_classifier._quota_cooldown_until = 0.0
    gemini_classifier._cached_client = None
    gemini_classifier._cached_client_config = None
