# SpoilerShield API Documentation

Base URL (local development): `http://127.0.0.1:8000`

Interactive docs (available while Uvicorn is running):
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

> **Shared Contract Note:** The `GET /settings` and `POST /settings` payload structure is shared directly with the React dashboard. Do not rename or restructure `protectedShows`, `show`, `season`, or `episode` without coordinating across the team.
>
> **Viewing progress rule:** The selected `episode` means the user **has watched that episode, including it**. For example, `season: 3, episode: 5` means Season 3 Episode 5 is safe, while Season 3 Episode 6 (and anything in Season 4+) is a spoiler.

---

## Allowed Classifications

| Value | Meaning | Extension behavior |
| --- | --- | --- |
| `SAFE` | Safe for the user's current viewing progress | Automatically unblur |
| `POTENTIAL_SPOILER` | Might spoil or lacks enough context to be sure | Keep blurred with a **Review** button |
| `MAJOR_SPOILER` | Reveals a significant event beyond watched progress | Keep blurred with a manual **Reveal** button |

---

## Endpoints

### `GET /health`

Checks that the backend server is running.

**Response `200 OK`**
```json
{
  "status": "ok",
  "service": "SpoilerShield API",
  "version": "0.5.0"
}
```

---

### `GET /settings`

Returns the user's protected shows and viewing progress.

**Response `200 OK`**
```json
{
  "protectedShows": [
    {
      "show": "Stranger Things",
      "season": 3,
      "episode": 5
    }
  ]
}
```

---

### `POST /settings`

Receives and saves the user's protected shows and viewing progress. Replaces the saved list with the submitted list.

**Request Body**
```json
{
  "protectedShows": [
    {
      "show": "Stranger Things",
      "season": 3,
      "episode": 5
    },
    {
      "show": "Breaking Bad",
      "season": 2,
      "episode": 10
    }
  ]
}
```

**Validation rules**
- `show`: non-empty string (1–120 characters)
- `season`: integer (`1`–`100`)
- `episode`: integer (`0`–`2000`; `0` means the user has not watched any episode of that season yet)

**Response `200 OK`**
Returns the saved settings payload matching the exact same structure.

---

### `POST /analyze`

Analyzes a piece of Reddit post or comment text against the user's saved viewing progress and records an entry in recent activity.

A local Gemini per-minute refusal is the exception: it still returns HTTP 200 and `POTENTIAL_SPOILER`, and it also sets `retryable` to `true`. That response is not written to activity history, because it is a queue signal rather than a spoiler verdict. Missing API keys, timeouts, invalid classifier mode, and other failures keep `retryable` at `false` and are still recorded.

> **Milestone 5–7 status:** Supports Gemini AI classification (`CLASSIFIER_MODE=gemini`, default) enriched with verified episode-aware reference data from `data/spoiler_reference_data.json` (currently *Stranger Things* Seasons 1–4), local mock rules (`CLASSIFIER_MODE=mock`), viewing-progress- and reference-fingerprint-aware in-memory caching (`"source": "cache"`), and fail-closed fallback (`"source": "fallback"` returning `POTENTIAL_SPOILER` on any error, timeout, missing key, or rate limit). The local rate-limit fallback is the only case with `"retryable": true`.

**Request Body**
```json
{
  "text": "I can't believe what happened in Stranger Things Season 4!",
  "show": "Stranger Things",
  "contentType": "post",
  "subreddit": "r/StrangerThings"
}
```

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `text` | string (1–4000 chars) | Yes | Visible post/comment text to analyze |
| `show` | string (max 120 chars) | No | Matched show name if known by the extension |
| `contentType` | `"post"` \| `"comment"` | No (default `"post"`) | Kind of Reddit item |
| `subreddit` | string (max 100 chars) | No | Optional subreddit label (e.g. `"r/StrangerThings"`) |

**Response `200 OK`**
```json
{
  "show": "Stranger Things",
  "classification": "MAJOR_SPOILER",
  "reason": "Mock check: mentions Season 4, which is beyond your progress (Season 3, Episode 5).",
  "confidence": 0.88,
  "source": "mock",
  "retryable": false
}
```

| Field | Type | Description |
| --- | --- | --- |
| `show` | string | Show matched for classification |
| `classification` | `"SAFE"` \| `"POTENTIAL_SPOILER"` \| `"MAJOR_SPOILER"` | Spoiler verdict |
| `reason` | string | Short human-readable explanation |
| `confidence` | number (`0.0`–`1.0`) | Confidence score |
| `source` | `"mock"` \| `"gemini"` \| `"cache"` \| `"fallback"` | Which classifier produced the result |
| `retryable` | boolean (optional, default `false`) | `true` only when the backend's local Gemini per-minute limiter refused the call before contacting Gemini. Older clients can ignore this field and still fail closed on `POTENTIAL_SPOILER`. |

---

### `GET /activity`

Returns recent spoiler detection activity, newest first. Only a short text preview (up to 120 characters) is stored — no usernames, cookies, or full Reddit comment histories.

**Query Parameters**
- `limit` (optional, integer `1`–`50`, default `20`)

**Response `200 OK`**
```json
{
  "activity": [
    {
      "id": "b6d9f3a0-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
      "timestamp": "2026-12-21T10:15:30.123456+00:00",
      "show": "Stranger Things",
      "classification": "MAJOR_SPOILER",
      "reason": "Mock check: mentions Season 4, which is beyond your progress (Season 3, Episode 5).",
      "confidence": 0.88,
      "contentType": "post",
      "subreddit": "r/StrangerThings",
      "textPreview": "I can't believe what happened in Stranger Things Season 4!",
      "source": "mock"
    }
  ],
  "total": 1
}
```
