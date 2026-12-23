# Voxora — Text-to-Speech Studio

Voxora is a modern web-based Text-to-Speech studio featuring neural multi-language voices, adjustable speaking speed and pitch, a real-time sound-wave visualizer, MP3 playback and downloads, and SQLite-backed speech history.

## Project Structure

```text
voxora/
├── api/
│   └── index.py               # Vercel serverless entrypoint (Flask)
├── backend/
│   ├── __init__.py
│   ├── app.py                 # Flask app factory, CORS, DB init
│   ├── config.py              # Environment config & Vercel /tmp safeguards
│   ├── database.py            # Parameterized SQLite persistence
│   ├── errors.py              # Structured JSON error handling
│   ├── routes.py              # REST API blueprint (/api/*)
│   ├── tts_service.py         # Pluggable TTS engine (edge-tts & optional local Piper)
│   └── validation.py          # Input validation & path-confinement helpers
├── src/
│   ├── api/
│   │   └── voxoraApi.js       # Fetch API client
│   ├── components/
│   │   ├── AudioPlayer.jsx    # Web Audio waveform visualizer, seek, volume, download
│   │   ├── ComposerCard.jsx   # Script editor, word/char counters, samples
│   │   ├── Footer.jsx
│   │   ├── Header.jsx
│   │   ├── HistoryList.jsx    # Searchable history with replay, download, delete
│   │   ├── VoiceControls.jsx  # Language, voice, speed & pitch controls
│   │   └── VoicesBrowser.jsx  # Browse & load neural voices into the studio
│   ├── styles/
│   │   └── theme.css          # Soft lavender, lilac, pale pink, ivory & peach palette
│   ├── utils/
│   │   └── format.js          # Counts, duration, file size & filename helpers
│   ├── App.jsx
│   ├── index.css
│   └── main.tsx
├── tests/
│   └── test_backend.py        # Python unit tests (validation, path safety, SQLite)
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── requirements.txt
├── server.ts                  # Preview adapter for Node-only AI Studio environment
├── tsconfig.json
├── vercel.json                # Vercel Python serverless + Vite static build config
└── README.md
```

## Text-to-Speech Engine & Vercel Compatibility

No Google Cloud billing account, API keys, or paid subscriptions are required.

### Why Piper TTS is optional (local only) instead of the Vercel default

Piper TTS produces high-quality offline speech, **but bundling it reliably in Vercel Serverless Functions is not viable**:

- Piper requires a native runtime binary plus `espeak-ng` data (~20–40 MB) and separate `.onnx` voice models (~60–115 MB per voice).
- Vercel Python serverless functions enforce a **250 MB unzipped deployment limit** (and do not include `ffmpeg` by default for WAV-to-MP3 conversion).

### Chosen Vercel-compatible engine: `edge-tts` (default)

- `TTS_ENGINE=edge` uses `edge-tts>=7.3.0` on the Flask backend.
- Outputs **native 24 kHz MP3 audio** (no WAV-to-MP3 conversion step needed).
- Supports **adjustable speaking speed and pitch** across 12 curated languages and 26 neural voices.
- Tiny Python dependency footprint that fits comfortably within Vercel's serverless limits.
- *Trade-off:* `edge-tts` connects to Microsoft Edge's public Read Aloud endpoint (unofficial; no SLA for commercial workloads).

### Optional Local Piper Setup (`TTS_ENGINE=piper`)

If you run Voxora locally with downloaded Piper models and `ffmpeg`:

1. Install `piper-tts` and `ffmpeg` locally.
2. Place matching `<voice>.onnx` and `<voice>.onnx.json` files in `models/piper/`.
3. Set `TTS_ENGINE=piper` in your `.env` file.
4. Voxora executes Piper safely (`shell=False`) and converts the generated WAV to MP3 via `ffmpeg -codec:a libmp3lame`. Note that Piper supports speaking speed (`--length_scale`), while pitch stays natural.

## REST API Endpoints

- `GET /api/health` — Backend readiness, active TTS engine capabilities, max text length, and SQLite persistence note.
- `GET /api/languages` — Supported languages.
- `GET /api/voices?language=<code>` — Supported voices (optionally filtered by language).
- `POST /api/tts` — Synthesizes real MP3 audio and stores the record in SQLite.
- `GET /api/audio/<id>` — Streams MP3 audio (supports `?download=1` for attachment download and HTTP `Range` seeking).
- `GET /api/history` — Lists saved speech history entries.
- `DELETE /api/history/<id>` — Removes the SQLite record and cached MP3 file.

## SQLite Persistence Note

- **Local development:** SQLite writes to `data/voxora.db` (and audio cache to `data/audio/`), persisting across restarts.
- **Vercel serverless production:** Vercel's deployment filesystem is read-only outside `/tmp`, and `/tmp` is **ephemeral** between cold starts. `backend/config.py` automatically falls back to `/tmp/voxora.db` and `/tmp/voxora_audio/` when running on Vercel. For permanent cloud history across serverless invocations, swap `backend/database.py` to a hosted database (such as Turso/LibSQL or Postgres).

## Local Setup (Flask + Vite)

```bash
# 1. Create a virtual environment and install Python dependencies
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Install frontend dependencies
npm install

# 3. Copy environment defaults
cp .env.example .env

# 4. Run Flask backend (terminal 1)
python -m backend.app

# 5. Build or run Vite frontend (terminal 2)
npm run build
```

## Running Tests

```bash
python3 -m unittest discover -s tests -v
```

## Note on Preview Environment

This AI Studio container runs Node.js (`tsx server.ts`) on port 3000 because `pip`/`flask` are not preinstalled in the sandbox. `server.ts` acts strictly as a local preview adapter implementing the **same 7 REST endpoints**, SQLite schema (`node:sqlite`), and neural MP3 synthesis (`node-edge-tts`). Vercel deployments configured via `vercel.json` route `/api/*` directly to the Python Flask app at `api/index.py` and serve the compiled Vite frontend from `dist/`.
