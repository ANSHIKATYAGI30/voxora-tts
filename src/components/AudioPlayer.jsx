import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { voxoraApi } from '../api/voxoraApi';
import {
  buildDownloadFilename,
  formatDuration,
  formatFileSize,
  formatPitchLabel,
  truncateSnippet,
} from '../utils/format';

export default function AudioPlayer({ entry, autoPlayToken }) {
  const audioRef = useRef(null);
  const canvasRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const rafRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [mediaError, setMediaError] = useState('');

  const audioUrl = entry ? voxoraApi.getAudioUrl(entry) : '';
  const downloadUrl = entry ? voxoraApi.getDownloadUrl(entry) : '';

  useEffect(() => {
    setMediaError('');
    setCurrentTime(0);
    setDuration(entry?.durationSeconds || 0);
    setIsPlaying(false);
  }, [entry?.id, entry?.durationSeconds]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  useEffect(() => {
    if (!entry || !autoPlayToken || !audioRef.current) return;
    const audio = audioRef.current;
    audio.load();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Browser autoplay policy may wait for direct user interaction.
        setIsPlaying(false);
      });
    }
  }, [entry?.id, autoPlayToken]);

  const ensureAnalyser = () => {
    const audio = audioRef.current;
    if (!audio || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (!sourceNodeRef.current) {
      try {
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.82;
        const source = ctx.createMediaElementSource(audio);
        source.connect(analyser);
        analyser.connect(ctx.destination);
        sourceNodeRef.current = source;
        analyserRef.current = analyser;
      } catch {
        return null;
      }
    }
    return analyserRef.current;
  };

  // Draw playful sound-wave visualization
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let phase = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(240, rect.width);
      const height = Math.max(76, rect.height);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const barCount = width < 480 ? 36 : 64;
      const gap = width < 480 ? 4 : 5;
      const barWidth = Math.max(3, (width - gap * (barCount - 1)) / barCount);
      const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

      const analyser = analyserRef.current;
      let freqData = null;
      if (isPlaying && analyser) {
        freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freqData);
      }

      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, '#7c5cd0');
      grad.addColorStop(0.52, '#e28db7');
      grad.addColorStop(1, '#f2ad84');

      const mutedGrad = ctx.createLinearGradient(0, 0, width, 0);
      mutedGrad.addColorStop(0, '#dfd4f2');
      mutedGrad.addColorStop(0.55, '#f0dbe6');
      mutedGrad.addColorStop(1, '#f5e1d4');

      const midY = height / 2;

      for (let i = 0; i < barCount; i++) {
        const x = i * (barWidth + gap);
        const norm = i / Math.max(1, barCount - 1);
        const envelope = Math.sin(norm * Math.PI);

        let amp = 0.16 + 0.18 * envelope * (0.65 + 0.35 * Math.sin(i * 0.72 + phase));
        if (freqData && freqData.length > 0) {
          const bin = Math.min(freqData.length - 1, Math.floor(norm * (freqData.length * 0.72)));
          const live = freqData[bin] / 255;
          amp = Math.max(0.14, 0.14 + live * 0.78 * (0.45 + 0.55 * envelope));
        } else if (!entry) {
          amp = 0.12 + 0.16 * envelope * Math.abs(Math.sin(i * 0.55));
        }

        const barHeight = Math.max(6, amp * (height - 14));
        const y = midY - barHeight / 2;
        const radius = Math.min(barWidth / 2, barHeight / 2);

        ctx.fillStyle = entry && norm <= progressRatio ? grad : isPlaying ? grad : mutedGrad;
        if (!isPlaying && entry && norm > progressRatio) {
          ctx.globalAlpha = 0.78;
        } else {
          ctx.globalAlpha = 1;
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, radius);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (isPlaying && !prefersReduced) {
        phase += 0.08;
        rafRef.current = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [entry, isPlaying, currentTime, duration]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !entry) return;
    if (isPlaying) {
      audio.pause();
      return;
    }
    ensureAnalyser();
    const promise = audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        setMediaError('Unable to play this recording. Try downloading the MP3 file directly.');
      });
    }
  };

  const handleSeek = (e) => {
    const audio = audioRef.current;
    const next = Number(e.target.value);
    if (!audio || !Number.isFinite(next)) return;
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  return (
    <section id="player" className="vx-card p-6 md:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vx-ink)]">
            {entry ? `Now playing · ${entry.voiceLabel}` : 'Audio playback'}
          </h2>
          {entry ? (
            <p className="mt-1 text-sm text-[var(--vx-ink-muted)]">
              {truncateSnippet(entry.text, 140)}
            </p>
          ) : (
            <p className="mt-1 text-sm text-[var(--vx-ink-subtle)]">
              Generate speech above or replay any saved recording from your history to hear it here.
            </p>
          )}
        </div>

        {entry ? (
          <a
            href={downloadUrl}
            download={buildDownloadFilename(entry)}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--vx-border-strong)] bg-[var(--vx-surface-soft)] px-4 py-2 text-sm font-medium text-[var(--vx-ink)] transition-colors hover:bg-[var(--vx-accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
          >
            <Download className="h-4 w-4 text-[var(--vx-accent)]" aria-hidden="true" />
            Download MP3
          </a>
        ) : null}
      </div>

      <div className="rounded-2xl bg-gradient-to-r from-[#f6f1fc] via-[#fcf2f6] to-[#fdf3ec] px-4 py-4 md:px-6">
        <canvas
          ref={canvasRef}
          className="block h-[84px] w-full"
          aria-label={isPlaying ? 'Animated audio waveform playing' : 'Audio waveform preview'}
        />
      </div>

      {entry ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onPlay={() => {
            ensureAnalyser();
            setIsPlaying(true);
            setMediaError('');
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(duration);
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0 && d !== duration) setDuration(d);
          }}
          onError={() => {
            setIsPlaying(false);
            setMediaError('This audio stream could not be loaded.');
          }}
        />
      ) : null}

      <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-center md:gap-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!entry}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--vx-accent)] text-white transition-all hover:bg-[var(--vx-accent-hover)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)] focus-visible:ring-offset-2"
          >
            {isPlaying ? (
              <Pause className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Play className="h-5 w-5 translate-x-[1px]" aria-hidden="true" />
            )}
          </button>

          <span className="font-mono-num min-w-[84px] text-xs text-[var(--vx-ink-muted)]">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
        </div>

        <div className="flex-1">
          <input
            type="range"
            aria-label="Seek playback position"
            min="0"
            max={duration > 0 ? duration : 1}
            step="0.05"
            value={Math.min(currentTime, duration > 0 ? duration : 1)}
            disabled={!entry || duration <= 0}
            onChange={handleSeek}
            className="vx-slider"
          />
        </div>

        <div className="flex items-center gap-2.5 md:w-40">
          <button
            type="button"
            onClick={toggleMute}
            disabled={!entry}
            aria-label={isMuted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--vx-ink-muted)] transition-colors hover:bg-[var(--vx-surface-soft)] hover:text-[var(--vx-ink)] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            aria-label="Playback volume"
            min="0"
            max="1"
            step="0.05"
            value={isMuted ? 0 : volume}
            disabled={!entry}
            onChange={(e) => {
              const next = Number(e.target.value);
              setVolume(next);
              if (next > 0 && isMuted) setIsMuted(false);
            }}
            className="vx-slider"
          />
        </div>
      </div>

      {entry ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--vx-ink-subtle)] font-mono-num">
          <span>{entry.languageLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{entry.speed.toFixed(2)}× speed</span>
          <span aria-hidden="true">·</span>
          <span>Pitch {formatPitchLabel(entry.pitch)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatFileSize(entry.fileSizeBytes)} MP3</span>
        </p>
      ) : null}

      {mediaError ? (
        <p className="mt-3 text-sm font-medium text-[var(--vx-danger)]" role="alert">
          {mediaError}
        </p>
      ) : null}
    </section>
  );
}
