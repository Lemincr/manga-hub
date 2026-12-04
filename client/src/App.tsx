import { useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Library from './pages/Library';
import Browse from './pages/Browse';
import SeriesPage from './pages/SeriesPage';
import Reader from './pages/Reader';
import Settings from './pages/Settings';
import { api } from './api';
import { LangProvider, useLang } from './i18n';

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  canAutoInstall: boolean;
  releaseUrl: string;
  installing: boolean;
  progress: number;
  error: string | null;
}

function AppShell() {
  const loc = useLocation();
  const nav = useNavigate();
  const { t } = useLang();
  const reading = loc.pathname.startsWith('/read/');
  const [upd, setUpd] = useState<UpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);

  // Silent background check for GitHub Releases update on startup
  useEffect(() => {
    api
      .get<UpdateInfo>('/update/check')
      .then((u) => {
        if (u.updateAvailable) setUpd(u);
      })
      .catch(() => {});
  }, []);

  const installUpdate = async () => {
    if (!upd) return;
    setUpd((cur) => (cur ? { ...cur, installing: true, progress: 5, error: null } : cur));
    const poll = window.setInterval(async () => {
      try {
        const st = await api.get<UpdateInfo>('/update/status');
        setUpd(st);
      } catch {
        /* server restarting during update */
      }
    }, 500);
    try {
      const res = await api.post<UpdateInfo>('/update/install');
      setUpd(res);
    } catch (e) {
      setUpd((cur) => (cur ? { ...cur, installing: false, error: (e as Error).message } : cur));
    } finally {
      window.clearInterval(poll);
    }
  };

  const links = [
    ['/', t('nav.library')],
    ['/browse', t('nav.browse')],
    ['/settings', t('nav.preferences')],
  ] as const;

  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0 || window.history.length > 1) {
      nav(-1);
    } else {
      nav(loc.pathname === '/' ? '/browse' : '/');
    }
  };

  return (
    <div className="min-h-screen">
      {!reading && (
        <header className="sticky top-0 z-20 border-b border-neutral-800/80 bg-neutral-950/85 backdrop-blur-md">
          <nav className="mx-auto flex max-w-7xl items-center gap-1.5 px-4 py-2.5">
            <button
              type="button"
              onClick={goBack}
              title={t('nav.backTitle')}
              className="mr-1 inline-flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-900/90 px-2.5 py-1.5 text-xs font-medium text-neutral-300 transition hover:border-neutral-700 hover:bg-neutral-800 hover:text-white active:scale-95"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              <span>{t('nav.back')}</span>
            </button>

            <NavLink to="/" className="mr-4 flex items-center gap-2.5 text-lg font-bold tracking-tight text-white">
              <img src="/icon.svg" alt="" className="h-7 w-7 rounded-lg shadow-md shadow-violet-950/60" />
              <span className="bg-gradient-to-r from-white via-violet-200 to-violet-400 bg-clip-text text-transparent">
                Manga Hub
              </span>
            </NavLink>
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-violet-600/20 text-violet-200 ring-1 ring-violet-500/40'
                      : 'text-neutral-400 hover:bg-neutral-900 hover:text-white'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Auto-update notification banner */}
          {upd?.updateAvailable && !dismissed && (
            <div className="border-t border-violet-500/30 bg-violet-950/50 px-4 py-2">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 text-xs text-violet-100">
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-semibold">
                  {t('update.banner', { v: upd.latestVersion ?? '' })}
                </span>
                {upd.error && <span className="text-amber-300">{upd.error}</span>}
                <div className="ml-auto flex items-center gap-2">
                  {upd.canAutoInstall ? (
                    <button
                      type="button"
                      disabled={upd.installing}
                      onClick={() => void installUpdate()}
                      className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
                    >
                      {upd.installing
                        ? upd.progress >= 100
                          ? t('update.restarting')
                          : t('update.installing', { p: upd.progress })
                        : t('update.installBtn')}
                    </button>
                  ) : (
                    <a
                      href={upd.releaseUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-violet-500"
                    >
                      {t('update.viewRelease')} ↗
                    </a>
                  )}
                  {!upd.installing && (
                    <button
                      type="button"
                      onClick={() => setDismissed(true)}
                      className="rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-white"
                      aria-label="Dismiss"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </header>
      )}
      <Routes>
        <Route path="/read/:seriesId/:chapterId" element={<Reader />} />
        <Route
          path="*"
          element={
            <main className="mx-auto max-w-7xl px-4 py-6">
              <Routes>
                <Route path="/" element={<Library />} />
                <Route path="/browse" element={<Browse />} />
                <Route path="/discover" element={<Navigate to="/browse" replace />} />
                <Route path="/search" element={<Navigate to="/browse" replace />} />
                <Route path="/series/:id" element={<SeriesPage />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </main>
          }
        />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <AppShell />
    </LangProvider>
  );
}
