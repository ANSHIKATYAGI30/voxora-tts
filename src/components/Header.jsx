import { AudioWaveform } from 'lucide-react';

export default function Header({ onNewDraft }) {
  return (
    <header className="w-full border-b border-[var(--vx-border)] bg-[var(--vx-canvas)]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
        <a
          href="#studio"
          className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[var(--vx-ink)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)] focus-visible:ring-offset-2 rounded-lg"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#8c6ce2] via-[#df94bc] to-[#f4b38e] text-white"
          >
            <AudioWaveform className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span>Voxora</span>
        </a>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[var(--vx-ink-muted)]">
          <a
            href="#studio"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--vx-ink)] hover:underline underline-offset-4 decoration-[var(--vx-lilac)]"
          >
            Studio
          </a>
          <a
            href="#player"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--vx-ink)] hover:underline underline-offset-4 decoration-[var(--vx-lilac)]"
          >
            Playback
          </a>
          <a
            href="#voices"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--vx-ink)] hover:underline underline-offset-4 decoration-[var(--vx-lilac)]"
          >
            Voices
          </a>
          <a
            href="#history"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--vx-ink)] hover:underline underline-offset-4 decoration-[var(--vx-lilac)]"
          >
            History
          </a>
        </nav>

        <button
          type="button"
          onClick={onNewDraft}
          className="whitespace-nowrap shrink-0 rounded-full bg-[var(--vx-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--vx-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)] focus-visible:ring-offset-2 cursor-pointer"
        >
          New draft
        </button>
      </div>
    </header>
  );
}
