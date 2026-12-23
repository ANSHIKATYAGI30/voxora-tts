"""Unit tests for Voxora validation, path safety, and SQLite persistence."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from backend import database
from backend.errors import VoxoraError
from backend.validation import count_words, safe_audio_path, validate_entry_id, validate_tts_payload


class ValidationTests(unittest.TestCase):
    def test_count_words(self) -> None:
        self.assertEqual(count_words(""), 0)
        self.assertEqual(count_words("   "), 0)
        self.assertEqual(count_words("Hello Voxora studio"), 3)

    def test_valid_tts_payload(self) -> None:
        result = validate_tts_payload(
            {
                "text": "  Welcome to Voxora.  ",
                "language": "en-US",
                "voice": "en-US-AvaNeural",
                "speed": 1.25,
                "pitch": 2,
            },
            max_text_length=500,
        )
        self.assertEqual(result.text, "Welcome to Voxora.")
        self.assertEqual(result.word_count, 3)
        self.assertEqual(result.char_count, 18)
        self.assertEqual(result.speed, 1.25)
        self.assertEqual(result.pitch, 2)

    def test_rejects_empty_and_overlong_text(self) -> None:
        with self.assertRaises(VoxoraError) as ctx:
            validate_tts_payload(
                {"text": "   ", "language": "en-US", "voice": "en-US-AvaNeural"},
                max_text_length=100,
            )
        self.assertEqual(ctx.exception.code, "empty_text")

        with self.assertRaises(VoxoraError) as ctx2:
            validate_tts_payload(
                {"text": "a" * 101, "language": "en-US", "voice": "en-US-AvaNeural"},
                max_text_length=100,
            )
        self.assertEqual(ctx2.exception.code, "text_too_long")

    def test_rejects_out_of_range_speed_and_pitch(self) -> None:
        with self.assertRaises(VoxoraError):
            validate_tts_payload(
                {"text": "Hi", "language": "en-US", "voice": "en-US-AvaNeural", "speed": 3.0},
                max_text_length=100,
            )
        with self.assertRaises(VoxoraError):
            validate_tts_payload(
                {"text": "Hi", "language": "en-US", "voice": "en-US-AvaNeural", "pitch": 25},
                max_text_length=100,
            )

    def test_entry_id_and_path_traversal_blocked(self) -> None:
        valid_id = "a" * 32
        self.assertEqual(validate_entry_id(valid_id), valid_id)
        with tempfile.TemporaryDirectory() as tmp:
            audio_dir = Path(tmp)
            safe = safe_audio_path(audio_dir, valid_id)
            self.assertEqual(safe.parent, audio_dir.resolve())

            for bad in ["../secret", "abc", valid_id + ".mp3", "a/b"]:
                with self.assertRaises(VoxoraError):
                    safe_audio_path(audio_dir, bad)


class DatabaseTests(unittest.TestCase):
    def test_sqlite_crud_roundtrip(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "test.db"
            database.init_db(db_path)

            entry_id = "0123456789abcdef0123456789abcdef"
            saved = database.save_entry(
                db_path,
                {
                    "id": entry_id,
                    "text": "Testing SQLite storage.",
                    "language": "en-US",
                    "language_label": "English (US)",
                    "voice": "en-US-AvaNeural",
                    "voice_label": "Ava",
                    "speed": 1.0,
                    "pitch": 0,
                    "engine": "edge",
                    "char_count": 23,
                    "word_count": 3,
                    "file_size_bytes": 4,
                    "duration_seconds": 1.5,
                    "mime_type": "audio/mpeg",
                    "audio_filename": f"{entry_id}.mp3",
                    "created_at": "2026-12-23T12:00:00+00:00",
                },
                audio_blob=b"ID3\x04",
            )
            self.assertEqual(saved["id"], entry_id)

            listed = database.list_entries(db_path)
            self.assertEqual(len(listed), 1)
            self.assertEqual(listed[0]["voiceLabel"], "Ava")

            fetched = database.get_entry(db_path, entry_id, include_blob=True)
            self.assertIsNotNone(fetched)
            self.assertEqual(fetched["audioBlob"], b"ID3\x04")

            self.assertTrue(database.delete_entry(db_path, entry_id))
            self.assertFalse(database.delete_entry(db_path, entry_id))
            self.assertEqual(database.list_entries(db_path), [])


if __name__ == "__main__":
    unittest.main()
