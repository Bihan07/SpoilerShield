from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

Classification = Literal["SAFE", "POTENTIAL_SPOILER", "MAJOR_SPOILER"]
ContentType = Literal["post", "comment"]
AnalysisSource = Literal["mock", "gemini", "cache", "fallback"]


class ProtectedShow(BaseModel):
    show: str = Field(..., min_length=1, max_length=120, examples=["Stranger Things"])
    season: int = Field(..., ge=1, le=100, examples=[3])
    episode: int = Field(..., ge=0, le=2000, examples=[5])

    @field_validator("show")
    @classmethod
    def strip_show_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Show name cannot be empty.")
        return cleaned


class SettingsPayload(BaseModel):
    """Shared contract with the React dashboard.

    The selected episode means the user has watched that episode, including it.
    """

    protectedShows: list[ProtectedShow] = Field(default_factory=list, max_length=100)


class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    show: Optional[str] = Field(default=None, max_length=120)
    contentType: ContentType = Field(default="post")
    subreddit: Optional[str] = Field(default=None, max_length=100)

    @field_validator("text")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Text to analyze cannot be empty.")
        return cleaned


class AnalyzeResponse(BaseModel):
    show: str
    classification: Classification
    reason: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    source: AnalysisSource = "mock"
    retryable: bool = False


class ActivityEntry(BaseModel):
    id: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    show: str
    classification: Classification
    reason: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    contentType: ContentType
    subreddit: Optional[str] = None
    textPreview: str = Field(..., max_length=160)
    source: AnalysisSource = "mock"


class ActivityResponse(BaseModel):
    activity: list[ActivityEntry]
    total: int
