"""Text-to-Speech engine abstraction for Voxora.

Default engine ("edge"):
  Uses `edge-tts` (>=7.3.0) — free, zero API keys, no Google Cloud billing,
  small footprint compatible with Vercel serverless functions, native MP3 output,
  and full support for speaking speed and pitch controls across 100+ languages.

Optional local engine ("piper"):
  Runs a locally installed Piper binary + `.onnx` voice model and converts the
  generated WAV audio to MP3 via `ffmpeg` (`libmp3lame`). Intended for local or
  self-hosted environments because Piper models (~60-115 MB each) and native
  binaries exceed Vercel's 250 MB serverless bundle limit.
"""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from backend.config import Config
from backend.errors import VoxoraError

CURATED_LANGUAGES: list[dict[str, str]] = [
    {"code": "en-US", "name": "English (US)", "nativeName": "English (US)"},
    {"code": "en-GB", "name": "English (UK)", "nativeName": "English (UK)"},
    {"code": "en-IN", "name": "English (India)", "nativeName": "English (India)"},
    {"code": "hi-IN", "name": "Hindi", "nativeName": "हिन्दी"},
    {"code": "es-ES", "name": "Spanish", "nativeName": "Español"},
    {"code": "fr-FR", "name": "French", "nativeName": "Français"},
    {"code": "de-DE", "name": "German", "nativeName": "Deutsch"},
    {"code": "it-IT", "name": "Italian", "nativeName": "Italiano"},
    {"code": "pt-BR", "name": "Portuguese (Brazil)", "nativeName": "Português (Brasil)"},
    {"code": "ja-JP", "name": "Japanese", "nativeName": "日本語"},
    {"code": "ko-KR", "name": "Korean", "nativeName": "한국어"},
    {"code": "zh-CN", "name": "Chinese (Mandarin)", "nativeName": "中文 (简体)"},
]

LANGUAGE_MAP: dict[str, str] = {item["code"]: item["name"] for item in CURATED_LANGUAGES}

CURATED_VOICES: list[dict[str, Any]] = [
    {"id": "en-US-AvaNeural", "name": "Ava", "language": "en-US", "gender": "Female", "style": "Warm & natural"},
    {"id": "en-US-AndrewNeural", "name": "Andrew", "language": "en-US", "gender": "Male", "style": "Clear & steady"},
    {"id": "en-US-EmmaNeural", "name": "Emma", "language": "en-US", "gender": "Female", "style": "Bright & friendly"},
    {"id": "en-US-AriaNeural", "name": "Aria", "language": "en-US", "gender": "Female", "style": "Expressive studio"},
    {"id": "en-GB-HollieNeural", "name": "Hollie", "language": "en-GB", "gender": "Female", "style": "Calm British"},
    {"id": "en-GB-OliverNeural", "name": "Oliver", "language": "en-GB", "gender": "Male", "style": "Crisp narration"},
    {"id": "en-IN-NeerjaExpressiveNeural", "name": "Neerja", "language": "en-IN", "gender": "Female", "style": "Expressive Indian English"},
    {"id": "en-IN-PrabhatNeural", "name": "Prabhat", "language": "en-IN", "gender": "Male", "style": "Balanced & clear"},
    {"id": "hi-IN-SwaraNeural", "name": "Swara", "language": "hi-IN", "gender": "Female", "style": "Soft & natural"},
    {"id": "hi-IN-MadhurNeural", "name": "Madhur", "language": "hi-IN", "gender": "Male", "style": "Warm narration"},
    {"id": "es-ES-ElviraNeural", "name": "Elvira", "language": "es-ES", "gender": "Female", "style": "Clear & lyrical"},
    {"id": "es-ES-AlvaroNeural", "name": "Alvaro", "language": "es-ES", "gender": "Male", "style": "Steady conversational"},
    {"id": "fr-FR-YvetteNeural", "name": "Yvette", "language": "fr-FR", "gender": "Female", "style": "Gentle French"},
    {"id": "fr-FR-YvesNeural", "name": "Yves", "language": "fr-FR", "gender": "Male", "style": "Editorial tone"},
    {"id": "de-DE-TanjaNeural", "name": "Tanja", "language": "de-DE", "gender": "Female", "style": "Clear German"},
    {"id": "de-DE-ChristophNeural", "name": "Christoph", "language": "de-DE", "gender": "Male", "style": "Grounded narration"},
    {"id": "it-IT-IsabellaNeural", "name": "Isabella", "language": "it-IT", "gender": "Female", "style": "Warm Italian"},
    {"id": "it-IT-DiegoNeural", "name": "Diego", "language": "it-IT", "gender": "Male", "style": "Friendly tone"},
    {"id": "pt-BR-FranciscaNeural", "name": "Francisca", "language": "pt-BR", "gender": "Female", "style": "Natural Brazilian"},
    {"id": "pt-BR-AntonioNeural", "name": "Antonio", "language": "pt-BR", "gender": "Male", "style": "Conversational"},
    {"id": "ja-JP-NanamiNeural", "name": "Nanami", "language": "ja-JP", "gender": "Female", "style": "Clear Japanese"},
    {"id": "ja-JP-KeitaNeural", "name": "Keita", "language": "ja-JP", "gender": "Male", "style": "Calm narration"},
    {"id": "ko-KR-SunHiNeural", "name": "SunHi", "language": "ko-KR", "gender": "Female", "style": "Smooth Korean"},
    {"id": "ko-KR-InJoonNeural", "name": "InJoon", "language": "ko-KR", "gender": "Male", "style": "Warm tone"},
    {"id": "zh-CN-XiaoxiaoNeural", "name": "Xiaoxiao", "language": "zh-CN", "gender": "Female", "style": "Expressive Mandarin"},
    {"id": "zh-CN-YunjianNeural", "name": "Yunjian", "language": "zh-CN", "gender": "Male", "style": "Clear storytelling"},
]


def _format_edge_rate(speed: float) -> str:
    pct = int(round((speed - 1.0) * 100))
    return f"+{pct}%" if pct >= 0 else f"{pct}%"


def _format_edge_pitch(pitch: int) -> str:
    hz = int(round(pitch * 2.5))
    return f"+{hz}Hz" if hz >= 0 else f"{hz}Hz"


def _discover_piper_models(models_dir: Path) -> list[dict[str, Any]]:
    if not models_dir.exists() or not models_dir.is_dir():
        return []
    found: list[dict[str, Any]] = []
    for model_file in sorted(models_dir.glob("*.onnx")):
        config_file = model_file.with_suffix(".onnx.json")
        if not config_file.exists():
            continue
        stem = model_file.stem
        parts = stem.split("-")
        lang_code = parts[0].replace("_", "-") if parts else "en-US"
        voice_name = parts[1].capitalize() if len(parts) > 1 else stem
        found.append(
            {
                "id": stem,
                "name": voice_name,
                "language": lang_code,
                "gender": "Neutral",
                "style": "Local Piper ONNX",
            }
        )
    return found


def list_languages(config: Config) -> list[dict[str, str]]:
    if config.tts_engine == "piper":
        models = _discover_piper_models(config.piper_models_dir)
        codes = sorted({m["language"] for m in models})
        return [
            {
                "code": code,
                "name": LANGUAGE_MAP.get(code, code),
                "nativeName": LANGUAGE_MAP.get(code, code),
            }
            for code in codes
        ]
    return list(CURATED_LANGUAGES)


def list_voices(config: Config, language: str | None = None) -> list[dict[str, Any]]:
    voices = (
        _discover_piper_models(config.piper_models_dir)
        if config.tts_engine == "piper"
        else list(CURATED_VOICES)
    )
    if language:
        return [v for v in voices if v["language"].lower() == language.lower()]
    return voices


def resolve_voice_metadata(config: Config, language: str, voice_id: str) -> tuple[str, str]:
    voices = list_voices(config)
    for voice in voices:
        if voice["id"] == voice_id:
            if voice["language"].lower() != language.lower():
                raise VoxoraError(
                    "The selected voice does not match the selected language.",
                    400,
                    "voice_language_mismatch",
                )
            return LANGUAGE_MAP.get(voice["language"], voice["language"]), voice["name"]
    raise VoxoraError(
        "The selected voice is not available on this server.",
        400,
        "unsupported_voice",
    )


def get_engine_capabilities(config: Config) -> dict[str, Any]:
    if config.tts_engine == "piper":
        piper_ok = shutil.which(config.piper_bin) is not None
        ffmpeg_ok = shutil.which(config.ffmpeg_bin) is not None
        models_count = len(_discover_piper_models(config.piper_models_dir))
        return {
            "engine": "piper",
            "label": "Piper TTS (local ONNX + ffmpeg MP3)",
            "available": piper_ok and ffmpeg_ok and models_count > 0,
            "supportsSpeed": True,
            "supportsPitch": False,
            "outputFormat": "mp3",
            "modelsLoaded": models_count,
            "ffmpegAvailable": ffmpeg_ok,
        }

    try:
        import edge_tts  # noqa: F401

        edge_ok = True
    except ImportError:
        edge_ok = False

    return {
        "engine": "edge",
        "label": "Edge Neural TTS (native MP3)",
        "available": edge_ok,
        "supportsSpeed": True,
        "supportsPitch": True,
        "outputFormat": "mp3",
        "modelsLoaded": len(CURATED_VOICES),
        "ffmpegAvailable": shutil.which(config.ffmpeg_bin) is not None,
    }


def _synthesize_edge(text: str, voice: str, speed: float, pitch: int, output_mp3: Path) -> None:
    try:
        import edge_tts
    except ImportError as exc:
        raise VoxoraError(
            "The edge-tts package is not installed on the backend. Run `pip install -r requirements.txt`.",
            503,
            "engine_unavailable",
        ) from exc

    rate_str = _format_edge_rate(speed)
    pitch_str = _format_edge_pitch(pitch)

    async def _run() -> None:
        communicator = edge_tts.Communicate(
            text=text,
            voice=voice,
            rate=rate_str,
            pitch=pitch_str,
        )
        await communicator.save(str(output_mp3))

    try:
        asyncio.run(_run())
    except Exception as exc:
        raise VoxoraError(
            "Speech synthesis failed while contacting the neural TTS service. Please try again shortly.",
            502,
            "synthesis_failed",
        ) from exc


def _synthesize_piper_mp3(
    config: Config,
    text: str,
    voice: str,
    speed: float,
    output_mp3: Path,
) -> None:
    piper_exe = shutil.which(config.piper_bin)
    if not piper_exe:
        raise VoxoraError(
            "Piper binary was not found. Install Piper locally or switch TTS_ENGINE=edge.",
            503,
            "piper_missing",
        )
    ffmpeg_exe = shutil.which(config.ffmpeg_bin)
    if not ffmpeg_exe:
        raise VoxoraError(
            "ffmpeg is required to convert Piper WAV output to MP3, but it was not found.",
            503,
            "ffmpeg_missing",
        )

    models_base = config.piper_models_dir.resolve()
    model_path = (models_base / f"{voice}.onnx").resolve()
    if not str(model_path).startswith(str(models_base) + os.sep) or not model_path.exists():
        raise VoxoraError(
            f"Piper voice model '{voice}.onnx' was not found in {models_base.name}.",
            404,
            "model_missing",
        )

    # Piper length_scale is inverse speed: >1 is slower, <1 is faster.
    length_scale = max(0.5, min(2.0, 1.0 / max(0.5, speed)))

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as wav_tmp:
        wav_path = Path(wav_tmp.name)

    try:
        piper_proc = subprocess.run(
            [
                piper_exe,
                "--model",
                str(model_path),
                "--length_scale",
                f"{length_scale:.2f}",
                "--output_file",
                str(wav_path),
            ],
            input=text.encode("utf-8"),
            capture_output=True,
            timeout=45,
            shell=False,
            check=False,
        )
        if piper_proc.returncode != 0 or not wav_path.exists() or wav_path.stat().st_size == 0:
            raise VoxoraError(
                "Piper failed to synthesize WAV audio for the provided text.",
                500,
                "piper_failed",
            )

        ff_proc = subprocess.run(
            [
                ffmpeg_exe,
                "-y",
                "-i",
                str(wav_path),
                "-codec:a",
                "libmp3lame",
                "-qscale:a",
                "4",
                str(output_mp3),
            ],
            capture_output=True,
            timeout=30,
            shell=False,
            check=False,
        )
        if ff_proc.returncode != 0 or not output_mp3.exists() or output_mp3.stat().st_size == 0:
            raise VoxoraError(
                "WAV-to-MP3 conversion failed via ffmpeg.",
                500,
                "conversion_failed",
            )
    except subprocess.TimeoutExpired as exc:
        raise VoxoraError(
            "Audio generation timed out. Try a shorter passage.",
            504,
            "synthesis_timeout",
        ) from exc
    finally:
        if wav_path.exists():
            wav_path.unlink(missing_ok=True)


def synthesize_mp3(
    config: Config,
    *,
    text: str,
    voice: str,
    speed: float,
    pitch: int,
    output_mp3: Path,
) -> bytes:
    """Generate a real MP3 file at output_mp3 and return its raw bytes."""
    output_mp3.parent.mkdir(parents=True, exist_ok=True)

    if config.tts_engine == "piper":
        _synthesize_piper_mp3(config, text, voice, speed, output_mp3)
    else:
        _synthesize_edge(text, voice, speed, pitch, output_mp3)

    if not output_mp3.exists() or output_mp3.stat().st_size == 0:
        raise VoxoraError(
            "Generated audio file was empty. Please try again.",
            502,
            "empty_audio",
        )

    return output_mp3.read_bytes()
