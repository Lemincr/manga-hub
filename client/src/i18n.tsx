import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import type { LibStatus } from './types';

export type Lang = 'en' | 'fr';

const DICT: Record<Lang, Record<string, string>> = {
  en: {
    // Nav
    'nav.back': 'Back',
    'nav.backTitle': 'Go Back (History)',
    'nav.library': 'Library',
    'nav.browse': 'Browse',
    'nav.preferences': 'Preferences',

    // Library statuses
    'status.reading': 'Reading',
    'status.plan': 'Plan to Read',
    'status.hold': 'On Hold',
    'status.completed': 'Completed',
    'status.dropped': 'Dropped',

    // Series site statuses
    'siteStatus.Ongoing': 'Ongoing',
    'siteStatus.Completed': 'Completed',
    'siteStatus.Hiatus': 'Hiatus',
    'siteStatus.Cancelled': 'Cancelled',

    // Library page
    'lib.title': 'Library',
    'lib.subtitle': 'Series with fresh unread chapters (< 1 week old) are prioritized first',
    'lib.searchPlaceholder': 'Search titles & aliases…',
    'lib.sortLatest': 'Sort: New & Latest updates',
    'lib.sortUnread': 'Sort: Unread count',
    'lib.sortRead': 'Sort: Recently read',
    'lib.sortAdded': 'Sort: Date added',
    'lib.sortTitle': 'Sort: Title (A–Z)',
    'lib.allSources': 'All sources',
    'lib.unreadOnly': 'Unread only',
    'lib.checking': 'Checking…',
    'lib.checkNew': '↻ Check for new chapters',
    'lib.all': 'All',
    'lib.emptyPrefix': 'Nothing here yet. Discover and bookmark series from ',
    'lib.noCover': 'No Cover',
    'lib.new': 'NEW',
    'lib.unread': 'unread',
    'lib.checkFailed': '⚠ Check failed',
    'lib.caughtUp': 'Caught up',
    'lib.readTo': 'Read to Ch. {n}',
    'lib.notStarted': 'Not started',
    'lib.read': '✓ Read',
    'lib.unreadShort': 'Unread',
    'lib.continue': '▶ Continue',
    'lib.startReading': '▶ Start reading',
    'lib.checkedMsg': 'Checked {checked} series{secs} · {newChapters} new chapter(s){errors}',
    'lib.checkedErrors': ' · {n} failed (see series pages)',

    // Browse page
    'browse.title': 'Browse',
    'browse.searchingSub': 'Searching "{q}" across sources (deduplicated by priority)',
    'browse.latestSub': 'Latest updates & discovery across sources',
    'browse.searchPlaceholder': 'Search series title across sources…',
    'browse.clear': 'Clear',
    'browse.refresh': '↻ Refresh',
    'browse.sources': 'Sources:',
    'browse.showing': 'Showing {shown} of {total} unique series',
    'browse.sort.latest': 'Latest Update',
    'browse.sort.rating': 'Popularity / Rating',
    'browse.sort.title': 'Title (A–Z)',
    'browse.sort.chapters': 'Chapter Count',
    'browse.filter.status': '+ Status',
    'browse.filter.seriesStatus': 'Series Status',
    'browse.filter.type': '+ Type',
    'browse.filter.formatType': 'Format Type',
    'browse.filter.genres': '+ Genres',
    'browse.filter.genresHint': 'Genres ({n}) · Click: +Include → -Exclude',
    'browse.filter.reset': 'Reset',
    'browse.filter.genrePlaceholder': 'Filter genre tags (e.g. Isekai, Murim, Romance)…',
    'browse.filter.creator': '+ Creator',
    'browse.filter.authorArtist': 'Author / Artist',
    'browse.filter.creatorPlaceholder': 'Type author or studio name…',
    'browse.filter.clearCreator': 'Clear creator filter',
    'browse.filter.minCh': '+ Minimum Chapters',
    'browse.filter.minChTitle': 'Minimum Chapters',
    'browse.filter.any': 'Any',
    'browse.filter.custom': 'Custom:',
    'browse.filter.hideBookmarked': 'Hide Bookmarked',
    'browse.filter.clearAll': '✕ Clear all',
    'browse.active': 'Active:',
    'browse.activeStatus': 'Status: {v}',
    'browse.activeType': 'Type: {v}',
    'browse.activeCreator': 'Creator: {v}',
    'browse.activeChapters': '{n}+ chapters',
    'browse.loading': 'Loading series from sources…',
    'browse.empty': 'No series matched your current filters on page {page}.',
    'browse.searchNext': 'Search next page (Page {page})',
    'browse.resetActive': 'Reset active filters',
    'browse.loadMoreSearch': 'Load more (Page {page})',
    'browse.loadMoreUpdates': 'Load more (Page {page} updates)',
    'browse.allSources': 'All sources',
    'browse.allSourcesTooltip': 'Includes {primary} primary + {extra} extra sources',
    'browse.allEnabledTooltip': 'All enabled sources',

    // Feed card
    'card.loading': 'Loading…',
    'card.inLibrary': 'In Library',
    'card.alsoOn': 'Also on:',
    'card.readArrow': 'Read →',
    'card.bookmarked': '✓ Bookmarked',
    'card.bookmark': '+ Bookmark',

    // Series page
    'series.loading': 'Loading…',
    'series.upToDate': 'Up to date',
    'series.newFound': '{n} new chapter(s) found',
    'series.confirmDelete': 'Remove from library and delete read progress?',
    'series.newCount': ' ({n} new <1w)',
    'series.caughtUpZero': 'Caught up (0 unread)',
    'series.totalChapters': '· {n} total chapters',
    'series.checkedAgo': ' · checked {ago}',
    'series.lastCheckFailed': 'Last check failed: {err}',
    'series.rereadLatest': 'Caught up · Re-read latest',
    'series.continueReading': '▶ Continue Reading',
    'series.startReading': '▶ Start Reading',
    'series.addToLibrary': '+ Add to library',
    'series.openOnSite': '↗ Open on site',
    'series.resetProgress': 'Reset progress',
    'series.delete': 'Delete',
    'series.aliases': 'Aliases',
    'series.aliasesPlaceholder': 'Comma separated alternate titles',
    'series.save': 'Save',
    'series.siteAliases': 'Site aliases: {list}',
    'series.chaptersTitle': 'Chapters ({n})',
    'series.filterChapters': 'Filter chapters…',
    'series.earlyAccess': '🔒 early access',
    'series.resume': 'resume',
    'series.markReadTitle': 'Mark everything up to here as read',
    'series.markRead': 'mark read to here',
    'series.openChapterTitle': 'Open chapter on original site',

    // Reader
    'reader.series': '← Series',
    'reader.prev': '◀ Prev',
    'reader.next': 'Next ▶',
    'reader.loading': 'Loading…',
    'reader.loadingChapter': 'Loading chapter…',
    'reader.strip': 'Long strip',
    'reader.single': 'Single page',
    'reader.double': 'Double page',
    'reader.width': 'Width',
    'reader.fitHeight': 'Fit height',
    'reader.fitWidth': 'Fit width',
    'reader.originalSize': 'Original size',
    'reader.retry': 'Retry images ({n})',
    'reader.original': '↗ Original',
    'reader.openOriginal': 'Open on original site ↗',
    'reader.prevChapter': '◀ Previous chapter',
    'reader.nextChapter': 'Next chapter ▶',
    'reader.latestChapterNote': 'Latest chapter — check for new ones from the series page.',

    // Preferences / Settings
    'prefs.title': 'Preferences',
    'prefs.subtitle': 'Customize language, reading defaults, automatic chapter checks, and library backups',
    'prefs.loading': 'Loading…',
    'prefs.saved': 'Preferences saved.',
    'prefs.readerUpdated': 'Reader defaults updated.',
    'prefs.langSection': 'Language & Sources',
    'prefs.langLabel': 'Interface & Browse language',
    'prefs.langNote':
      'Changes the app interface language and switches Browse/Search to popular sites in that language (EN: Asura, King of Shojo, MangaDex, Weeb Central… · FR: SushiScan, LelManga, MangaDex VF). Your Library always keeps all bookmarked series from both languages.',
    'prefs.readerSection': 'Reader Defaults',
    'prefs.readingLayout': 'Reading layout',
    'prefs.layoutStrip': 'Vertical Long-Strip',
    'prefs.layoutSingle': 'Single Page',
    'prefs.layoutDouble': 'Double Page',
    'prefs.stripWidth': 'Long-strip width',
    'prefs.pagedFit': 'Paged image fit',
    'prefs.fitHeight': 'Fit to screen height',
    'prefs.fitWidth': 'Fit to width',
    'prefs.fitOriginal': 'Original resolution',
    'prefs.doubleDir': 'Double-page direction',
    'prefs.rtlLabel': 'Right-to-Left (Manga mode)',
    'prefs.librarySection': 'Library & Updates',
    'prefs.autoCheck': 'Auto-check for new chapters',
    'prefs.manualOnly': 'Manual only',
    'prefs.every15': 'Every 15 minutes',
    'prefs.every30': 'Every 30 minutes',
    'prefs.every60': 'Every hour',
    'prefs.every180': 'Every 3 hours',
    'prefs.sourcePills': 'Browse source pills',
    'prefs.extraInAll': 'Keep extra sources grouped under "All sources"',
    'prefs.backupSection': 'Backup & Storage',
    'prefs.export': '⬇ Export Library (.json)',
    'prefs.importMerge': 'Import: Merge with current library',
    'prefs.importReplace': 'Import: Replace current library',
    'prefs.importBtn': '⬆ Import Backup',
    'prefs.clearCache': 'Clear Image Cache',
    'prefs.clearedCache': 'Cleared cached images ({n} files).',
    'prefs.imported': 'Imported {n} series ({mode}).',
    'prefs.importFailed': 'Import failed: {err}',
    'prefs.dataFolder': 'Library data folder',
    'prefs.dataFolderHint': 'Stored outside the app folder so your library is preserved when updating to new versions.',
    'update.banner': 'Manga Hub v{v} is available!',
    'update.installBtn': 'Update & Restart',
    'update.installing': 'Downloading update ({p}%)…',
    'update.restarting': 'Installing update & restarting…',
    'update.viewRelease': 'View release',
    'update.section': 'App Updates',
    'update.current': 'Installed version',
    'update.checkBtn': 'Check for updates',
    'update.checking': 'Checking…',
    'update.upToDate': 'You are on the latest version (v{v}).',
    'update.available': 'New version v{v} is ready to install.',
    'update.failed': 'Update check failed: {err}',
  },
  fr: {
    // Nav
    'nav.back': 'Retour',
    'nav.backTitle': 'Retour (Historique)',
    'nav.library': 'Bibliothèque',
    'nav.browse': 'Explorer',
    'nav.preferences': 'Préférences',

    // Library statuses
    'status.reading': 'En cours',
    'status.plan': 'À lire',
    'status.hold': 'En pause',
    'status.completed': 'Terminé',
    'status.dropped': 'Abandonné',

    // Series site statuses
    'siteStatus.Ongoing': 'En cours',
    'siteStatus.Completed': 'Terminé',
    'siteStatus.Hiatus': 'En pause',
    'siteStatus.Cancelled': 'Annulé',

    // Library page
    'lib.title': 'Bibliothèque',
    'lib.subtitle': 'Les séries avec de nouveaux chapitres non lus (< 1 semaine) apparaissent en premier',
    'lib.searchPlaceholder': 'Rechercher un titre ou alias…',
    'lib.sortLatest': 'Tri : Nouveaux & dernières sorties',
    'lib.sortUnread': 'Tri : Chapitres non lus',
    'lib.sortRead': 'Tri : Lus récemment',
    'lib.sortAdded': 'Tri : Date d’ajout',
    'lib.sortTitle': 'Tri : Titre (A–Z)',
    'lib.allSources': 'Toutes les sources',
    'lib.unreadOnly': 'Non lus uniquement',
    'lib.checking': 'Vérification…',
    'lib.checkNew': '↻ Vérifier les nouveaux chapitres',
    'lib.all': 'Tout',
    'lib.emptyPrefix': 'Rien ici pour le moment. Découvrez et ajoutez des séries depuis ',
    'lib.noCover': 'Aucune couverture',
    'lib.new': 'NOUVEAU',
    'lib.unread': 'non lu(s)',
    'lib.checkFailed': '⚠ Échec vérif.',
    'lib.caughtUp': 'À jour',
    'lib.readTo': 'Lu jusqu’au Ch. {n}',
    'lib.notStarted': 'Pas commencé',
    'lib.read': '✓ Lu',
    'lib.unreadShort': 'Non lu',
    'lib.continue': '▶ Continuer',
    'lib.startReading': '▶ Commencer',
    'lib.checkedMsg': '{checked} série(s) vérifiée(s){secs} · {newChapters} nouveau(x) chapitre(s){errors}',
    'lib.checkedErrors': ' · {n} erreur(s) (voir les pages de séries)',

    // Browse page
    'browse.title': 'Explorer',
    'browse.searchingSub': 'Recherche de « {q} » sur les sources françaises (dédoublonné par priorité)',
    'browse.latestSub': 'Dernières sorties et découverte sur les sources françaises',
    'browse.searchPlaceholder': 'Rechercher un titre sur les sources…',
    'browse.clear': 'Effacer',
    'browse.refresh': '↻ Actualiser',
    'browse.sources': 'Sources :',
    'browse.showing': '{shown} affichée(s) sur {total} série(s) unique(s)',
    'browse.sort.latest': 'Dernière mise à jour',
    'browse.sort.rating': 'Popularité / Note',
    'browse.sort.title': 'Titre (A–Z)',
    'browse.sort.chapters': 'Nombre de chapitres',
    'browse.filter.status': '+ Statut',
    'browse.filter.seriesStatus': 'Statut de la série',
    'browse.filter.type': '+ Type',
    'browse.filter.formatType': 'Format',
    'browse.filter.genres': '+ Genres',
    'browse.filter.genresHint': 'Genres ({n}) · Clic : +Inclure → -Exclure',
    'browse.filter.reset': 'Réinitialiser',
    'browse.filter.genrePlaceholder': 'Filtrer les genres (ex. Isekai, Action, Romance)…',
    'browse.filter.creator': '+ Auteur',
    'browse.filter.authorArtist': 'Auteur / Dessinateur',
    'browse.filter.creatorPlaceholder': 'Nom de l’auteur ou du studio…',
    'browse.filter.clearCreator': 'Effacer le filtre auteur',
    'browse.filter.minCh': '+ Chapitres min.',
    'browse.filter.minChTitle': 'Nombre minimum de chapitres',
    'browse.filter.any': 'Tous',
    'browse.filter.custom': 'Perso :',
    'browse.filter.hideBookmarked': 'Masquer les favoris',
    'browse.filter.clearAll': '✕ Tout effacer',
    'browse.active': 'Actifs :',
    'browse.activeStatus': 'Statut : {v}',
    'browse.activeType': 'Type : {v}',
    'browse.activeCreator': 'Auteur : {v}',
    'browse.activeChapters': '{n}+ chapitres',
    'browse.loading': 'Chargement des séries depuis les sources…',
    'browse.empty': 'Aucune série ne correspond aux filtres sur la page {page}.',
    'browse.searchNext': 'Chercher page suivante (Page {page})',
    'browse.resetActive': 'Réinitialiser les filtres',
    'browse.loadMoreSearch': 'Charger plus (Page {page})',
    'browse.loadMoreUpdates': 'Charger plus (Page {page})',
    'browse.allSources': 'Toutes les sources',
    'browse.allSourcesTooltip': 'Inclut {primary} principales + {extra} secondaires',
    'browse.allEnabledTooltip': 'Toutes les sources actives',

    // Feed card
    'card.loading': 'Chargement…',
    'card.inLibrary': 'Dans la bibliothèque',
    'card.alsoOn': 'Aussi sur :',
    'card.readArrow': 'Lire →',
    'card.bookmarked': '✓ Enregistré',
    'card.bookmark': '+ Ajouter',

    // Series page
    'series.loading': 'Chargement…',
    'series.upToDate': 'À jour',
    'series.newFound': '{n} nouveau(x) chapitre(s) trouvé(s)',
    'series.confirmDelete': 'Retirer de la bibliothèque et effacer la progression ?',
    'series.newCount': ' ({n} nouveau(x) <7j)',
    'series.caughtUpZero': 'À jour (0 non lu)',
    'series.totalChapters': '· {n} chapitres au total',
    'series.checkedAgo': ' · vérifié {ago}',
    'series.lastCheckFailed': 'Dernière vérification échouée : {err}',
    'series.rereadLatest': 'À jour · Relire le dernier',
    'series.continueReading': '▶ Continuer la lecture',
    'series.startReading': '▶ Commencer la lecture',
    'series.addToLibrary': '+ Ajouter à la bibliothèque',
    'series.openOnSite': '↗ Ouvrir sur le site',
    'series.resetProgress': 'Réinitialiser la progression',
    'series.delete': 'Supprimer',
    'series.aliases': 'Alias',
    'series.aliasesPlaceholder': 'Titres alternatifs séparés par des virgules',
    'series.save': 'Enregistrer',
    'series.siteAliases': 'Alias du site : {list}',
    'series.chaptersTitle': 'Chapitres ({n})',
    'series.filterChapters': 'Filtrer les chapitres…',
    'series.earlyAccess': '🔒 accès anticipé',
    'series.resume': 'reprendre',
    'series.markReadTitle': 'Marquer tout jusqu’ici comme lu',
    'series.markRead': 'marquer lu jusqu’ici',
    'series.openChapterTitle': 'Ouvrir le chapitre sur le site d’origine',

    // Reader
    'reader.series': '← Série',
    'reader.prev': '◀ Préc.',
    'reader.next': 'Suiv. ▶',
    'reader.loading': 'Chargement…',
    'reader.loadingChapter': 'Chargement du chapitre…',
    'reader.strip': 'Défilement vertical',
    'reader.single': 'Page simple',
    'reader.double': 'Double page',
    'reader.width': 'Largeur',
    'reader.fitHeight': 'Ajuster à la hauteur',
    'reader.fitWidth': 'Ajuster à la largeur',
    'reader.originalSize': 'Taille originale',
    'reader.retry': 'Réessayer images ({n})',
    'reader.original': '↗ Original',
    'reader.openOriginal': 'Ouvrir sur le site d’origine ↗',
    'reader.prevChapter': '◀ Chapitre précédent',
    'reader.nextChapter': 'Chapitre suivant ▶',
    'reader.latestChapterNote': 'Dernier chapitre — vérifiez les nouvelles sorties depuis la page de la série.',

    // Preferences / Settings
    'prefs.title': 'Préférences',
    'prefs.subtitle': 'Langue, options du lecteur, vérifications automatiques et sauvegardes',
    'prefs.loading': 'Chargement…',
    'prefs.saved': 'Préférences enregistrées.',
    'prefs.readerUpdated': 'Options du lecteur mises à jour.',
    'prefs.langSection': 'Langue et sources',
    'prefs.langLabel': 'Langue de l’interface et de recherche',
    'prefs.langNote':
      'Change la langue de l’application et bascule Explorer/Recherche sur des sites populaires dans cette langue (FR : SushiScan, LelManga, MangaDex VF · EN : Asura, King of Shojo, MangaDex, Weeb Central…). Votre bibliothèque conserve toujours toutes vos séries dans les deux langues.',
    'prefs.readerSection': 'Options du lecteur',
    'prefs.readingLayout': 'Mode de lecture',
    'prefs.layoutStrip': 'Défilement vertical (Webtoon)',
    'prefs.layoutSingle': 'Page simple',
    'prefs.layoutDouble': 'Double page',
    'prefs.stripWidth': 'Largeur du défilement',
    'prefs.pagedFit': 'Ajustement des pages',
    'prefs.fitHeight': 'Ajuster à la hauteur',
    'prefs.fitWidth': 'Ajuster à la largeur',
    'prefs.fitOriginal': 'Résolution originale',
    'prefs.doubleDir': 'Sens en double page',
    'prefs.rtlLabel': 'Droite à gauche (mode Manga)',
    'prefs.librarySection': 'Bibliothèque et mises à jour',
    'prefs.autoCheck': 'Vérification auto des chapitres',
    'prefs.manualOnly': 'Manuel uniquement',
    'prefs.every15': 'Toutes les 15 minutes',
    'prefs.every30': 'Toutes les 30 minutes',
    'prefs.every60': 'Toutes les heures',
    'prefs.every180': 'Toutes les 3 heures',
    'prefs.sourcePills': 'Boutons de sources dans Explorer',
    'prefs.extraInAll': 'Regrouper les sources secondaires dans « Toutes les sources »',
    'prefs.backupSection': 'Sauvegarde et stockage',
    'prefs.export': '⬇ Exporter la bibliothèque (.json)',
    'prefs.importMerge': 'Importer : Fusionner avec la bibliothèque',
    'prefs.importReplace': 'Importer : Remplacer la bibliothèque',
    'prefs.importBtn': '⬆ Importer une sauvegarde',
    'prefs.clearCache': 'Vider le cache d’images',
    'prefs.clearedCache': 'Cache d’images vidé ({n} fichiers).',
    'prefs.imported': '{n} série(s) importée(s) ({mode}).',
    'prefs.importFailed': 'Échec de l’import : {err}',
    'prefs.dataFolder': 'Dossier des données',
    'prefs.dataFolderHint': 'Stocké hors du dossier de l’application afin de conserver votre bibliothèque lors des mises à jour.',
    'update.banner': 'Manga Hub v{v} est disponible !',
    'update.installBtn': 'Mettre à jour et redémarrer',
    'update.installing': 'Téléchargement ({p}%)…',
    'update.restarting': 'Installation et redémarrage…',
    'update.viewRelease': 'Voir la release',
    'update.section': 'Mises à jour',
    'update.current': 'Version installée',
    'update.checkBtn': 'Vérifier les mises à jour',
    'update.checking': 'Vérification…',
    'update.upToDate': 'Vous avez déjà la dernière version (v{v}).',
    'update.available': 'La version v{v} est prête à être installée.',
    'update.failed': 'Échec de la vérification : {err}',
  },
};

interface LangContextValue {
  lang: Lang;
  setLang: (next: Lang) => Promise<void>;
  t: (key: string, vars?: Record<string, string | number>) => string;
  statusLabel: (status: LibStatus) => string;
}

const LangContext = createContext<LangContextValue | null>(null);

const initialLang = (): Lang => {
  try {
    return localStorage.getItem('ui-lang') === 'fr' ? 'fr' : 'en';
  } catch {
    return 'en';
  }
};

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    api
      .get<Record<string, unknown>>('/settings')
      .then((s) => {
        const remote: Lang = s['ui.language'] === 'fr' ? 'fr' : 'en';
        setLangState(remote);
        try {
          localStorage.setItem('ui-lang', remote);
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
  }, []);

  const setLang = useCallback(async (next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem('ui-lang', next);
    } catch {
      /* ignore */
    }
    await api.put('/settings', { 'ui.language': next }).catch(() => {});
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let str = DICT[lang][key] ?? DICT.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return str;
    },
    [lang],
  );

  const statusLabel = useCallback((status: LibStatus) => t(`status.${status}`), [t]);

  const value = useMemo(() => ({ lang, setLang, t, statusLabel }), [lang, setLang, t, statusLabel]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside LangProvider');
  return ctx;
}

/** Small crisp French flag badge rendered on French series in Library / Series / Browse. */
export function FrFlagBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="Français (VF)"
      className={`inline-flex items-center gap-1 rounded bg-neutral-950/90 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-neutral-100 ring-1 ring-white/15 backdrop-blur-sm ${className}`}
    >
      <svg className="h-2.5 w-3.5 shrink-0 rounded-[2px]" viewBox="0 0 18 12" aria-hidden="true">
        <rect width="6" height="12" x="0" fill="#0055A4" />
        <rect width="6" height="12" x="6" fill="#FFFFFF" />
        <rect width="6" height="12" x="12" fill="#EF4135" />
      </svg>
      <span>FR</span>
    </span>
  );
}
