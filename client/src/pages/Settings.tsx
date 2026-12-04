import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useLang, type Lang } from '../i18n';

type SettingsMap = Record<string, string | number | boolean>;
type ReaderMode = 'strip' | 'single' | 'double';
type ReaderFit = 'width' | 'height' | 'original';
interface ReaderPrefs {
  mode: ReaderMode;
  width: number;
  fit: ReaderFit;
  rtl: boolean;
}

const loadReaderPrefs = (): ReaderPrefs => {
  try {
    return {
      mode: 'strip',
      width: 800,
      fit: 'height',
      rtl: false,
      ...JSON.parse(localStorage.getItem('reader-prefs') ?? '{}'),
    };
  } catch {
    return { mode: 'strip', width: 800, fit: 'height', rtl: false };
  }
};

export default function Settings() {
  const { lang, setLang, t } = useLang();
  const [s, setS] = useState<SettingsMap | null>(null);
  const [info, setInfo] = useState<{ version: string; dataDir: string } | null>(null);
  const [prefs, setPrefs] = useState<ReaderPrefs>(loadReaderPrefs);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');

  const load = async () => {
    const [settings, appInfo] = await Promise.all([
      api.get<SettingsMap>('/settings'),
      api.get<{ version: string; dataDir: string }>('/info').catch(() => null),
    ]);
    setS(settings);
    if (appInfo) setInfo(appInfo);
  };
  useEffect(() => {
    void load();
  }, []);

  if (!s) return <p className="text-neutral-400">{t('prefs.loading')}</p>;

  const updatePref = (patch: Partial<ReaderPrefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      localStorage.setItem('reader-prefs', JSON.stringify(next));
      return next;
    });
    setMsg(t('prefs.readerUpdated'));
  };

  const setSetting = async (key: string, value: string | number | boolean) => {
    const next = { ...s, [key]: value };
    setS(next);
    setS(await api.put<SettingsMap>('/settings', next));
    setMsg(t('prefs.saved'));
  };

  const switchLang = async (next: Lang) => {
    await setLang(next);
    setS((cur) => (cur ? { ...cur, 'ui.language': next } : cur));
    setMsg(next === 'fr' ? 'Langue passée en Français.' : 'Language switched to English.');
  };

  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      const r = await fetch(`/api/restore?mode=${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const j = await r.json();
      setMsg(r.ok ? t('prefs.imported', { n: j.imported, mode: j.mode }) : j.error);
      await load();
    } catch (e) {
      setMsg(t('prefs.importFailed', { err: (e as Error).message }));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white">{t('prefs.title')}</h1>
        <p className="text-xs text-neutral-400">{t('prefs.subtitle')}</p>
      </div>

      {msg && (
        <div className="rounded-xl border border-violet-500/30 bg-violet-950/30 px-3.5 py-2 text-xs text-violet-200">
          {msg}
        </div>
      )}

      {/* Language & Sources */}
      <section className="space-y-3 rounded-2xl border border-neutral-800/80 bg-neutral-900/60 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">{t('prefs.langSection')}</h2>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-[200px_1fr] sm:items-center">
          <span className="text-neutral-400">{t('prefs.langLabel')}</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void switchLang('en')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-sm font-medium transition ${
                lang === 'en'
                  ? 'border-violet-500 bg-violet-600/25 text-white ring-1 ring-violet-500/40'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-700 hover:text-white'
              }`}
            >
              <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-bold text-neutral-200">EN</span>
              <span>English</span>
            </button>
            <button
              type="button"
              onClick={() => void switchLang('fr')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-sm font-medium transition ${
                lang === 'fr'
                  ? 'border-violet-500 bg-violet-600/25 text-white ring-1 ring-violet-500/40'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-700 hover:text-white'
              }`}
            >
              <svg className="h-3 w-4 shrink-0 rounded-[2px]" viewBox="0 0 18 12" aria-hidden="true">
                <rect width="6" height="12" x="0" fill="#0055A4" />
                <rect width="6" height="12" x="6" fill="#FFFFFF" />
                <rect width="6" height="12" x="12" fill="#EF4135" />
              </svg>
              <span>Français</span>
            </button>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-neutral-400">{t('prefs.langNote')}</p>
      </section>

      {/* Reader Customization */}
      <section className="space-y-4 rounded-2xl border border-neutral-800/80 bg-neutral-900/60 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">{t('prefs.readerSection')}</h2>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-[200px_1fr] sm:items-center">
          <span className="text-neutral-400">{t('prefs.readingLayout')}</span>
          <select
            className="input w-56"
            value={prefs.mode}
            onChange={(e) => updatePref({ mode: e.target.value as ReaderMode })}
          >
            <option value="strip">{t('prefs.layoutStrip')}</option>
            <option value="single">{t('prefs.layoutSingle')}</option>
            <option value="double">{t('prefs.layoutDouble')}</option>
          </select>

          <span className="text-neutral-400">{t('prefs.stripWidth')}</span>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={480}
              max={1400}
              step={20}
              value={prefs.width}
              onChange={(e) => updatePref({ width: Number(e.target.value) })}
            />
            <span className="w-14 text-xs text-neutral-300">{prefs.width}px</span>
          </div>

          <span className="text-neutral-400">{t('prefs.pagedFit')}</span>
          <select
            className="input w-56"
            value={prefs.fit}
            onChange={(e) => updatePref({ fit: e.target.value as ReaderFit })}
          >
            <option value="height">{t('prefs.fitHeight')}</option>
            <option value="width">{t('prefs.fitWidth')}</option>
            <option value="original">{t('prefs.fitOriginal')}</option>
          </select>

          <span className="text-neutral-400">{t('prefs.doubleDir')}</span>
          <label className="flex items-center gap-2 text-neutral-200">
            <input
              type="checkbox"
              checked={prefs.rtl}
              onChange={(e) => updatePref({ rtl: e.target.checked })}
            />
            {t('prefs.rtlLabel')}
          </label>
        </div>
      </section>

      {/* Library & Sync Customization */}
      <section className="space-y-4 rounded-2xl border border-neutral-800/80 bg-neutral-900/60 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">{t('prefs.librarySection')}</h2>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-[200px_1fr] sm:items-center">
          <span className="text-neutral-400">{t('prefs.autoCheck')}</span>
          <select
            className="input w-56"
            value={Number(s.pollMinutes) || 0}
            onChange={(e) => setSetting('pollMinutes', Number(e.target.value))}
          >
            <option value={0}>{t('prefs.manualOnly')}</option>
            <option value={15}>{t('prefs.every15')}</option>
            <option value={30}>{t('prefs.every30')}</option>
            <option value={60}>{t('prefs.every60')}</option>
            <option value={180}>{t('prefs.every180')}</option>
          </select>

          <span className="text-neutral-400">{t('prefs.sourcePills')}</span>
          <label className="flex items-center gap-2 text-neutral-200">
            <input
              type="checkbox"
              checked={!!s['sources.extraInAllOnly']}
              onChange={(e) => setSetting('sources.extraInAllOnly', e.target.checked)}
            />
            {t('prefs.extraInAll')}
          </label>
        </div>
      </section>

      {/* Backup & Storage */}
      <section className="space-y-4 rounded-2xl border border-neutral-800/80 bg-neutral-900/60 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">{t('prefs.backupSection')}</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <a className="btn btn-primary" href="/api/backup" download>
            {t('prefs.export')}
          </a>
          <select
            className="input"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'merge' | 'replace')}
          >
            <option value="merge">{t('prefs.importMerge')}</option>
            <option value="replace">{t('prefs.importReplace')}</option>
          </select>
          <button className="btn" onClick={() => file.current?.click()}>
            {t('prefs.importBtn')}
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])}
          />
          <button
            className="btn ml-auto"
            onClick={async () => {
              const r = await api.post<{ imagesRemoved: number }>('/cache/clear');
              setMsg(t('prefs.clearedCache', { n: r.imagesRemoved }));
            }}
          >
            {t('prefs.clearCache')}
          </button>
        </div>

        {info && (
          <div className="rounded-xl border border-neutral-800/80 bg-neutral-950/60 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-neutral-300">{t('prefs.dataFolder')}</span>
              <span className="text-[11px] text-neutral-500">v{info.version}</span>
            </div>
            <div className="mt-1 break-all font-mono text-[11px] text-violet-300/90">{info.dataDir}</div>
            <p className="mt-1 text-[11px] text-neutral-500">{t('prefs.dataFolderHint')}</p>
          </div>
        )}
      </section>
    </div>
  );
}
