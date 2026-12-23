"""SQLite persistence layer for Voxora speech history.

Note on Vercel serverless deployments:
The local filesystem is read-only outside /tmp, and /tmp is ephemeral between
cold starts. SQLite is ideal for local development; for permanent history in
serverless production, configure a hosted database (e.g. Turso/LibSQL or Postgres).
"""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS speech_history (
    id TEXT PRIMARY KEY,
    text TEXT NOT NULL,
    language TEXT NOT NULL,
    language_label TEXT NOT NULL,
    voice TEXT NOT NULL,
    voice_label TEXT NOT NULL,
    speed REAL NOT NULL DEFAULT 1.0,
    pitch INTEGER NOT NULL DEFAULT 0,
    engine TEXT NOT NULL,
    char_count INTEGER NOT NULL,
    word_count INTEGER NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    duration_seconds REAL,
    mime_type TEXT NOT NULL DEFAULT 'audio/mpeg',
    audio_filename TEXT NOT NULL,
    audio_blob BLOB,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_speech_history_created_at
    ON speech_history (created_at DESC);
"""


def _connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), timeout=15)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with _connect(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.commit()


def _serialize_row(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "text": row["text"],
        "language": row["language"],
        "languageLabel": row["language_label"],
        "voice": row["voice"],
        "voiceLabel": row["voice_label"],
        "speed": row["speed"],
        "pitch": row["pitch"],
        "engine": row["engine"],
        "charCount": row["char_count"],
        "wordCount": row["word_count"],
        "fileSizeBytes": row["file_size_bytes"],
        "durationSeconds": row["duration_seconds"],
        "mimeType": row["mime_type"],
        "audioUrl": f"/api/audio/{row['id']}",
        "downloadUrl": f"/api/audio/{row['id']}?download=1",
        "createdAt": row["created_at"],
    }


def save_entry(db_path: Path, record: dict[str, Any], audio_blob: bytes | None = None) -> dict[str, Any]:
    with _connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO speech_history (
                id, text, language, language_label, voice, voice_label,
                speed, pitch, engine, char_count, word_count,
                file_size_bytes, duration_seconds, mime_type,
                audio_filename, audio_blob, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"],
                record["text"],
                record["language"],
                record["language_label"],
                record["voice"],
                record["voice_label"],
                record["speed"],
                record["pitch"],
                record["engine"],
                record["char_count"],
                record["word_count"],
                record["file_size_bytes"],
                record.get("duration_seconds"),
                record.get("mime_type", "audio/mpeg"),
                record["audio_filename"],
                sqlite3.Binary(audio_blob) if audio_blob is not None else None,
                record["created_at"],
            ),
        )
        conn.commit()
    return {
        "id": record["id"],
        "text": record["text"],
        "language": record["language"],
        "languageLabel": record["language_label"],
        "voice": record["voice"],
        "voiceLabel": record["voice_label"],
        "speed": record["speed"],
        "pitch": record["pitch"],
        "engine": record["engine"],
        "charCount": record["char_count"],
        "wordCount": record["word_count"],
        "fileSizeBytes": record["file_size_bytes"],
        "durationSeconds": record.get("duration_seconds"),
        "mimeType": record.get("mime_type", "audio/mpeg"),
        "audioUrl": f"/api/audio/{record['id']}",
        "downloadUrl": f"/api/audio/{record['id']}?download=1",
        "createdAt": record["created_at"],
    }


def list_entries(db_path: Path, limit: int = 100) -> list[dict[str, Any]]:
    safe_limit = max(1, min(200, int(limit)))
    with _connect(db_path) as conn:
        rows = conn.execute(
            """
            SELECT id, text, language, language_label, voice, voice_label,
                   speed, pitch, engine, char_count, word_count,
                   file_size_bytes, duration_seconds, mime_type, created_at
            FROM speech_history
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (safe_limit,),
        ).fetchall()
    return [_serialize_row(row) for row in rows]


def get_entry(db_path: Path, entry_id: str, include_blob: bool = False) -> dict[str, Any] | None:
    cols = (
        "id, text, language, language_label, voice, voice_label, speed, pitch, "
        "engine, char_count, word_count, file_size_bytes, duration_seconds, "
        "mime_type, audio_filename, created_at"
    )
    if include_blob:
        cols += ", audio_blob"

    with _connect(db_path) as conn:
        row = conn.execute(
            f"SELECT {cols} FROM speech_history WHERE id = ?",
            (entry_id,),
        ).fetchone()
    if row is None:
        return None

    data = _serialize_row(row)
    data["audioFilename"] = row["audio_filename"]
    if include_blob:
        data["audioBlob"] = bytes(row["audio_blob"]) if row["audio_blob"] is not None else None
    return data


def delete_entry(db_path: Path, entry_id: str) -> bool:
    with _connect(db_path) as conn:
        cur = conn.execute("DELETE FROM speech_history WHERE id = ?", (entry_id,))
        conn.commit()
    return cur.rowcount > 0
