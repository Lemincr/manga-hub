import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useLang } from '../i18n';
import type { FeedItem } from '../types';
import { FeedCard, SourceStatusBar } from '../components/Feed';
import { SourceChips, useSources } from '../components/Sources';

type SortKey = 'latest' | 'rating' | 'title' | 'chapters';
type PopoverKey = 'sort' | 'status' | 'type' | 'genres' | 'creator' | 'minCh' | null;

const SORT_KEYS: SortKey[] = ['latest', 'rating', 'title', 'chapters'];
const STATUS_OPTIONS = ['Ongoing', 'Completed', 'Hiatus', 'Cancelled'] as const;
const TYPE_OPTIONS = ['Manhwa', 'Manga', 'Manhua', 'Novel/Other'] as const;
const MIN_CH_PRESETS = [0, 10, 25, 50, 100, 200] as const;
const BROWSE_STATE_KEY = 'manga-hub-browse-state-v1';

const COMMON_GENRES = [
  'Action', 'Adventure', "Boys' Love", 'Comedy', 'Crossdressing', 'Drama', 'Dungeons', 'Ecchi', 'Fantasy',
  'Full Color', 'Genderswap', "Girls' Love", 'Gore', 'Gyaru', 'Harem', 'Historical', 'Horror', 'Isekai',
  'Josei', 'Magic', 'Martial Arts', 'Mature', 'Mecha', 'Medical', 'Military', 'Monster Girls', 'Monsters',
  'Murim', 'Mystery', 'Necromancer', 'Overpowered', 'Post-Apocalyptic', 'Psychological', 'Regression',
  'Reincarnation', 'Revenge', 'Reverse Harem', 'Romance', 'School Life', 'Sci-Fi', 'Seinen', 'Shoujo',
  'Shounen', 'Slice of Life', 'Sports', 'Supernatural', 'Survival', 'System', 'Thriller', 'Time Travel',
  'Tower', 'Tragedy', 'Transmigration', 'Vampires', 'Video Games', 'Villain', 'Villainess', 'Virtual Reality',
  'Webtoon', 'Wuxia', 'Zombies',
];

interface PersistedBrowseState {
  query: string;
  selectedSources: string[] | null;
  sort: SortKey;
  statusFilter: string[];
  typeFilter: string[];
  genreInclude: string[];
  genreExclude: string[];
  creatorFilter: string;
  minChapters: number;
  hideBookmarked: boolean;
  lang: 'en' | 'fr';
}

const splitParam = (v: string | null): string[] =>
  v ? v.split(',').map((s) => s.trim()).filter(Boolean) : [];

function readInitialBrowseState(sp: URLSearchParams, currentLang: 'en' | 'fr'): PersistedBrowseState {
  const hasUrlState =
    sp.has('q') ||
    sp.has('sources') ||
    sp.has('sort') ||
    sp.has('status') ||
    sp.has('type') ||
    sp.has('genresInclude') ||
    sp.has('genresExclude') ||
    sp.has('creator') ||
    sp.has('minCh') ||
    sp.has('hideBookmarked');

  if (hasUrlState) {
    const rawSort = sp.get('sort') as SortKey | null;
    const srcArr = splitParam(sp.get('sources'));
    return {
      query: sp.get('q') ?? '',
      selectedSources: srcArr.length ? srcArr : null,
      sort: rawSort && SORT_KEYS.includes(rawSort) ? rawSort : 'latest',
      statusFilter: splitParam(sp.get('status')),
      typeFilter: splitParam(sp.get('type')),
      genreInclude: splitParam(sp.get('genresInclude')),
      genreExclude: splitParam(sp.get('genresExclude')),
      creatorFilter: sp.get('creator') ?? '',
      minChapters: Math.max(0, Number(sp.get('minCh')) || 0),
      hideBookmarked: sp.get('hideBookmarked') === '1',
      lang: currentLang,
    };
  }

  try {
    const saved = JSON.parse(sessionStorage.getItem(BROWSE_STATE_KEY) ?? 'null') as Partial<PersistedBrowseState> | null;
    if (saved) {
      return {
        query: typeof saved.query === 'string' ? saved.query : '',
        selectedSources:
          saved.lang === currentLang && Array.isArray(saved.selectedSources) && saved.selectedSources.length
            ? saved.selectedSources
            : null,
        sort: saved.sort && SORT_KEYS.includes(saved.sort) ? saved.sort : 'latest',
        statusFilter: Array.isArray(saved.statusFilter) ? saved.statusFilter : [],
        typeFilter: Array.isArray(saved.typeFilter) ? saved.typeFilter : [],
        genreInclude: Array.isArray(saved.genreInclude) ? saved.genreInclude : [],
        genreExclude: Array.isArray(saved.genreExclude) ? saved.genreExclude : [],
        creatorFilter: typeof saved.creatorFilter === 'string' ? saved.creatorFilter : '',
        minChapters: Math.max(0, Number(saved.minChapters) || 0),
        hideBookmarked: !!saved.hideBookmarked,
        lang: currentLang,
      };
    }
  } catch {
    /* ignore */
  }

  return {
    query: '',
    selectedSources: null,
    sort: 'latest',
    statusFilter: [],
    typeFilter: [],
    genreInclude: [],
    genreExclude: [],
    creatorFilter: '',
    minChapters: 0,
    hideBookmarked: false,
    lang: currentLang,
  };
}

function extractChapterNumber(it: FeedItem): number {
  if (it.chapterCount != null && !Number.isNaN(Number(it.chapterCount))) return Number(it.chapterCount);
  const m = /(\d+(?:\.\d+)?)/.exec(it.latestChapter ?? '');
  return m ? parseFloat(m[1]) : 0;
}

function normTitle(s: string | undefined | null): string {
  return (s ?? '')
    .toLowerCase()
    .replace(/\bcolosseum\b/g, 'coliseum')
    .replace(/\s*[\(\[\{][^\)\]\}]*[\)\]\}]\s*/g, ' ')
    .replace(/^(.{10,}?)(?:\s*[:~～]\s*|\s+-\s+|\s+–\s+)(.+)$/, '$1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export default function Browse() {
  const { lang, t } = useLang();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRef = useRef<PersistedBrowseState | null>(null);
  if (!initialRef.current) {
    initialRef.current = readInitialBrowseState(searchParams, lang);
  }
  const init = initialRef.current;

  const sources = useSources(lang);
  const [selectedSources, setSelectedSources] = useState<string[] | null>(init.selectedSources);
  const [query, setQuery] = useState(init.query);
  const [activeQuery, setActiveQuery] = useState(init.query.trim());
  const [items, setItems] = useState<FeedItem[]>([]);
  const [statuses, setStatuses] = useState<Record<string, { ok: boolean; message?: string }>>({});
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [serverTags, setServerTags] = useState<string[]>(COMMON_GENRES);

  // Pill filter states
  const [openPop, setOpenPop] = useState<PopoverKey>(null);
  const [sort, setSort] = useState<SortKey>(init.sort);
  const [statusFilter, setStatusFilter] = useState<string[]>(init.statusFilter);
  const [typeFilter, setTypeFilter] = useState<string[]>(init.typeFilter);
  const [genreInclude, setGenreInclude] = useState<string[]>(init.genreInclude);
  const [genreExclude, setGenreExclude] = useState<string[]>(init.genreExclude);
  const [genreQuery, setGenreQuery] = useState('');
  const [creatorFilter, setCreatorFilter] = useState(init.creatorFilter);
  const [minChapters, setMinChapters] = useState<number>(init.minChapters);
  const [hideBookmarked, setHideBookmarked] = useState(init.hideBookmarked);

  const barRef = useRef<HTMLDivElement>(null);
  const reqSeq = useRef(0);
  const prevLangRef = useRef(lang);
  const names = useMemo(() => Object.fromEntries(sources.map((s) => [s.id, s.name])), [sources]);

  // Reset source selection when switching language (EN <-> FR)
  useEffect(() => {
    if (prevLangRef.current !== lang) {
      prevLangRef.current = lang;
      setSelectedSources(null);
    }
  }, [lang]);

  // Persist active Browse filters into URL search params + sessionStorage so clicking Back restores everything
  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (activeQuery) nextParams.set('q', activeQuery);
    if (selectedSources && selectedSources.length) nextParams.set('sources', selectedSources.join(','));
    if (sort !== 'latest') nextParams.set('sort', sort);
    if (statusFilter.length) nextParams.set('status', statusFilter.join(','));
    if (typeFilter.length) nextParams.set('type', typeFilter.join(','));
    if (genreInclude.length) nextParams.set('genresInclude', genreInclude.join(','));
    if (genreExclude.length) nextParams.set('genresExclude', genreExclude.join(','));
    if (creatorFilter.trim()) nextParams.set('creator', creatorFilter.trim());
    if (minChapters > 0) nextParams.set('minCh', String(minChapters));
    if (hideBookmarked) nextParams.set('hideBookmarked', '1');

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }

    try {
      const snapshot: PersistedBrowseState = {
        query: activeQuery,
        selectedSources,
        sort,
        statusFilter,
        typeFilter,
        genreInclude,
        genreExclude,
        creatorFilter,
        minChapters,
        hideBookmarked,
        lang,
      };
      sessionStorage.setItem(BROWSE_STATE_KEY, JSON.stringify(snapshot));
    } catch {
      /* ignore */
    }
  }, [
    activeQuery,
    selectedSources,
    sort,
    statusFilter,
    typeFilter,
    genreInclude,
    genreExclude,
    creatorFilter,
    minChapters,
    hideBookmarked,
    lang,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    api
      .get<{ tags: string[] }>('/tags')
      .then((r) => {
        if (r.tags?.length) setServerTags(r.tags);
      })
      .catch(() => {});
  }, []);

  // Close popover on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenPop(null);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounce search query so typing searches seamlessly
  useEffect(() => {
    const tmr = window.setTimeout(() => setActiveQuery(query.trim()), 380);
    return () => window.clearTimeout(tmr);
  }, [query]);

  // Filter predicate matching a single FeedItem against current pill filters
  const matchesFilters = useCallback(
    (it: FeedItem) => {
      if (hideBookmarked && it.inLibrary) return false;
      if (statusFilter.length > 0) {
        if (!it.status || !statusFilter.some((s) => s.toLowerCase() === it.status!.toLowerCase())) return false;
      }
      if (typeFilter.length > 0) {
        if (!it.type || !typeFilter.some((tp) => tp.toLowerCase() === it.type!.toLowerCase())) return false;
      }
      if (genreInclude.length > 0) {
        const itemGenres = (it.genres ?? []).map((g) => g.toLowerCase());
        if (!genreInclude.every((g) => itemGenres.includes(g.toLowerCase()))) return false;
      }
      if (genreExclude.length > 0) {
        const itemGenres = (it.genres ?? []).map((g) => g.toLowerCase());
        if (itemGenres.some((g) => genreExclude.some((ex) => ex.toLowerCase() === g))) return false;
      }
      if (creatorFilter.trim()) {
        const creatorQ = creatorFilter.trim().toLowerCase();
        const hay = `${it.creator ?? ''} ${it.title}`.toLowerCase();
        if (!hay.includes(creatorQ)) return false;
      }
      if (minChapters > 0) {
        const ch = extractChapterNumber(it);
        if (ch < minChapters) return false;
      }
      return true;
    },
    [hideBookmarked, statusFilter, typeFilter, genreInclude, genreExclude, creatorFilter, minChapters],
  );

  // Merge new batch of items with existing items while deduplicating by canonical title & sourceKey
  const mergeDedup = (prev: FeedItem[], incoming: FeedItem[]): FeedItem[] => {
    const out = [...prev];
    const seenKeys = new Set<string>();
    const titleToIdx = new Map<string, number>();

    for (let i = 0; i < out.length; i++) {
      const it = out[i];
      seenKeys.add(`${it.sourceId}:${it.seriesKey}`);
      for (const title of [it.title, ...(it.altTitles ?? [])]) {
        const nk = normTitle(title);
        if (nk.length >= 3 && !titleToIdx.has(nk)) titleToIdx.set(nk, i);
      }
    }

    for (const it of incoming) {
      const sk = `${it.sourceId}:${it.seriesKey}`;
      if (seenKeys.has(sk)) continue;
      seenKeys.add(sk);

      const candidateKeys = [it.title, ...(it.altTitles ?? [])].map(normTitle).filter((k) => k.length >= 3);
      let hitIdx: number | undefined;
      for (const k of candidateKeys) {
        const idx = titleToIdx.get(k);
        if (idx !== undefined) {
          hitIdx = idx;
          break;
        }
      }

      if (hitIdx === undefined) {
        const newIdx = out.length;
        out.push(it);
        for (const k of candidateKeys) if (!titleToIdx.has(k)) titleToIdx.set(k, newIdx);
      } else {
        const existing = { ...out[hitIdx] };
        existing.genres = [...new Set([...(existing.genres ?? []), ...(it.genres ?? [])])];
        existing.cover = existing.cover || it.cover;
        existing.type = existing.type || it.type;
        existing.status = existing.status || it.status;
        existing.creator = existing.creator || it.creator;
        if (it.sourceId !== existing.sourceId) {
          const alts = [...(existing.altSources ?? [])];
          if (!alts.some((a) => a.sourceId === it.sourceId)) {
            alts.push({
              sourceId: it.sourceId,
              sourceName: it.sourceName,
              seriesKey: it.seriesKey,
              seriesId: it.seriesId,
              latestChapter: it.latestChapter,
            });
          }
          existing.altSources = alts;
        }
        out[hitIdx] = existing;
      }
    }
    return out;
  };

  const buildQueryParams = useCallback(
    (p: number, ids: string[] | null, q: string) => {
      const params = new URLSearchParams({ page: String(p), sort, lang });
      if (ids !== null && ids.length) params.set('sources', ids.join(','));
      if (q) params.set('q', q);
      if (statusFilter.length) params.set('status', statusFilter.join(','));
      if (typeFilter.length) params.set('type', typeFilter.join(','));
      if (genreInclude.length) params.set('genresInclude', genreInclude.join(','));
      if (genreExclude.length) params.set('genresExclude', genreExclude.join(','));
      if (creatorFilter.trim()) params.set('creator', creatorFilter.trim());
      return params.toString();
    },
    [sort, lang, statusFilter, typeFilter, genreInclude, genreExclude, creatorFilter],
  );

  const load = useCallback(
    async (startPage: number, ids: string[] | null, q: string, append: boolean) => {
      if (ids !== null && !ids.length) return;
      const mySeq = ++reqSeq.current;
      setLoading(true);
      try {
        const endpoint = q ? '/search' : '/discover';
        const hasServerOrClientFilter =
          statusFilter.length > 0 ||
          typeFilter.length > 0 ||
          genreInclude.length > 0 ||
          genreExclude.length > 0 ||
          creatorFilter.trim() !== '' ||
          minChapters > 0;

        const maxHops = !q && hasServerOrClientFilter ? 3 : 1;
        let currentPage = startPage;
        let collected: FeedItem[] = [];
        let moreAvailable = !q;

        for (let hop = 0; hop < maxHops; hop++) {
          const qs = buildQueryParams(currentPage, ids, q);
          const r = await api.get<{
            items?: FeedItem[];
            results?: Record<string, FeedItem[]>;
            statuses: typeof statuses;
          }>(`${endpoint}?${qs}`);
          if (mySeq !== reqSeq.current) return;
          setStatuses(r.statuses);
          const batch = r.items ?? Object.values(r.results ?? {}).flat();
          if (!batch.length) {
            moreAvailable = false;
            break;
          }
          collected = mergeDedup(collected, batch);
          const matchingCount = collected.filter(matchesFilters).length;
          if (matchingCount >= 12 || hop === maxHops - 1) {
            break;
          }
          currentPage++;
        }

        if (mySeq !== reqSeq.current) return;
        setItems((prev) => (append ? mergeDedup(prev, collected) : collected));
        setPage(currentPage);
        setHasMore(moreAvailable);
      } finally {
        if (mySeq === reqSeq.current) setLoading(false);
      }
    },
    [
      buildQueryParams,
      matchesFilters,
      statusFilter.length,
      typeFilter.length,
      genreInclude.length,
      genreExclude.length,
      creatorFilter,
      minChapters,
    ],
  );

  // Trigger fresh load when sources, language, search query, or server-backed filters change
  useEffect(() => {
    if (sources.length) void load(1, selectedSources, activeQuery, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lang,
    sources.length,
    selectedSources === null ? 'ALL' : selectedSources.join(','),
    activeQuery,
    statusFilter.join(','),
    typeFilter.join(','),
    genreInclude.join(','),
    genreExclude.join(','),
    sort,
  ]);

  const allGenres = useMemo(() => {
    const set = new Set<string>(serverTags);
    for (const it of items) {
      for (const g of it.genres ?? []) if (g) set.add(g);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [items, serverTags]);

  const toggleArr = (arr: string[], val: string) =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  const cycleGenre = (g: string) => {
    if (genreInclude.includes(g)) {
      setGenreInclude(genreInclude.filter((x) => x !== g));
      setGenreExclude([...genreExclude, g]);
    } else if (genreExclude.includes(g)) {
      setGenreExclude(genreExclude.filter((x) => x !== g));
    } else {
      setGenreInclude([...genreInclude, g]);
    }
  };

  const clearAllFilters = () => {
    setSort('latest');
    setStatusFilter([]);
    setTypeFilter([]);
    setGenreInclude([]);
    setGenreExclude([]);
    setCreatorFilter('');
    setMinChapters(0);
    setHideBookmarked(false);
  };

  const hasActiveFilters =
    sort !== 'latest' ||
    statusFilter.length > 0 ||
    typeFilter.length > 0 ||
    genreInclude.length > 0 ||
    genreExclude.length > 0 ||
    creatorFilter.trim() !== '' ||
    minChapters > 0 ||
    hideBookmarked;

  const shown = useMemo(() => {
    const filtered = items.filter(matchesFilters);
    const copy = [...filtered];
    if (activeQuery && sort === 'latest') return copy;
    copy.sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'chapters') return extractChapterNumber(b) - extractChapterNumber(a);
      if (sort === 'rating')
        return (b.rating ?? 0) - (a.rating ?? 0) || extractChapterNumber(b) - extractChapterNumber(a);
      const aBookNew = a.inLibrary && a.hasNewUnread ? 1 : 0;
      const bBookNew = b.inLibrary && b.hasNewUnread ? 1 : 0;
      if (bBookNew !== aBookNew) return bBookNew - aBookNew;
      const aNew = a.hasNewUnread ? 1 : 0;
      const bNew = b.hasNewUnread ? 1 : 0;
      if (bNew !== aNew) return bNew - aNew;
      const ta = a.latestAt ? Date.parse(a.latestAt) : 0;
      const tb = b.latestAt ? Date.parse(b.latestAt) : 0;
      return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
    });
    return copy;
  }, [items, matchesFilters, sort, activeQuery]);

  const sortLabel = (k: SortKey) => t(`browse.sort.${k}`);
  const siteStatusLabel = (st: string) =>
    t(`siteStatus.${st}`) !== `siteStatus.${st}` ? t(`siteStatus.${st}`) : st;

  return (
    <div className="space-y-4">
      {/* Top Row: Title, Unified Search Bar, and Refresh */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">{t('browse.title')}</h1>
          <p className="text-xs text-neutral-400">
            {activeQuery ? t('browse.searchingSub', { q: activeQuery }) : t('browse.latestSub')}
          </p>
        </div>

        <form
          className="relative ml-auto flex flex-1 sm:max-w-md"
          onSubmit={(e) => {
            e.preventDefault();
            setActiveQuery(query.trim());
          }}
        >
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-neutral-500">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>
          <input
            className="input w-full pl-9 pr-20"
            placeholder={t('browse.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveQuery('');
              }}
              className="absolute inset-y-1 right-1.5 rounded-md px-2 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-white"
            >
              {t('browse.clear')}
            </button>
          )}
        </form>

        <button
          type="button"
          className="btn"
          disabled={loading}
          onClick={() => load(1, selectedSources, activeQuery, false)}
        >
          {t('browse.refresh')}
        </button>
      </div>

      {/* Source Filter Chips (filtered by active language) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-800/80 bg-neutral-900/50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-neutral-400">{t('browse.sources')}</span>
          <SourceChips sources={sources} selected={selectedSources} onChange={setSelectedSources} />
        </div>
        <span className="text-xs text-neutral-500">
          {t('browse.showing', { shown: shown.length, total: items.length })}
        </span>
      </div>

      {/* Modular Pill-Style Filter Bar */}
      <div ref={barRef} className="relative flex flex-wrap items-center gap-2">
        {/* 1. Sort Dropdown Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'sort' ? null : 'sort')}
            className={`pill ${sort !== 'latest' ? 'pill-active' : ''}`}
          >
            <svg
              className="h-3.5 w-3.5 text-violet-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
            </svg>
            <span>{sortLabel(sort)}</span>
            <span className="text-[10px] opacity-60">▾</span>
          </button>
          {openPop === 'sort' && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-neutral-800 bg-neutral-900 p-1.5 shadow-2xl">
              {SORT_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setSort(k);
                    setOpenPop(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs transition ${
                    sort === k
                      ? 'bg-violet-600/25 font-semibold text-violet-200'
                      : 'text-neutral-300 hover:bg-neutral-800'
                  }`}
                >
                  <span>{sortLabel(k)}</span>
                  {sort === k && <span>✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. + Status Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'status' ? null : 'status')}
            className={`pill ${statusFilter.length ? 'pill-active' : ''}`}
          >
            <span>{t('browse.filter.status')}</span>
            {statusFilter.length > 0 && (
              <span className="rounded-full bg-violet-500/30 px-1.5 py-0.2 text-[10px] font-semibold text-violet-200">
                {statusFilter.map(siteStatusLabel).join(', ')}
              </span>
            )}
          </button>
          {openPop === 'status' && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-neutral-800 bg-neutral-900 p-2 shadow-2xl">
              <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                {t('browse.filter.seriesStatus')}
              </div>
              {STATUS_OPTIONS.map((st) => {
                const active = statusFilter.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(toggleArr(statusFilter, st))}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                      active ? 'bg-violet-600/25 font-medium text-violet-200' : 'text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{siteStatusLabel(st)}</span>
                    <span
                      className={`h-3.5 w-3.5 rounded border text-center text-[10px] leading-3 ${
                        active ? 'border-violet-400 bg-violet-600 text-white' : 'border-neutral-700'
                      }`}
                    >
                      {active ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. + Type Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'type' ? null : 'type')}
            className={`pill ${typeFilter.length ? 'pill-active' : ''}`}
          >
            <span>{t('browse.filter.type')}</span>
            {typeFilter.length > 0 && (
              <span className="rounded-full bg-violet-500/30 px-1.5 py-0.2 text-[10px] font-semibold text-violet-200">
                {typeFilter.join(', ')}
              </span>
            )}
          </button>
          {openPop === 'type' && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-neutral-800 bg-neutral-900 p-2 shadow-2xl">
              <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                {t('browse.filter.formatType')}
              </div>
              {TYPE_OPTIONS.map((tp) => {
                const active = typeFilter.includes(tp);
                return (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setTypeFilter(toggleArr(typeFilter, tp))}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                      active ? 'bg-violet-600/25 font-medium text-violet-200' : 'text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{tp}</span>
                    <span
                      className={`h-3.5 w-3.5 rounded border text-center text-[10px] leading-3 ${
                        active ? 'border-violet-400 bg-violet-600 text-white' : 'border-neutral-700'
                      }`}
                    >
                      {active ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. + Genres Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'genres' ? null : 'genres')}
            className={`pill ${genreInclude.length || genreExclude.length ? 'pill-active' : ''}`}
          >
            <span>{t('browse.filter.genres')}</span>
            {(genreInclude.length > 0 || genreExclude.length > 0) && (
              <span className="rounded-full bg-violet-500/30 px-1.5 py-0.2 text-[10px] font-semibold text-violet-200">
                {genreInclude.length ? `+${genreInclude.length}` : ''}
                {genreInclude.length && genreExclude.length ? ' / ' : ''}
                {genreExclude.length ? `-${genreExclude.length}` : ''}
              </span>
            )}
          </button>
          {openPop === 'genres' && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-96 rounded-xl border border-neutral-800 bg-neutral-900 p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between text-[11px] text-neutral-400">
                <span className="font-semibold uppercase tracking-wider">
                  {t('browse.filter.genresHint', { n: allGenres.length })}
                </span>
                {(genreInclude.length > 0 || genreExclude.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setGenreInclude([]);
                      setGenreExclude([]);
                    }}
                    className="text-violet-400 hover:underline"
                  >
                    {t('browse.filter.reset')}
                  </button>
                )}
              </div>
              <input
                className="input mb-2.5 w-full py-1 text-xs"
                placeholder={t('browse.filter.genrePlaceholder')}
                value={genreQuery}
                onChange={(e) => setGenreQuery(e.target.value)}
              />
              <div className="flex max-h-60 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {allGenres
                  .filter((g) => g.toLowerCase().includes(genreQuery.toLowerCase()))
                  .map((g) => {
                    const inc = genreInclude.includes(g);
                    const exc = genreExclude.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => cycleGenre(g)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                          inc
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                            : exc
                              ? 'border-rose-500/60 bg-rose-500/20 text-rose-200 line-through'
                              : 'border-neutral-800 bg-neutral-950/70 text-neutral-300 hover:border-neutral-700'
                        }`}
                      >
                        {inc ? `+ ${g}` : exc ? `- ${g}` : g}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* 5. + Creator Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'creator' ? null : 'creator')}
            className={`pill ${creatorFilter.trim() ? 'pill-active' : ''}`}
          >
            <span>{t('browse.filter.creator')}</span>
            {creatorFilter.trim() && (
              <span className="max-w-28 truncate rounded-full bg-violet-500/30 px-1.5 py-0.2 text-[10px] font-semibold text-violet-200">
                {creatorFilter.trim()}
              </span>
            )}
          </button>
          {openPop === 'creator' && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-neutral-800 bg-neutral-900 p-3 shadow-2xl">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                {t('browse.filter.authorArtist')}
              </div>
              <input
                autoFocus
                className="input w-full text-xs"
                placeholder={t('browse.filter.creatorPlaceholder')}
                value={creatorFilter}
                onChange={(e) => setCreatorFilter(e.target.value)}
              />
              {creatorFilter && (
                <button
                  type="button"
                  onClick={() => setCreatorFilter('')}
                  className="mt-2 text-xs text-violet-400 hover:underline"
                >
                  {t('browse.filter.clearCreator')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* 6. + Minimum Chapters Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'minCh' ? null : 'minCh')}
            className={`pill ${minChapters > 0 ? 'pill-active' : ''}`}
          >
            <span>{t('browse.filter.minCh')}</span>
            {minChapters > 0 && (
              <span className="rounded-full bg-violet-500/30 px-1.5 py-0.2 text-[10px] font-semibold text-violet-200">
                {minChapters}+
              </span>
            )}
          </button>
          {openPop === 'minCh' && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-60 rounded-xl border border-neutral-800 bg-neutral-900 p-3 shadow-2xl">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                {t('browse.filter.minChTitle')}
              </div>
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {MIN_CH_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setMinChapters(n);
                      setOpenPop(null);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      minChapters === n
                        ? 'border-violet-500 bg-violet-600/25 text-violet-200'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-700'
                    }`}
                  >
                    {n === 0 ? t('browse.filter.any') : `${n}+`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-400">{t('browse.filter.custom')}</span>
                <input
                  type="number"
                  min={0}
                  className="input w-24 py-1 text-xs"
                  value={minChapters}
                  onChange={(e) => setMinChapters(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            </div>
          )}
        </div>

        {/* 7. Hide Bookmarked Toggle Pill */}
        <button
          type="button"
          onClick={() => setHideBookmarked(!hideBookmarked)}
          className={`pill ${hideBookmarked ? 'pill-active' : ''}`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full ${hideBookmarked ? 'bg-violet-400' : 'bg-neutral-600'}`}
          />
          <span>{t('browse.filter.hideBookmarked')}</span>
        </button>

        {/* Clear All Button */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="ml-1 rounded-full px-2.5 py-1 text-xs font-medium text-violet-400 transition hover:bg-violet-950/40 hover:text-violet-200"
          >
            {t('browse.filter.clearAll')}
          </button>
        )}
      </div>

      {/* Active Filter Chips Summary Row */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-neutral-500">{t('browse.active')}</span>
          {statusFilter.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(toggleArr(statusFilter, st))}
              className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-950/30 px-2 py-0.5 text-violet-200"
            >
              {t('browse.activeStatus', { v: siteStatusLabel(st) })} <span className="opacity-60">×</span>
            </button>
          ))}
          {typeFilter.map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(toggleArr(typeFilter, tp))}
              className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-950/30 px-2 py-0.5 text-violet-200"
            >
              {t('browse.activeType', { v: tp })} <span className="opacity-60">×</span>
            </button>
          ))}
          {genreInclude.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenreInclude(toggleArr(genreInclude, g))}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-950/30 px-2 py-0.5 text-emerald-200"
            >
              +{g} <span className="opacity-60">×</span>
            </button>
          ))}
          {genreExclude.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenreExclude(toggleArr(genreExclude, g))}
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-950/30 px-2 py-0.5 text-rose-200"
            >
              -{g} <span className="opacity-60">×</span>
            </button>
          ))}
          {creatorFilter.trim() && (
            <button
              type="button"
              onClick={() => setCreatorFilter('')}
              className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-950/30 px-2 py-0.5 text-violet-200"
            >
              {t('browse.activeCreator', { v: creatorFilter.trim() })} <span className="opacity-60">×</span>
            </button>
          )}
          {minChapters > 0 && (
            <button
              type="button"
              onClick={() => setMinChapters(0)}
              className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-950/30 px-2 py-0.5 text-violet-200"
            >
              {t('browse.activeChapters', { n: minChapters })} <span className="opacity-60">×</span>
            </button>
          )}
        </div>
      )}

      <SourceStatusBar statuses={statuses} names={names} />

      {/* Feed Grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {shown.map((it) => (
          <FeedCard
            key={it.sourceId + ':' + it.seriesKey}
            item={it}
            onChange={(p) => setItems((all) => all.map((x) => (x === it ? { ...x, ...p } : x)))}
          />
        ))}
      </div>

      {loading && (
        <div className="py-10 text-center text-sm text-neutral-400">
          <span className="inline-block animate-pulse">{t('browse.loading')}</span>
        </div>
      )}

      {!loading && !shown.length && (
        <div className="rounded-2xl border border-neutral-800/70 bg-neutral-900/40 py-14 text-center">
          <p className="text-sm text-neutral-400">{t('browse.empty', { page })}</p>
          <div className="mt-3 flex justify-center gap-2">
            {hasMore && (
              <button
                type="button"
                onClick={() => load(page + 1, selectedSources, activeQuery, true)}
                className="btn btn-primary"
              >
                {t('browse.searchNext', { page: page + 1 })}
              </button>
            )}
            {hasActiveFilters && (
              <button type="button" onClick={clearAllFilters} className="btn">
                {t('browse.resetActive')}
              </button>
            )}
          </div>
        </div>
      )}

      {!loading && items.length > 0 && hasMore && (
        <div className="py-6 text-center">
          <button
            type="button"
            className="btn px-6"
            onClick={() => load(page + 1, selectedSources, activeQuery, true)}
          >
            {activeQuery
              ? t('browse.loadMoreSearch', { page: page + 1 })
              : t('browse.loadMoreUpdates', { page: page + 1 })}
          </button>
        </div>
      )}
    </div>
  );
}
