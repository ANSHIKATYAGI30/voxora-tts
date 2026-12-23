"""Input validation and path-safety helpers for Voxora."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from backend.errors import VoxoraError

UUID_PATTERN = re.compile(r"^[0-9a-f]{32}$")
LANG_PATTERN = re.compile(r"^[a-z]{2,3}(-[A-Z]{2,4})?$")
VOICE_PATTERN = re.compile(r"^[A-Za-z0-9._-]{3,100}$")


@dataclass(frozen=True)
class ValidatedTTSRequest:
    text: str
    language: str
    voice: str
    speed: float
    pitch: int
    word_count: int
    char_count: int


def count_words(text: str) -> int:
    stripped = text.strip()
    if not stripped:
        return 0
    return len(stripped.split())


def validate_entry_id(entry_id: str) -> str:
    if not isinstance(entry_id, str) or not UUID_PATTERN.match(entry_id):
        raise VoxoraError("Invalid speech record identifier.", 400, "invalid_id")
    return entry_id


def safe_audio_path(audio_dir: Path, entry_id: str) -> Path:
    """Resolve an MP3 file path strictly confined within audio_dir."""
    clean_id = validate_entry_id(entry_id)
    base = audio_dir.resolve()
    candidate = (base / f"{clean_id}.mp3").resolve()
    base_prefix = str(base) + os.sep
    if not str(candidate).startswith(base_prefix):
        raise VoxoraError("Invalid audio path.", 400, "invalid_path")
    return candidate


def validate_tts_payload(
    payload: Any,
    *,
    max_text_length: int,
    min_speed: float = 0.5,
    max_speed: float = 2.0,
    min_pitch: int = -12,
    max_pitch: int = 12,
) -> ValidatedTTSRequest:
    if not isinstance(payload, dict):
        raise VoxoraError("Request body must be a JSON object.", 400, "invalid_payload")

    raw_text = payload.get("text")
    if not isinstance(raw_text, str):
        raise VoxoraError("Please enter some text to convert to speech.", 400, "missing_text")

    text = raw_text.strip()
    if not text:
        raise VoxoraError("Please enter some text to convert to speech.", 400, "empty_text")

    if len(text) > max_text_length:
        raise VoxoraError(
            f"Text exceeds the maximum length of {max_text_length} characters.",
            400,
            "text_too_long",
            {"max_length": max_text_length, "actual_length": len(text)},
        )

    language = str(payload.get("language", "en-US")).strip()
    if not LANG_PATTERN.match(language):
        raise VoxoraError("Please select a supported language code.", 400, "invalid_language")

    voice = str(payload.get("voice", "")).strip()
    if not VOICE_PATTERN.match(voice):
        raise VoxoraError("Please select a valid voice.", 400, "invalid_voice")

    try:
        speed = float(payload.get("speed", 1.0))
    except (TypeError, ValueError) as exc:
        raise VoxoraError("Speaking speed must be a number.", 400, "invalid_speed") from exc

    if speed < min_speed or speed > max_speed:
        raise VoxoraError(
            f"Speaking speed must be between {min_speed}x and {max_speed}x.",
            400,
            "speed_out_of_range",
        )

    try:
        pitch = int(round(float(payload.get("pitch", 0))))
    except (TypeError, ValueError) as exc:
        raise VoxoraError("Pitch must be a number.", 400, "invalid_pitch") from exc

    if pitch < min_pitch or pitch > max_pitch:
        raise VoxoraError(
            f"Pitch adjustment must be between {min_pitch} and +{max_pitch}.",
            400,
            "pitch_out_of_range",
        )

    return ValidatedTTSRequest(
        text=text,
        language=language,
        voice=voice,
        speed=round(speed, 2),
        pitch=pitch,
        word_count=count_words(text),
        char_count=len(text),
    )
