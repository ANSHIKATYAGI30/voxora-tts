import { RotateCcw } from 'lucide-react';
import { formatPitchLabel } from '../utils/format';

export default function VoiceControls({
  languages,
  voices,
  selectedLanguage,
  selectedVoice,
  speed,
  pitch,
  supportsSpeed,
  supportsPitch,
  isLoadingVoices,
  onLanguageChange,
  onVoiceChange,
  onSpeedChange,
  onPitchChange,
  onReset,
}) {
  const activeVoice = voices.find((v) => v.id === selectedVoice) || null;
  const isDefault = speed === 1.0 && pitch === 0;

  return (
    <aside className="vx-card flex h-full flex-col p-6 md:p-7">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--vx-ink)]">
          Voice settings
        </h2>
        <button
          type="button"
          onClick={onReset}
          disabled={isDefault}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-[var(--vx-ink-muted)] transition-colors hover:bg-[var(--vx-surface-soft)] hover:text-[var(--vx-ink)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="space-y-5">
        <div>
          <label
            htmlFor="vx-language"
            className="mb-2 block text-sm font-medium text-[var(--vx-ink)]"
          >
            Language
          </label>
          <select
            id="vx-language"
            value={selectedLanguage}
            onChange={(e) => onLanguageChange(e.target.value)}
            className="w-full min-h-[44px] rounded-2xl border border-[var(--vx-border)] bg-[#fcfafe] px-4 py-2.5 text-sm text-[var(--vx-ink)] transition-colors focus:border-[var(--vx-accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--vx-accent)]/20 cursor-pointer"
          >
            {languages.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name}{lang.nativeName && lang.nativeName !== lang.name ? ` — ${lang.nativeName}` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="vx-voice"
            className="mb-2 block text-sm font-medium text-[var(--vx-ink)]"
          >
            Voice
          </label>
          <select
            id="vx-voice"
            value={selectedVoice}
            onChange={(e) => onVoiceChange(e.target.value)}
            disabled={isLoadingVoices || voices.length === 0}
            className="w-full min-h-[44px] rounded-2xl border border-[var(--vx-border)] bg-[#fcfafe] px-4 py-2.5 text-sm text-[var(--vx-ink)] transition-colors focus:border-[var(--vx-accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--vx-accent)]/20 disabled:opacity-50 cursor-pointer"
          >
            {voices.length === 0 ? (
              <option value="">Loading voices…</option>
            ) : (
              voices.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.name} ({voice.gender})
                </option>
              ))
            )}
          </select>
          {activeVoice ? (
            <p className="mt-2 text-xs text-[var(--vx-ink-subtle)]">
              {activeVoice.name} · {activeVoice.gender} · {activeVoice.style}
            </p>
          ) : null}
        </div>

        <div className="border-t border-[var(--vx-border)] pt-5">
          <div className="mb-2.5 flex items-center justify-between text-sm">
            <label htmlFor="vx-speed" className="font-medium text-[var(--vx-ink)]">
              Speaking speed
            </label>
            <span className="font-mono-num text-xs font-medium text-[var(--vx-accent)]">
              {speed.toFixed(2)}×
            </span>
          </div>
          <input
            id="vx-speed"
            type="range"
            min="0.5"
            max="2"
            step="0.05"
            value={speed}
            disabled={!supportsSpeed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="vx-slider"
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-[var(--vx-ink-subtle)] font-mono-num">
            <span>0.5×</span>
            <span>1.0×</span>
            <span>2.0×</span>
          </div>
        </div>

        <div>
          <div className="mb-2.5 flex items-center justify-between text-sm">
            <label htmlFor="vx-pitch" className="font-medium text-[var(--vx-ink)]">
              Pitch
            </label>
            <span className="font-mono-num text-xs font-medium text-[var(--vx-accent)]">
              {supportsPitch ? formatPitchLabel(pitch) : 'Not supported'}
            </span>
          </div>
          <input
            id="vx-pitch"
            type="range"
            min="-12"
            max="12"
            step="1"
            value={pitch}
            disabled={!supportsPitch}
            onChange={(e) => onPitchChange(Number(e.target.value))}
            className="vx-slider"
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-[var(--vx-ink-subtle)] font-mono-num">
            <span>-12 Lower</span>
            <span>0</span>
            <span>+12 Higher</span>
          </div>
          {!supportsPitch ? (
            <p className="mt-2 text-xs text-[var(--vx-ink-subtle)]">
              The active TTS engine adjusts speed directly and keeps voice pitch natural.
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-auto pt-6">
        <p className="border-t border-[var(--vx-border)] pt-4 text-xs leading-relaxed text-[var(--vx-ink-subtle)]">
          Output format is standard 24 kHz MP3, ready for browser playback or direct download.
        </p>
      </div>
    </aside>
  );
}
