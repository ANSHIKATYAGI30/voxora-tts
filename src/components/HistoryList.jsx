import { useMemo, useState } from 'react';
import { Download, Play, Search, Trash2, X } from 'lucide-react';
import { voxoraApi } from '../api/voxoraApi';
import {
  buildDownloadFilename,
  formatFileSize,
  formatRelativeTime,
  truncateSnippet,
} from '../utils/format';

export default function HistoryList({
  items,
  isLoading,
  activeEntryId,
  deletingId,
  onReplay,
  onDelete,
  onFocusComposer,
}) {
  const [query, setQuery] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        item.text.toLowerCase().includes(term) ||
        item.voiceLabel.toLowerCase().includes(term) ||
        item.languageLabel.toLowerCase().includes(term),
    );
  }, [items, query]);

  const handleConfirmDelete = async (id) => {
    await onDelete(id);
    setPendingDeleteId(null);
  };

  return (
    <section id="history" className="pt-4">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--vx-ink)]">
            Speech history
          </h2>
          <p className="mt-1 text-sm text-[var(--vx-ink-muted)]">
            Replay, download, or remove your recent MP3 recordings.
          </p>
        </div>

        {items.length > 0 ? (
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vx-ink-subtle)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter history…"
              aria-label="Filter speech history"
              className="w-full min-h-[42px] rounded-full border border-[var(--vx-border)] bg-white pl-10 pr-4 text-sm text-[var(--vx-ink)] placeholder:text-[var(--vx-ink-subtle)] focus:border-[var(--vx-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--vx-accent)]/20"
            />
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div className="vx-card divide-y divide-[var(--vx-border)] overflow-hidden">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 p-5 animate-pulse">
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-[var(--vx-surface-soft)]" />
                <div className="h-3 w-1/3 rounded bg-[var(--vx-surface-soft)]" />
              </div>
              <div className="h-9 w-28 rounded-full bg-[var(--vx-surface-soft)]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="vx-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-[var(--vx-ink)]">
            No recordings yet
          </p>
          <p className="mt-1.5 max-w-md text-sm text-[var(--vx-ink-muted)]">
            Once you generate speech, your MP3 clips will appear here so you can replay or download them anytime.
          </p>
          <button
            type="button"
            onClick={onFocusComposer}
            className="mt-5 min-h-[42px] rounded-full bg-[var(--vx-accent-soft)] px-5 py-2 text-sm font-medium text-[var(--vx-accent)] transition-colors hover:bg-[#e5d9fa] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
          >
            Write your first script
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="vx-card flex flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm text-[var(--vx-ink-muted)]">
            No recordings matched “{query}”.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-sm font-medium text-[var(--vx-accent)] hover:underline cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="vx-card divide-y divide-[var(--vx-border)] overflow-hidden">
          {filteredItems.map((item) => {
            const isCurrent = item.id === activeEntryId;
            const isConfirming = pendingDeleteId === item.id;
            const isDeleting = deletingId === item.id;

            return (
              <div
                key={item.id}
                className={`flex flex-col gap-4 p-5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  isCurrent ? 'bg-[var(--vx-surface-soft)]/70' : 'hover:bg-[#fcfafe]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium leading-snug text-[var(--vx-ink)]">
                    {truncateSnippet(item.text, 130)}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--vx-ink-subtle)] font-mono-num">
                    <span>{item.voiceLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.languageLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.speed.toFixed(2)}×</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatFileSize(item.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(item.createdAt)}</span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onReplay(item)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--vx-accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--vx-accent)] transition-colors hover:bg-[#e4d7fa] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {isCurrent ? 'Replay' : 'Play'}
                  </button>

                  <a
                    href={voxoraApi.getDownloadUrl(item)}
                    download={buildDownloadFilename(item)}
                    aria-label={`Download MP3 for ${item.voiceLabel}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--vx-border)] text-[var(--vx-ink-muted)] transition-colors hover:bg-[var(--vx-surface-soft)] hover:text-[var(--vx-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)]"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </a>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleConfirmDelete(item.id)}
                        disabled={isDeleting}
                        className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-full bg-[var(--vx-danger)] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-danger)]"
                      >
                        {isDeleting ? 'Removing…' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        aria-label="Cancel delete"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--vx-ink-muted)] hover:bg-[var(--vx-surface-soft)] cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(item.id)}
                      aria-label={`Delete recording from ${item.voiceLabel}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--vx-ink-subtle)] transition-colors hover:bg-[var(--vx-danger-soft)] hover:text-[var(--vx-danger)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-danger)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
