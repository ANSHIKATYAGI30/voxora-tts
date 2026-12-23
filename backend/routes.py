"""Flask REST API routes for Voxora."""

from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone

from flask import Blueprint, Response, current_app, jsonify, request, send_file

from backend import database, tts_service
from backend.config import Config
from backend.errors import VoxoraError
from backend.validation import safe_audio_path, validate_entry_id, validate_tts_payload

api_bp = Blueprint("api", __name__, url_prefix="/api")


def _get_config() -> Config:
    return current_app.config["VOXORA_CONFIG"]


@api_bp.route("/health", methods=["GET"])
def health():
    config = _get_config()
    engine_info = tts_service.get_engine_capabilities(config)
    return jsonify(
        {
            "status": "ok",
            "maxTextLength": config.max_text_length,
            "engine": engine_info,
            "persistence": {
                "type": "sqlite",
                "ephemeral": config.is_serverless,
                "note": (
                    "Running on Vercel serverless: SQLite is stored in /tmp and may reset between cold starts."
                    if config.is_serverless
                    else "Stored locally in SQLite."
                ),
            },
        }
    )


@api_bp.route("/languages", methods=["GET"])
def get_languages():
    config = _get_config()
    return jsonify({"languages": tts_service.list_languages(config)})


@api_bp.route("/voices", methods=["GET"])
def get_voices():
    config = _get_config()
    language = request.args.get("language", "").strip() or None
    return jsonify({"voices": tts_service.list_voices(config, language)})


@api_bp.route("/tts", methods=["POST"])
def create_tts():
    config = _get_config()
    payload = request.get_json(silent=True)

    validated = validate_tts_payload(
        payload,
        max_text_length=config.max_text_length,
        min_speed=config.min_speed,
        max_speed=config.max_speed,
        min_pitch=config.min_pitch,
        max_pitch=config.max_pitch,
    )

    language_label, voice_label = tts_service.resolve_voice_metadata(
        config,
        validated.language,
        validated.voice,
    )

    entry_id = uuid.uuid4().hex
    output_path = safe_audio_path(config.audio_dir, entry_id)

    audio_bytes = tts_service.synthesize_mp3(
        config,
        text=validated.text,
        voice=validated.voice,
        speed=validated.speed,
        pitch=validated.pitch,
        output_mp3=output_path,
    )

    created_at = datetime.now(timezone.utc).isoformat()
    record = {
        "id": entry_id,
        "text": validated.text,
        "language": validated.language,
        "language_label": language_label,
        "voice": validated.voice,
        "voice_label": voice_label,
        "speed": validated.speed,
        "pitch": validated.pitch,
        "engine": config.tts_engine,
        "char_count": validated.char_count,
        "word_count": validated.word_count,
        "file_size_bytes": len(audio_bytes),
        "duration_seconds": None,
        "mime_type": "audio/mpeg",
        "audio_filename": output_path.name,
        "created_at": created_at,
    }

    saved = database.save_entry(
        config.db_path,
        record,
        audio_blob=audio_bytes if config.store_audio_in_db else None,
    )
    return jsonify({"entry": saved}), 201


@api_bp.route("/audio/<entry_id>", methods=["GET"])
def get_audio(entry_id: str):
    config = _get_config()
    clean_id = validate_entry_id(entry_id)
    entry = database.get_entry(config.db_path, clean_id, include_blob=True)
    if entry is None:
        raise VoxoraError("Audio recording was not found.", 404, "not_found")

    as_download = request.args.get("download", "") in {"1", "true", "yes"}
    safe_voice = "".join(ch for ch in entry["voiceLabel"] if ch.isalnum() or ch in "-_").lower() or "voice"
    download_name = f"voxora-{safe_voice}-{clean_id[:8]}.mp3"

    audio_path = safe_audio_path(config.audio_dir, clean_id)
    if audio_path.exists():
        return send_file(
            audio_path,
            mimetype="audio/mpeg",
            as_attachment=as_download,
            download_name=download_name,
            conditional=True,
        )

    blob = entry.get("audioBlob")
    if blob:
        resp = send_file(
            io.BytesIO(blob),
            mimetype="audio/mpeg",
            as_attachment=as_download,
            download_name=download_name,
        )
        resp.headers["Accept-Ranges"] = "bytes"
        return resp

    raise VoxoraError("The MP3 file for this recording is no longer available.", 404, "audio_missing")


@api_bp.route("/history", methods=["GET"])
def get_history():
    config = _get_config()
    try:
        limit = int(request.args.get("limit", "100"))
    except ValueError:
        limit = 100
    items = database.list_entries(config.db_path, limit=limit)
    return jsonify({"items": items})


@api_bp.route("/history/<entry_id>", methods=["DELETE"])
def delete_history_item(entry_id: str):
    config = _get_config()
    clean_id = validate_entry_id(entry_id)
    deleted = database.delete_entry(config.db_path, clean_id)
    if not deleted:
        raise VoxoraError("Speech recording was not found.", 404, "not_found")

    audio_path = safe_audio_path(config.audio_dir, clean_id)
    if audio_path.exists():
        audio_path.unlink(missing_ok=True)

    return Response(status=204)
