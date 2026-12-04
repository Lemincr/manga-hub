import { useEffect, useState } from 'react';
import { api } from '../api';
import { useLang, type Lang } from '../i18n';
import type { SourceInfo } from '../types';

export function useSources(lang?: Lang) {
  const [sources, setSources] = useState<SourceInfo[]>([]);
  useEffect(() => {
    api.get<SourceInfo[]>('/sources').then((s) => setSources(s.filter((x) => x.enabled)));
  }, []);
  if (!lang) return sources;
  return sources.filter((s) => (s.lang ?? 'en') === lang);
}

/**
 * Filter bar for Discovery / Search.
 * - `selected === null` means **"All sources"** (queries every enabled source for the active language).
 * - Individual pills only show sources where `!s.hidden`.
 */
export function SourceChips({
  sources,
  selected,
  onChange,
  allowAll = true,
}: {
  sources: SourceInfo[];
  selected: string[] | null;
  onChange: (ids: string[] | null) => void;
  allowAll?: boolean;
}) {
  const { t } = useLang();
  const visible = sources.filter((s) => !s.hidden);
  const extraCount = sources.length - visible.length;
  const isAll = selected === null;

  const toggle = (id: string) => {
    if (selected === null) {
      onChange([id]);
      return;
    }
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    onChange(next.length ? next : [id]);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {allowAll && (
        <button
          type="button"
          className={`chip ${isAll ? 'chip-on' : ''}`}
          title={
            extraCount > 0
              ? t('browse.allSourcesTooltip', { primary: visible.length, extra: extraCount })
              : t('browse.allEnabledTooltip')
          }
          onClick={() => onChange(null)}
        >
          {t('browse.allSources')}
          {extraCount > 0 ? ` (+${extraCount})` : ''}
        </button>
      )}
      {visible.map((s) => (
        <button
          type="button"
          key={s.id}
          className={`chip ${!isAll && selected.includes(s.id) ? 'chip-on' : ''}`}
          onClick={() => toggle(s.id)}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
