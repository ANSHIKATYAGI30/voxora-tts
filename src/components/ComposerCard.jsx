import { Loader2, Trash2, Volume2 } from 'lucide-react';
import { countWords } from '../utils/format';

const QUICK_PROMPTS = [
  {
    label: 'Warm intro',
    language: 'en-US',
    text: 'Welcome to Voxora. Type or paste any passage here, choose a voice that matches your mood, and turn your words into crisp, natural MP3 audio.',
  },
  {
    label: 'Story opening',
    language: 'en-GB',
    text: 'By the time the morning train left the valley, the mist had lifted from the lavender fields, revealing a quiet road winding toward the sea.',
  },
  {
    label: 'Hindi greeting',
    language: 'hi-IN',
    text: 'वोक्सोरा में आपका स्वागत है। अपने शब्दों को यहाँ लिखें और एक स्पष्ट, प्राकृतिक आवाज़ में सुनें।',
  },
];

export default function ComposerCard({
  text,
  onTextChange,
  onApplySample,
  onClear,
  onGenerate,
  maxLength,
  isGenerating,
  validationError,
  disabled,
  textareaRef,
}) {
  const charCount = text.length;
  const wordCount = countWords(text);
  const ratio = Math.min(1, maxLength > 0 ? charCount / maxLength : 0);
  const isOverLimit = charCount > maxLength;
  const isNearLimit = !isOverLimit && ratio >= 0.85;

  const handleSubmit = (event) => {
    event.preventDefault();
    onGenerate();
  };

  return (
    <form onSubmit={handleSubmit} className="vx-card flex h-full flex-col p-6 md:p-7">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor="voxora-script-input"
          className="font-display text-xl font-semibold tracking-tight text-[var(--vx-ink)]"
        >
          Your script
        </label>
        <div className="flex items-center gap-3 text-xs text-[var(--vx-ink-subtle)] font-mono-num">
          <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
          <span aria-hidden="true">·</span>
          <span
            className={
              isOverLimit
                ? 'font-medium text-[var(--vx-danger)]'
                : isNearLimit
                  ? 'font-medium text-[#9e5320]'
                  : ''
            }
          >
            {charCount.toLocaleString()} / {maxLength.toLocaleString()} chars
          </span>
        </div>
      </div>

      <div className="relative flex-1">
        <textarea
          ref={textareaRef}
          id="voxora-script-input"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="Type or paste your script here to synthesize realistic speech…"
          rows={8}
          aria-invalid={isOverLimit || Boolean(validationError)}
          aria-describedby="voxora-script-meta"
          className={`min-h-[220px] w-full flex-1 resize-y rounded-2xl border bg-[#fcfafe] px-4 py-4 text-[15px] leading-relaxed text-[var(--vx-ink)] placeholder:text-[var(--vx-ink-subtle)]/80 transition-colors focus:bg-white focus:outline-none focus:ring-2 ${
            isOverLimit || validationError
              ? 'border-[var(--vx-danger)]/60 focus:border-[var(--vx-danger)] focus:ring-[var(--vx-danger)]/20'
              : 'border-[var(--vx-border)] focus:border-[var(--vx-accent)] focus:ring-[var(--vx-accent)]/20'
          }`}
        />
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--vx-surface-soft)]">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            isOverLimit
              ? 'bg-[var(--vx-danger)]'
              : isNearLimit
                ? 'bg-[#e3915a]'
                : 'bg-gradient-to-r from-[#8f71e5] via-[#e598bc] to-[#f2b38c]'
          }`}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </div>

      <div id="voxora-script-meta" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--vx-ink-subtle)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span>Try a sample:</span>
          {QUICK_PROMPTS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => onApplySample(sample)}
              className="whitespace-nowrap font-medium text-[var(--vx-accent)] hover:text-[var(--vx-accent-hover)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)] rounded"
            >
              {sample.label}
            </button>
          ))}
        </div>
        {validationError ? (
          <span className="font-medium text-[var(--vx-danger)]" role="alert">
            {validationError}
          </span>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--vx-border)] pt-5">
        <button
          type="button"
          onClick={onClear}
          disabled={!text || isGenerating}
          className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium text-[var(--vx-ink-muted)] transition-colors hover:bg-[var(--vx-surface-soft)] hover:text-[var(--vx-ink)] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Clear text
        </button>

        <button
          type="submit"
          disabled={disabled || isGenerating || isOverLimit || !text.trim()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--vx-accent)] px-6 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--vx-accent-hover)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)] focus-visible:ring-offset-2"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Generating MP3…
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Generate speech
            </>
          )}
        </button>
      </div>
    </form>
  );
}
