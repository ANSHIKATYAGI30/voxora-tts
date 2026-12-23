"""Environment-driven configuration for Voxora."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    # python-dotenv is optional when running unit tests with stdlib only.
    pass


def _is_vercel() -> bool:
    return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))


def _parse_origins(raw: str) -> list[str]:
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return origins


def _parse_bool(raw: str, default: bool = True) -> bool:
    if not raw:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Config:
    tts_engine: str
    max_text_length: int
    db_path: Path
    audio_dir: Path
    store_audio_in_db: bool
    cors_origins: list[str]
    piper_bin: str
    piper_models_dir: Path
    ffmpeg_bin: str
    is_serverless: bool
    min_speed: float = 0.5
    max_speed: float = 2.0
    min_pitch: int = -12
    max_pitch: int = 12


def load_config() -> Config:
    is_serverless = _is_vercel()

    default_db = "/tmp/voxora.db" if is_serverless else "data/voxora.db"
    default_audio = "/tmp/voxora_audio" if is_serverless else "data/audio"

    db_path = Path(os.getenv("SQLITE_DB_PATH", default_db)).resolve()
    audio_dir = Path(os.getenv("AUDIO_OUTPUT_DIR", default_audio)).resolve()

    if is_serverless:
        # Vercel's deployment directory is read-only outside /tmp.
        if not str(db_path).startswith("/tmp"):
            db_path = Path("/tmp/voxora.db")
        if not str(audio_dir).startswith("/tmp"):
            audio_dir = Path("/tmp/voxora_audio")

    db_path.parent.mkdir(parents=True, exist_ok=True)
    audio_dir.mkdir(parents=True, exist_ok=True)

    tts_engine = os.getenv("TTS_ENGINE", "edge").strip().lower()
    if tts_engine not in {"edge", "piper"}:
        tts_engine = "edge"

    try:
        max_text_length = max(50, min(10000, int(os.getenv("MAX_TEXT_LENGTH", "2500"))))
    except ValueError:
        max_text_length = 2500

    cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000")

    return Config(
        tts_engine=tts_engine,
        max_text_length=max_text_length,
        db_path=db_path,
        audio_dir=audio_dir,
        store_audio_in_db=_parse_bool(os.getenv("STORE_AUDIO_IN_DB", "true"), default=True),
        cors_origins=_parse_origins(cors_raw),
        piper_bin=os.getenv("PIPER_BIN", "piper").strip() or "piper",
        piper_models_dir=Path(os.getenv("PIPER_MODELS_DIR", "models/piper")).resolve(),
        ffmpeg_bin=os.getenv("FFMPEG_BIN", "ffmpeg").strip() or "ffmpeg",
        is_serverless=is_serverless,
    )
