export default function Footer({ persistenceNote }) {
  return (
    <footer className="mt-16 border-t border-[var(--vx-border)] bg-[var(--vx-canvas)]/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-[var(--vx-ink-subtle)] sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-display font-semibold text-[var(--vx-ink)]">Voxora</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>Text-to-Speech Studio with downloadable MP3 output</span>
        </p>
        <p>{persistenceNote || 'Speech history is stored in SQLite for local sessions.'}</p>
      </div>
    </footer>
  );
}
