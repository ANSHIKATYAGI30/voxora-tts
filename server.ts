/**
 * Local preview server adapter for AI Studio (port 3000).
 *
 * Production Vercel deployments use the Python Flask backend at `api/index.py`
 * configured in `vercel.json`. This lightweight adapter mirrors the exact same
 * 7 REST endpoints, SQLite schema (`node:sqlite`), validation rules, and neural
 * MP3 generation (`node-edge-tts`) so the app runs end-to-end in preview.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import { EdgeTTS } from 'node-edge-tts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const MAX_TEXT_LENGTH = Math.max(
  50,
  Math.min(10000, Number.parseInt(process.env.MAX_TEXT_LENGTH || '2500', 10) || 2500),
);
const DB_PATH = path.resolve(__dirname, process.env.SQLITE_DB_PATH || 'data/voxora.db');
const AUDIO_DIR = path.resolve(__dirname, process.env.AUDIO_OUTPUT_DIR || 'data/audio');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(AUDIO_DIR, { recursive: true });

// Same SQLite schema as backend/database.py
const db = new DatabaseSync(DB_PATH);
db.exec(`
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
`);

const LANGUAGES = [
  { code: 'en-US', name: 'English (US)', nativeName: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)', nativeName: 'English (UK)' },
  { code: 'en-IN', name: 'English (India)', nativeName: 'English (India)' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'es-ES', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr-FR', name: 'French', nativeName: 'Français' },
  { code: 'de-DE', name: 'German', nativeName: 'Deutsch' },
  { code: 'it-IT', name: 'Italian', nativeName: 'Italiano' },
  { code: 'pt-BR', name: 'Portuguese (Brazil)', nativeName: 'Português (Brasil)' },
  { code: 'ja-JP', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko-KR', name: 'Korean', nativeName: '한국어' },
  { code: 'zh-CN', name: 'Chinese (Mandarin)', nativeName: '中文 (简体)' },
];

const LANGUAGE_MAP = new Map(LANGUAGES.map((l) => [l.code, l.name]));

const VOICES = [
  { id: 'en-US-AvaNeural', name: 'Ava', language: 'en-US', gender: 'Female', style: 'Warm & natural' },
  { id: 'en-US-AndrewNeural', name: 'Andrew', language: 'en-US', gender: 'Male', style: 'Clear & steady' },
  { id: 'en-US-EmmaNeural', name: 'Emma', language: 'en-US', gender: 'Female', style: 'Bright & friendly' },
  { id: 'en-US-AriaNeural', name: 'Aria', language: 'en-US', gender: 'Female', style: 'Expressive studio' },
  { id: 'en-GB-HollieNeural', name: 'Hollie', language: 'en-GB', gender: 'Female', style: 'Calm British' },
  { id: 'en-GB-OliverNeural', name: 'Oliver', language: 'en-GB', gender: 'Male', style: 'Crisp narration' },
  { id: 'en-IN-NeerjaExpressiveNeural', name: 'Neerja', language: 'en-IN', gender: 'Female', style: 'Expressive Indian English' },
  { id: 'en-IN-PrabhatNeural', name: 'Prabhat', language: 'en-IN', gender: 'Male', style: 'Balanced & clear' },
  { id: 'hi-IN-SwaraNeural', name: 'Swara', language: 'hi-IN', gender: 'Female', style: 'Soft & natural' },
  { id: 'hi-IN-MadhurNeural', name: 'Madhur', language: 'hi-IN', gender: 'Male', style: 'Warm narration' },
  { id: 'es-ES-ElviraNeural', name: 'Elvira', language: 'es-ES', gender: 'Female', style: 'Clear & lyrical' },
  { id: 'es-ES-AlvaroNeural', name: 'Alvaro', language: 'es-ES', gender: 'Male', style: 'Steady conversational' },
  { id: 'fr-FR-YvetteNeural', name: 'Yvette', language: 'fr-FR', gender: 'Female', style: 'Gentle French' },
  { id: 'fr-FR-YvesNeural', name: 'Yves', language: 'fr-FR', gender: 'Male', style: 'Editorial tone' },
  { id: 'de-DE-TanjaNeural', name: 'Tanja', language: 'de-DE', gender: 'Female', style: 'Clear German' },
  { id: 'de-DE-ChristophNeural', name: 'Christoph', language: 'de-DE', gender: 'Male', style: 'Grounded narration' },
  { id: 'it-IT-IsabellaNeural', name: 'Isabella', language: 'it-IT', gender: 'Female', style: 'Warm Italian' },
  { id: 'it-IT-DiegoNeural', name: 'Diego', language: 'it-IT', gender: 'Male', style: 'Friendly tone' },
  { id: 'pt-BR-FranciscaNeural', name: 'Francisca', language: 'pt-BR', gender: 'Female', style: 'Natural Brazilian' },
  { id: 'pt-BR-AntonioNeural', name: 'Antonio', language: 'pt-BR', gender: 'Male', style: 'Conversational' },
  { id: 'ja-JP-NanamiNeural', name: 'Nanami', language: 'ja-JP', gender: 'Female', style: 'Clear Japanese' },
  { id: 'ja-JP-KeitaNeural', name: 'Keita', language: 'ja-JP', gender: 'Male', style: 'Calm narration' },
  { id: 'ko-KR-SunHiNeural', name: 'SunHi', language: 'ko-KR', gender: 'Female', style: 'Smooth Korean' },
  { id: 'ko-KR-InJoonNeural', name: 'InJoon', language: 'ko-KR', gender: 'Male', style: 'Warm tone' },
  { id: 'zh-CN-XiaoxiaoNeural', name: 'Xiaoxiao', language: 'zh-CN', gender: 'Female', style: 'Expressive Mandarin' },
  { id: 'zh-CN-YunjianNeural', name: 'Yunjian', language: 'zh-CN', gender: 'Male', style: 'Clear storytelling' },
];

const UUID_REGEX = /^[0-9a-f]{32}$/;

function safeAudioPath(entryId: string): string {
  if (!UUID_REGEX.test(entryId)) {
    throw new Error('INVALID_ID');
  }
  const resolved = path.resolve(AUDIO_DIR, `${entryId}.mp3`);
  if (!resolved.startsWith(AUDIO_DIR + path.sep)) {
    throw new Error('INVALID_PATH');
  }
  return resolved;
}

function serializeRow(row: Record<string, unknown>) {
  const id = String(row.id);
  return {
    id,
    text: String(row.text),
    language: String(row.language),
    languageLabel: String(row.language_label),
    voice: String(row.voice),
    voiceLabel: String(row.voice_label),
    speed: Number(row.speed),
    pitch: Number(row.pitch),
    engine: String(row.engine),
    charCount: Number(row.char_count),
    wordCount: Number(row.word_count),
    fileSizeBytes: Number(row.file_size_bytes),
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    mimeType: String(row.mime_type || 'audio/mpeg'),
    audioUrl: `/api/audio/${id}`,
    downloadUrl: `/api/audio/${id}?download=1`,
    createdAt: String(row.created_at),
  };
}

function formatEdgeRate(speed: number): string {
  const pct = Math.round((speed - 1) * 100);
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

function formatEdgePitch(pitch: number): string {
  const hz = Math.round(pitch * 2.5);
  return hz >= 0 ? `+${hz}Hz` : `${hz}Hz`;
}

function estimateMp3DurationSeconds(byteLength: number): number {
  // node-edge-tts generates 48 kbps CBR MP3 (6000 bytes/sec).
  return Math.max(0.1, Number((byteLength / 6000).toFixed(2)));
}

const app = express();
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    maxTextLength: MAX_TEXT_LENGTH,
    engine: {
      engine: 'edge',
      label: 'Edge Neural TTS (native MP3)',
      available: true,
      supportsSpeed: true,
      supportsPitch: true,
      outputFormat: 'mp3',
      modelsLoaded: VOICES.length,
    },
    persistence: {
      type: 'sqlite',
      ephemeral: false,
      note: 'Stored locally in SQLite.',
    },
  });
});

app.get('/api/languages', (_req: Request, res: Response) => {
  res.json({ languages: LANGUAGES });
});

app.get('/api/voices', (req: Request, res: Response) => {
  const language = typeof req.query.language === 'string' ? req.query.language.trim() : '';
  const filtered = language
    ? VOICES.filter((v) => v.language.toLowerCase() === language.toLowerCase())
    : VOICES;
  res.json({ voices: filtered });
});

app.post('/api/tts', async (req: Request, res: Response) => {
  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Request body must be a JSON object.', code: 'invalid_payload' });
    return;
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    res.status(400).json({ error: 'Please enter some text to convert to speech.', code: 'empty_text' });
    return;
  }
  if (rawText.length > MAX_TEXT_LENGTH) {
    res.status(400).json({
      error: `Text exceeds the maximum length of ${MAX_TEXT_LENGTH} characters.`,
      code: 'text_too_long',
      details: { max_length: MAX_TEXT_LENGTH, actual_length: rawText.length },
    });
    return;
  }

  const language = typeof body.language === 'string' ? body.language.trim() : 'en-US';
  const voiceId = typeof body.voice === 'string' ? body.voice.trim() : '';
  const voiceMeta = VOICES.find((v) => v.id === voiceId);
  if (!voiceMeta) {
    res.status(400).json({ error: 'The selected voice is not available on this server.', code: 'unsupported_voice' });
    return;
  }
  if (voiceMeta.language.toLowerCase() !== language.toLowerCase()) {
    res.status(400).json({
      error: 'The selected voice does not match the selected language.',
      code: 'voice_language_mismatch',
    });
    return;
  }

  const speedNum = Number(body.speed ?? 1.0);
  if (!Number.isFinite(speedNum) || speedNum < 0.5 || speedNum > 2.0) {
    res.status(400).json({ error: 'Speaking speed must be between 0.5x and 2.0x.', code: 'speed_out_of_range' });
    return;
  }

  const pitchNum = Math.round(Number(body.pitch ?? 0));
  if (!Number.isFinite(pitchNum) || pitchNum < -12 || pitchNum > 12) {
    res.status(400).json({ error: 'Pitch adjustment must be between -12 and +12.', code: 'pitch_out_of_range' });
    return;
  }

  const speed = Math.round(speedNum * 100) / 100;
  const wordCount = rawText.split(/\s+/).filter(Boolean).length;
  const charCount = rawText.length;
  const entryId = crypto.randomBytes(16).toString('hex');
  const outputPath = safeAudioPath(entryId);

  try {
    const tts = new EdgeTTS({
      voice: voiceMeta.id,
      lang: voiceMeta.language,
      outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
      rate: formatEdgeRate(speed),
      pitch: formatEdgePitch(pitchNum),
      timeout: 25000,
    });
    await tts.ttsPromise(rawText, outputPath);

    const audioBuffer = fs.readFileSync(outputPath);
    if (!audioBuffer.length) {
      fs.rmSync(outputPath, { force: true });
      res.status(502).json({ error: 'Generated audio file was empty. Please try again.', code: 'empty_audio' });
      return;
    }

    const durationSeconds = estimateMp3DurationSeconds(audioBuffer.length);
    const createdAt = new Date().toISOString();
    const languageLabel = LANGUAGE_MAP.get(voiceMeta.language) || voiceMeta.language;

    db.prepare(`
      INSERT INTO speech_history (
        id, text, language, language_label, voice, voice_label,
        speed, pitch, engine, char_count, word_count,
        file_size_bytes, duration_seconds, mime_type,
        audio_filename, audio_blob, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entryId,
      rawText,
      voiceMeta.language,
      languageLabel,
      voiceMeta.id,
      voiceMeta.name,
      speed,
      pitchNum,
      'edge',
      charCount,
      wordCount,
      audioBuffer.length,
      durationSeconds,
      'audio/mpeg',
      `${entryId}.mp3`,
      audioBuffer,
      createdAt,
    );

    res.status(201).json({
      entry: serializeRow({
        id: entryId,
        text: rawText,
        language: voiceMeta.language,
        language_label: languageLabel,
        voice: voiceMeta.id,
        voice_label: voiceMeta.name,
        speed,
        pitch: pitchNum,
        engine: 'edge',
        char_count: charCount,
        word_count: wordCount,
        file_size_bytes: audioBuffer.length,
        duration_seconds: durationSeconds,
        mime_type: 'audio/mpeg',
        created_at: createdAt,
      }),
    });
  } catch (err) {
    fs.rmSync(outputPath, { force: true });
    console.error('TTS generation error:', err);
    res.status(502).json({
      error: 'Speech synthesis failed while contacting the neural TTS service. Please try again shortly.',
      code: 'synthesis_failed',
    });
  }
});

app.get('/api/audio/:id', (req: Request, res: Response) => {
  const entryId = req.params.id;
  if (!UUID_REGEX.test(entryId)) {
    res.status(400).json({ error: 'Invalid speech record identifier.', code: 'invalid_id' });
    return;
  }

  const row = db
    .prepare('SELECT id, voice_label, mime_type, audio_blob FROM speech_history WHERE id = ?')
    .get(entryId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Audio recording was not found.', code: 'not_found' });
    return;
  }

  const safeVoice =
    String(row.voice_label || 'voice')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .toLowerCase() || 'voice';
  const filename = `voxora-${safeVoice}-${entryId.slice(0, 8)}.mp3`;
  const asDownload = req.query.download === '1' || req.query.download === 'true';

  let buffer: Buffer | null = null;
  const audioPath = safeAudioPath(entryId);
  if (fs.existsSync(audioPath)) {
    buffer = fs.readFileSync(audioPath);
  } else if (row.audio_blob instanceof Uint8Array) {
    buffer = Buffer.from(row.audio_blob);
  }

  if (!buffer || buffer.length === 0) {
    res.status(404).json({ error: 'The MP3 file for this recording is no longer available.', code: 'audio_missing' });
    return;
  }

  const totalLength = buffer.length;
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (asDownload) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader && !asDownload) {
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Number.parseInt(match[2], 10) : totalLength - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < totalLength) {
        const clampedEnd = Math.min(end, totalLength - 1);
        const chunk = buffer.subarray(start, clampedEnd + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${clampedEnd}/${totalLength}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.end(chunk);
        return;
      }
      res.status(416).setHeader('Content-Range', `bytes */${totalLength}`).end();
      return;
    }
  }

  res.setHeader('Content-Length', String(totalLength));
  res.end(buffer);
});

app.get('/api/history', (req: Request, res: Response) => {
  const rawLimit = Number.parseInt(String(req.query.limit || '100'), 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, rawLimit)) : 100;
  const rows = db
    .prepare(`
      SELECT id, text, language, language_label, voice, voice_label,
             speed, pitch, engine, char_count, word_count,
             file_size_bytes, duration_seconds, mime_type, created_at
      FROM speech_history
      ORDER BY created_at DESC
      LIMIT ?
    `)
    .all(limit) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(serializeRow) });
});

app.delete('/api/history/:id', (req: Request, res: Response) => {
  const entryId = req.params.id;
  if (!UUID_REGEX.test(entryId)) {
    res.status(400).json({ error: 'Invalid speech record identifier.', code: 'invalid_id' });
    return;
  }

  const result = db.prepare('DELETE FROM speech_history WHERE id = ?').run(entryId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Speech recording was not found.', code: 'not_found' });
    return;
  }

  const audioPath = safeAudioPath(entryId);
  if (fs.existsSync(audioPath)) {
    fs.rmSync(audioPath, { force: true });
  }
  res.status(204).end();
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'not_found' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'An unexpected server error occurred. Please try again.',
    code: 'internal_error',
  });
});

async function start() {
  if (!IS_PRODUCTION) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Voxora studio listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Voxora server:', err);
  process.exit(1);
});
