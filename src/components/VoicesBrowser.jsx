export default function VoicesBrowser({
  languages,
  allVoices,
  selectedLanguage,
  selectedVoice,
  onSelectVoice,
}) {
  if (!allVoices.length) return null;

  const langMap = new Map(languages.map((l) => [l.code, l.name]));

  return (
    <section id="voices" className="pt-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--vx-ink)]">
            Explore voices
          </h2>
          <p className="mt-1 text-sm text-[var(--vx-ink-muted)]">
            Select any voice below to load its language and tone directly into the studio.
          </p>
        </div>
        <p className="text-xs text-[var(--vx-ink-subtle)] font-mono-num">
          {allVoices.length} neural voices · {languages.length} languages
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {allVoices.slice(0, 12).map((voice) => {
          const isActive = voice.id === selectedVoice && voice.language === selectedLanguage;
          return (
            <button
              key={voice.id}
              type="button"
              onClick={() => onSelectVoice(voice)}
              className={`group flex flex-col items-start rounded-2xl border p-5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-accent)] ${
                isActive
                  ? 'border-[var(--vx-accent)] bg-[var(--vx-surface-soft)]'
                  : 'border-[var(--vx-border)] bg-white hover:border-[var(--vx-border-strong)] hover:bg-[#fcfafe]'
              }`}
            >
              <div className="flex w-full items-baseline justify-between gap-2">
                <span className="font-display text-base font-semibold text-[var(--vx-ink)]">
                  {voice.name}
                </span>
                <span className="text-xs text-[var(--vx-ink-subtle)]">
                  {isActive ? 'Selected' : voice.gender}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--vx-ink-muted)]">
                {langMap.get(voice.language) || voice.language}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {voice.style}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
