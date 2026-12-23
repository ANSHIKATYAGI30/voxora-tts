import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { voxoraApi } from './api/voxoraApi';
import AudioPlayer from './components/AudioPlayer';
import ComposerCard from './components/ComposerCard';
import Footer from './components/Footer';
import Header from './components/Header';
import HistoryList from './components/HistoryList';
import VoiceControls from './components/VoiceControls';
import VoicesBrowser from './components/VoicesBrowser';

const DEFAULT_SCRIPT =
  'Welcome to Voxora. Write anything you would like to hear aloud, shape the pace and pitch, and download crisp MP3 audio in seconds.';

export default function App() {
  const textareaRef = useRef(null);

  const [text, setText] = useState(DEFAULT_SCRIPT);
  const [maxTextLength, setMaxTextLength] = useState(2500);
  const [engineCaps, setEngineCaps] = useState({
    supportsSpeed: true,
    supportsPitch: true,
  });
  const [persistenceNote, setPersistenceNote] = useState('');

  const [languages, setLanguages] = useState([]);
  const [allVoices, setAllVoices] = useState([]);
  const [selectedLanguage, setSelectedLanguage] = useState('en-US');
  const [selectedVoice, setSelectedVoice] = useState('en-US-AvaNeural');
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(0);

  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [history, setHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  const [activeEntry, setActiveEntry] = useState(null);
  const [autoPlayToken, setAutoPlayToken] = useState(0);

  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');

  const availableVoices = useMemo(
    () => allVoices.filter((voice) => voice.language === selectedLanguage),
    [allVoices, selectedLanguage],
  );

  const loadInitialData = useCallback(async () => {
    setIsLoadingMeta(true);
    setIsLoadingHistory(true);
    setApiError('');

    try {
      const [healthRes, langRes, voiceRes, historyRes] = await Promise.all([
        voxoraApi.getHealth(),
        voxoraApi.getLanguages(),
        voxoraApi.getVoices(),
        voxoraApi.getHistory(100),
      ]);

      if (healthRes?.maxTextLength) setMaxTextLength(healthRes.maxTextLength);
      if (healthRes?.engine) {
        setEngineCaps({
          supportsSpeed: Boolean(healthRes.engine.supportsSpeed),
          supportsPitch: Boolean(healthRes.engine.supportsPitch),
        });
      }
      if (healthRes?.persistence?.note) {
        setPersistenceNote(healthRes.persistence.note);
      }

      const loadedLangs = langRes?.languages || [];
      const loadedVoices = voiceRes?.voices || [];
      setLanguages(loadedLangs);
      setAllVoices(loadedVoices);

      if (loadedLangs.length > 0) {
        const defaultLang = loadedLangs.some((l) => l.code === 'en-US')
          ? 'en-US'
          : loadedLangs[0].code;
        setSelectedLanguage(defaultLang);
        const firstVoice = loadedVoices.find((v) => v.language === defaultLang);
        if (firstVoice) setSelectedVoice(firstVoice.id);
      }

      const loadedHistory = historyRes?.items || [];
      setHistory(loadedHistory);
      if (loadedHistory.length > 0) {
        setActiveEntry(loadedHistory[0]);
      }
    } catch (err) {
      setApiError(
        err?.message || 'Unable to connect to the Voxora API. Please refresh and try again.',
      );
    } finally {
      setIsLoadingMeta(false);
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleLanguageChange = (nextLang) => {
    setSelectedLanguage(nextLang);
    const matching = allVoices.filter((v) => v.language === nextLang);
    if (matching.length > 0 && !matching.some((v) => v.id === selectedVoice)) {
      setSelectedVoice(matching[0].id);
    }
  };

  const handleVoicePickFromBrowser = (voice) => {
    setSelectedLanguage(voice.language);
    setSelectedVoice(voice.id);
    setValidationError('');
    const studioEl = document.getElementById('studio');
    if (studioEl) studioEl.scrollIntoView({ behavior: 'smooth' });
  };

  const handleApplySample = (sample) => {
    setText(sample.text);
    setValidationError('');
    if (sample.language && languages.some((l) => l.code === sample.language)) {
      handleLanguageChange(sample.language);
    }
    textareaRef.current?.focus();
  };

  const handleClear = () => {
    setText('');
    setValidationError('');
    textareaRef.current?.focus();
  };

  const handleNewDraft = () => {
    setText('');
    setValidationError('');
    setApiError('');
    const studioEl = document.getElementById('studio');
    if (studioEl) studioEl.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => textareaRef.current?.focus(), 120);
  };

  const handleResetControls = () => {
    setSpeed(1.0);
    setPitch(0);
  };

  const handleGenerate = async () => {
    setApiError('');
    const trimmed = text.trim();
    if (!trimmed) {
      setValidationError('Enter some text before generating speech.');
      textareaRef.current?.focus();
      return;
    }
    if (trimmed.length > maxTextLength) {
      setValidationError(`Keep text within ${maxTextLength.toLocaleString()} characters.`);
      return;
    }
    if (!selectedVoice) {
      setValidationError('Select a voice to continue.');
      return;
    }

    setValidationError('');
    setIsGenerating(true);

    try {
      const response = await voxoraApi.generateSpeech({
        text: trimmed,
        language: selectedLanguage,
        voice: selectedVoice,
        speed,
        pitch,
      });

      const created = response?.entry;
      if (created) {
        setHistory((prev) => [created, ...prev]);
        setActiveEntry(created);
        setAutoPlayToken((n) => n + 1);
      }
    } catch (err) {
      setApiError(
        err?.message || 'Speech generation failed. Please try again in a moment.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReplay = (item) => {
    setActiveEntry(item);
    setAutoPlayToken((n) => n + 1);
    const playerEl = document.getElementById('player');
    if (playerEl) playerEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    setApiError('');
    try {
      await voxoraApi.deleteHistoryItem(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
      if (activeEntry?.id === id) {
        setActiveEntry(null);
      }
    } catch (err) {
      setApiError(err?.message || 'Could not delete this recording.');
    } finally {
      setDeletingId(null);
    }
  };

  const focusComposer = () => {
    const studioEl = document.getElementById('studio');
    if (studioEl) studioEl.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => textareaRef.current?.focus(), 120);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header onNewDraft={handleNewDraft} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-6 pb-10 pt-10 md:pt-12">
        <section id="studio" className="space-y-7">
          <div className="max-w-2xl">
            <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-tight text-[var(--vx-ink)] [text-wrap:balance] sm:text-5xl">
              Give your written words a warm, natural voice.
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[var(--vx-ink-muted)] sm:text-[17px]">
              Compose a script, choose from neural voices across 12 languages, fine-tune pace and pitch, and export clean MP3 audio.
            </p>
          </div>

          {apiError ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-[var(--vx-danger)]/25 bg-[var(--vx-danger-soft)] px-4 py-3.5 text-sm text-[var(--vx-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="flex-1 leading-snug">{apiError}</p>
              <button
                type="button"
                onClick={() => setApiError('')}
                aria-label="Dismiss error"
                className="rounded-lg p-1 hover:bg-white/60 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 xl:col-span-8">
              <ComposerCard
                text={text}
                onTextChange={(next) => {
                  setText(next);
                  if (validationError) setValidationError('');
                }}
                onApplySample={handleApplySample}
                onClear={handleClear}
                onGenerate={handleGenerate}
                maxLength={maxTextLength}
                isGenerating={isGenerating}
                validationError={validationError}
                disabled={isLoadingMeta}
                textareaRef={textareaRef}
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-4">
              <VoiceControls
                languages={languages}
                voices={availableVoices}
                selectedLanguage={selectedLanguage}
                selectedVoice={selectedVoice}
                speed={speed}
                pitch={pitch}
                supportsSpeed={engineCaps.supportsSpeed}
                supportsPitch={engineCaps.supportsPitch}
                isLoadingVoices={isLoadingMeta}
                onLanguageChange={handleLanguageChange}
                onVoiceChange={setSelectedVoice}
                onSpeedChange={setSpeed}
                onPitchChange={setPitch}
                onReset={handleResetControls}
              />
            </div>
          </div>
        </section>

        <AudioPlayer entry={activeEntry} autoPlayToken={autoPlayToken} />

        <VoicesBrowser
          languages={languages}
          allVoices={allVoices}
          selectedLanguage={selectedLanguage}
          selectedVoice={selectedVoice}
          onSelectVoice={handleVoicePickFromBrowser}
        />

        <HistoryList
          items={history}
          isLoading={isLoadingHistory}
          activeEntryId={activeEntry?.id}
          deletingId={deletingId}
          onReplay={handleReplay}
          onDelete={handleDelete}
          onFocusComposer={focusComposer}
        />
      </main>

      <Footer persistenceNote={persistenceNote} />
    </div>
  );
}
