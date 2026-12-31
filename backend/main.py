import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from routes import activity, analyze, extension_pairing, settings
from services import storage

DEFAULT_ORIGINS = (
    "http://localhost:3000,"
    "http://127.0.0.1:3000,"
    "http://localhost:5173,"
    "http://127.0.0.1:5173"
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", DEFAULT_ORIGINS).split(",")
    if origin.strip()
]


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    storage.initialize_storage()
    yield


app = FastAPI(
    title="SpoilerShield API",
    description="Backend API for SpoilerShield — Enjoy the story. Not the spoilers.",
    version="0.5.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^chrome-extension://.*$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(settings.router)
app.include_router(analyze.router)
app.include_router(activity.router)
app.include_router(extension_pairing.router)


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Quick health check to confirm the API server is running."""
    return {"status": "ok", "service": "SpoilerShield API", "version": "0.5.0"}
