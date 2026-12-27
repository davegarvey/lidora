import { eligibleArticles, normalizeReadMode, remainingNeighbour } from './articleFilter';
import type { ReadMode } from './articleFilter';
import { createSignal, createMemo, createContext, useContext, onCleanup } from 'solid-js';
import type { ParentComponent } from 'solid-js';
import { createStore } from 'solid-js/store';
import { listFeeds } from './db/feeds';
import { ARTICLE_LIST_LIMIT, getExistingItemIds, getItem, listSelectedItems, markRead, toggleStar as dbToggleStar } from './db/items';
import type { Feed, Item } from './db/types';
import { loadForYouLibrary } from './db/feed-ranking';
import { forgetShown } from './db/shown';
import { insertArrivals, rankForYou } from './articles/feedRanking';
import type { FeedRankingFeedback } from './articles/feedRanking';
import { pairingErrorMessage } from './sync/pairing';
import { leaveEntries, pushEntry, readerDepth, writeItemHistory, parseItemIdFromUrl, hashId, isStatsPath, itemIdFromHistoryState, parseSettingsPath, settingsUrl } from './routing';
import type { SettingsSection } from './routing';
import { getMeta, setMeta } from './db/meta';
import { reconcileItemFlags } from './db/flags';
import { addArrivals, countAbove, createIdleJump, normalizeNewArticles } from './arrivalsAbove';
import { DEFAULT_SETTINGS, DEFAULT_STATS_SORT, SIDEBAR_WIDTH_DEFAULT, SIDEBAR_WIDTH_MAX, SIDEBAR_WIDTH_MIN } from './db/types';
import type { AppSettings, StatsSortColumn, StatsSortDirection, StatsSortPreference, ThemePreference } from './db/types';
import { defaultArticleListWidth, isNarrowViewport, normalizeDesktopLayoutSettings, viewAfterScopeChange } from './desktopLayout';
import { mergePresentedRecords, reuseUnchangedRecords, pendingPresentation } from './libraryUpdates';

const SETTINGS_KEY = 'settings';

function currentViewportWidth(): number {
  return typeof window === 'undefined' ? 1440 : window.innerWidth;
}

function isStatsSortColumn(value: unknown): value is StatsSortColumn {
  return value === 'title'
    || value === 'totalSeen'
    || value === 'readOnce'
    || value === 'readRate'
    || value === 'expectedReads'
    || value === 'readIndex';
}

function isStatsSortDirection(value: unknown): value is StatsSortDirection {
  return value === 'asc' || value === 'desc';
}

function normalizeStatsSort(value: unknown): StatsSortPreference {
  if (typeof value !== 'object' || value === null) return DEFAULT_STATS_SORT;
  const candidate = value as { column?: unknown; direction?: unknown };
  if (!isStatsSortColumn(candidate.column) || !isStatsSortDirection(candidate.direction)) return DEFAULT_STATS_SORT;
  return { column: candidate.column, direction: candidate.direction };
}

function normalizeFeedRankingFeedback(value: unknown): Record<string, FeedRankingFeedback> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, FeedRankingFeedback] => (
    entry[1] === 'more' || entry[1] === 'less'
  )));
}

async function getSettings(): Promise<AppSettings> {
  const stored = await getMeta<Partial<AppSettings>>(SETTINGS_KEY, {});
  const sidebarWidth = typeof stored.sidebarWidth === 'number' && Number.isFinite(stored.sidebarWidth)
    ? stored.sidebarWidth
    : SIDEBAR_WIDTH_DEFAULT;
  const statsSort = normalizeStatsSort(stored.statsSort);
  const desktopLayout = normalizeDesktopLayoutSettings(stored, currentViewportWidth());
  const { automaticallyShowNewArticles: _legacy, ...current } = stored as Partial<AppSettings> & { automaticallyShowNewArticles?: unknown };
  return {
    ...DEFAULT_SETTINGS,
    ...current,
    newArticles: normalizeNewArticles(stored),
    sidebarWidth: Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, sidebarWidth)),
    ...desktopLayout,
    statsSort,
    articleReadMode: normalizeReadMode(stored.articleReadMode),
    articleOrder: stored.articleOrder === 'for-you' ? 'for-you' : 'latest',
    feedRankingFeedback: normalizeFeedRankingFeedback(stored.feedRankingFeedback),
  };
}

async function saveSettings(settings: AppSettings): Promise<void> {
  await setMeta(SETTINGS_KEY, settings);
}
import { OFFLINE_NOTICE, REFRESH_FAILED_NOTICE, REFRESH_NOTICE_MS, refreshNotice } from './feeds/refresh-notice';
import { refreshStaleFeeds, fetchNewFeeds, fetchingState, startScheduler, setOnRefresh, setOnLibraryActivity, setOnScheduledSync, setRefreshScopeProvider } from './feeds/scheduler';
import { clearServerCoverage } from './sync/coverage';
import { enqueueFlag, clearAllDirty, enqueueStatsIfSync, enqueueReadMarkerIfSync } from './sync/queue';
import { resetSyncStatus } from './sync/status';
import { scheduleFlush, flushNow } from './sync/push';
import { bootSync, pullIfStale, pullNow, settlePulls, triggerFirstTime } from './sync/init';
import { setOnSync, setOnSyncActivity } from './sync/merge';
import { getStoredSyncKey, isValidSyncKey, generateSyncKey, setStoredSyncKey, clearPendingRotation } from './sync/key';
import { redeemCode, register } from './sync/client';
import { rotateStoredSyncKey } from './sync/rotate';
import { subscribeFeed as subscribeFeedSvc, unsubscribeFeed as unsubscribeFeedSvc, updateFeedMeta, changeFeedUrl, type SubscribeInput } from './feeds/service';
import { refreshTargetForSelection } from './feeds/scope';
import { isIdle, onCatchup, clearActivityOnHide, lastActivityAt, markReturned } from './util/idle';
import { getFeedStats, getReadMarker } from './db/stats';
import { readMigrationState, setMigrationState, subscribeMigrationState } from './migration/source-lock';
import { stopScheduler } from './feeds/scheduler';
import { stopScheduledFlush } from './sync/push';

type ViewKind = 'river' | 'reading' | 'stats' | 'settings';

const OPEN_SETTINGS_STATE = { settingsFromApp: true } as const;
const SCHEDULED_PULL_INTERVAL_MS = 15 * 60_000;

function historyFlag(name: 'settingsFromApp' | 'settingsListBelow'): boolean {
  const current: unknown = history.state;
  return typeof current === 'object' && current !== null && (current as Record<string, unknown>)[name] === true;
}

function initialSettingsSection(): SettingsSection | null {
  if (typeof window === 'undefined') return null;
  return parseSettingsPath(window.location.pathname, { sync: true, syncKey: true })?.section ?? null;
}

function isSettingsLocation(): boolean {
  return typeof window !== 'undefined' && parseSettingsPath(window.location.pathname, { sync: true, syncKey: true }) !== null;
}
type ModalKind =
  | { kind: 'none' }
  | { kind: 'palette' }
  | { kind: 'shortcuts' }
  | { kind: 'add-feed' }
  | { kind: 'feed-editor'; feedId: string }
  | { kind: 'confirm'; title: string; message: string; hint?: string; confirmLabel: string; busyLabel?: string; danger?: boolean; onConfirm: () => void | Promise<void> };

export type PairResult =
  | { kind: 'success' }
  | { kind: 'failure'; code: string; message: string }
  | { kind: 'confirm'; code: string };

export interface AppState {
  view: ViewKind;
  /** The outcome of a `?pair=` link, shown once by the Devices section. */
  pairResult: PairResult | null;
  /** The Settings section on show; null shows the section list (Appearance on wide screens). */
  settingsPath: SettingsSection | null;
  /** The feed ID the river is currently scoped to; null = no feed scope. */
  riverScope: string | null;
  /** Active tag filters (OR semantics), preserved when narrowing to a feed. */
  activeTags: string[];
  /** "current" item being viewed in the reading view; null when in river. */
  currentItem: Item | null;
  sidebarOpen: boolean;
  sidebarHiddenDesktop: boolean;
  sidebarWidth?: number;
  articleListWidth: number;
  articleListWidthCustomized: boolean;
  focusMode: boolean;
  focusedIndex: number;
  /** When true, only starred items are shown. Orthogonal to riverScope/activeTags. */
  starredOnly: boolean;
  readMode: ReadMode;
  modal: ModalKind;
  /** Item ID to restore focus to when returning to the river. */
  returnToItemId: string | null;
}

export interface AppContext {
  state: AppState;
  setState: (patch: Partial<AppState>) => void;
  feeds: () => Feed[];
  feedMap: () => Map<string, Feed>;
  items: () => Item[];
  hasScopedItems: () => boolean;
  setReadMode: (mode: ReadMode) => Promise<void>;
  setArticleOrder: (order: 'latest' | 'for-you') => Promise<void>;
  setFeedRankingFeedback: (feedId: string, feedback: FeedRankingFeedback) => Promise<void>;
  allTags: () => string[];
  activeTagSet: () => Set<string>;
  settings: () => AppSettings;
  fetching: () => number;
  feedErrors: () => Record<string, string>;
  fetchingFeeds: () => Set<string>;
  hydrated: () => boolean;
  reloadFeeds: () => Promise<Feed[]>;
  reloadItems: (background?: boolean) => Promise<void>;
  setRiverScope: (feedId: string | null) => void;
  toggleTag: (tag: string) => void;
  clearTags: () => void;
  toggleStarFilter: () => void;
  openItem: (item: Item, replace?: boolean) => Promise<void>;
  closeReading: (fromHistory?: boolean) => Promise<void>;
  pendingUpdateLabel: () => string | null;
  pendingAnnouncement: () => string;
  refreshNotice: () => string;
  arrivalsAbove: () => number;
  goToArrivalsAbove: () => void;
  noteListInput: (kind: 'scroll' | 'other') => void;
  recomputeArrivalsAbove: () => void;
  showPendingUpdates: () => Promise<void>;
  libraryUpdating: () => boolean;
  toggleSidebar: () => void;
  toggleSidebarDesktop: () => void;
  openModal: (modal: ModalKind) => void;
  closeModal: () => void;
  jumpTo: (offset: number) => void;
  refreshSelected: () => Promise<void>;
  refreshFeeds: (feedIds: readonly string[]) => Promise<void>;
  retryFeed: (feedId: string) => Promise<void>;
  saveSettingsPatch: (patch: Partial<AppSettings>) => Promise<void>;
  enableSync: () => Promise<void>;
  disableSync: () => Promise<void>;
  pairSyncWithKey: (key: string) => Promise<void>;
  regenerateSyncKey: () => Promise<void>;
  syncNow: () => Promise<void>;
  syncKey: () => string | null;
  subscribeFeed: (input: SubscribeInput, options?: { fetchNow?: boolean }) => Promise<void>;
  unsubscribeFeed: (feedId: string) => Promise<void>;
  updateFeedMeta: (feedId: string, meta: { title?: string; tags?: string[] }) => Promise<void>;
  changeFeedUrl: (feedId: string, newUrl: string) => Promise<void>;
  updateFeedTags: (feedId: string, tags: string[]) => Promise<void>;
  markReadAndSync: (item: Item, read: boolean) => Promise<void>;
  toggleStar: (item: Item) => Promise<void>;
  statsRevision: () => number;
  openStats: () => void;
  openSettings: (section?: SettingsSection | null) => void;
  selectSettingsSection: (section: SettingsSection | null) => void;
  closeSettings: () => void;
}

const Ctx = createContext<AppContext>();

export const useApp = (): AppContext => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};

export const AppProvider: ParentComponent = (props) => {
  let migrationPaused = readMigrationState() !== 'idle';
  const stopMigrationSubscription = subscribeMigrationState((state) => {
    if (state !== 'idle') {
      migrationPaused = true;
      stopScheduler();
      stopScheduledFlush();
    } else if (migrationPaused && (window.location.hostname === 'lidora.app' || (import.meta.env.DEV && window.location.port === '8788'))) {
      window.location.reload();
    }
  });
  onCleanup(stopMigrationSubscription);
  const [state, setStateInternal] = createStore<AppState>({
    view: typeof window !== 'undefined' && isStatsPath(window.location.pathname) ? 'stats' : isSettingsLocation() ? 'settings' : 'river',
    pairResult: null,
    settingsPath: initialSettingsSection(),
    riverScope: null,
    activeTags: [],
    currentItem: null,
    sidebarOpen: false,
    sidebarHiddenDesktop: false,
    sidebarWidth: SIDEBAR_WIDTH_DEFAULT,
    articleListWidth: defaultArticleListWidth(currentViewportWidth()),
    articleListWidthCustomized: false,
    focusMode: false,
    focusedIndex: -1,
    starredOnly: false,
    readMode: 'all',
    modal: { kind: 'none' },
    returnToItemId: null,
  });

  const setState = (patch: Partial<AppState>) => setStateInternal(patch as Partial<AppState>);

  if (typeof window !== 'undefined') {
    const updateDefaultArticleListWidth = () => {
      if (!state.articleListWidthCustomized) {
        setState({ articleListWidth: defaultArticleListWidth(window.innerWidth) });
      }
    };
    window.addEventListener('resize', updateDefaultArticleListWidth);
    onCleanup(() => window.removeEventListener('resize', updateDefaultArticleListWidth));
  }

  const [feeds, setFeeds] = createSignal<Feed[]>([]);
  const [manualFetching, setManualFetching] = createSignal(0);
  const feedMap = createMemo(() => new Map(feeds().map((f) => [f.id, f])));
  const allTags = createMemo(() => {
    const seen = new Set<string>();
    for (const f of feeds()) {
      for (const t of f.tags ?? []) seen.add(t);
    }
    return [...seen];
  });
  const activeTagSet = createMemo(() => new Set(state.activeTags));
  const [storedItems, setItems] = createSignal<Item[]>([]);
  const [pendingUpdateLabel, setPendingUpdateLabel] = createSignal<string | null>(null);
  const [pendingAnnouncement, setPendingAnnouncement] = createSignal('');
  const [libraryUpdating, setLibraryUpdating] = createSignal(false);
  let candidateItems: Item[] | null = null;
  const updatePendingLabel = (label: string | null) => {
    if (!pendingUpdateLabel() && label) setPendingAnnouncement(label);
    if (!label) setPendingAnnouncement('');
    setPendingUpdateLabel(label);
  };
  const [arrivalsAbove, setArrivalsAbove] = createSignal(0);
  let unseenArrivals = new Set<string>();
  let ignoreScrollInputUntil = 0;
  let recomputeFrame: number | null = null;
  const arrivalsMode = () => settings().newArticles ?? 'wait';
  const scrollRiverToTop = () => {
    ignoreScrollInputUntil = Date.now() + 150;
    document.querySelector<HTMLElement>('.river')?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };
  const idleJump = createIdleJump({
    ready: () => state.view === 'river' && document.visibilityState !== 'hidden',
    run: () => {
      scrollRiverToTop();
      clearArrivals();
    },
  });
  function clearArrivals() {
    unseenArrivals = new Set();
    idleJump.cancel();
    if (arrivalsAbove() > 0) setPendingAnnouncement('');
    setArrivalsAbove(0);
  }
  const recomputeArrivalsNow = () => {
    if (unseenArrivals.size === 0) {
      if (arrivalsAbove() !== 0) setArrivalsAbove(0);
      return;
    }
    const river = document.querySelector<HTMLElement>('.river');
    if (!river || document.visibilityState === 'hidden' || river.getBoundingClientRect().height === 0) return;
    const header = river.querySelector<HTMLElement>('.river-header');
    const headerBottom = header && getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().bottom : 0;
    const viewportTop = Math.max(river.getBoundingClientRect().top, headerBottom);
    const rows = [...river.querySelectorAll<HTMLElement>('[data-item-id]')].map((row) => ({ id: row.dataset.itemId ?? '', bottom: row.getBoundingClientRect().bottom }));
    const { count, remaining } = countAbove(unseenArrivals, rows, viewportTop, river.scrollTop);
    unseenArrivals = remaining;
    const previous = arrivalsAbove();
    if (count === previous) return;
    if (previous === 0 && count > 0) setPendingAnnouncement(`${count} new articles above`);
    else if (count === 0) setPendingAnnouncement('');
    setArrivalsAbove(count);
    if (count === 0) idleJump.cancel();
  };
  const recomputeArrivalsAbove = () => {
    if (unseenArrivals.size === 0 && arrivalsAbove() === 0) return;
    if (typeof requestAnimationFrame !== 'function') {
      recomputeArrivalsNow();
      return;
    }
    if (recomputeFrame !== null) return;
    recomputeFrame = requestAnimationFrame(() => {
      recomputeFrame = null;
      recomputeArrivalsNow();
    });
  };
  const noteListInput = (kind: 'scroll' | 'other') => {
    if (kind === 'scroll' && Date.now() < ignoreScrollInputUntil) return;
    idleJump.noteInput();
  };
  const goToArrivalsAbove = () => {
    scrollRiverToTop();
    clearArrivals();
    queueMicrotask(() => document.querySelector<HTMLElement>('[data-item-idx] button, .river-empty button')?.focus());
  };
  let requestedRevision = 0;
  let forcePublishThrough = 0;
  let activityStartedAt = 0;
  let activityVisibleAt = 0;
  let activityCount = 0;
  let activityGeneration = 0;
  let activityDelay: ReturnType<typeof setTimeout> | null = null;
  let activityVisible = false;
  const beginLibraryActivity = () => {
    activityCount += 1;
    if (activityCount === 1) {
      activityGeneration += 1;
      activityStartedAt = Date.now();
      activityDelay = setTimeout(() => {
        activityVisible = true;
        activityVisibleAt = Date.now();
        setLibraryUpdating(true);
      }, 300);
    }
  };
  const endLibraryActivity = async () => {
    activityCount = Math.max(0, activityCount - 1);
    if (activityCount > 0 || !activityStartedAt) return;
    const generation = activityGeneration;
    if (activityDelay) clearTimeout(activityDelay);
    activityDelay = null;
    if (activityVisible) await new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, 300 - (Date.now() - activityVisibleAt))));
    if (activityCount > 0 || generation !== activityGeneration) return;
    activityStartedAt = 0;
    activityVisible = false;
    setLibraryUpdating(false);
  };
  const [hasScopedItems, setHasScopedItems] = createSignal(false);
  const items = createMemo(() => {
    const scope = refreshTargetForSelection(feeds(), state.riverScope, state.activeTags);
    return eligibleArticles(storedItems().filter((item) => scope.has(item.feedId)), state.readMode, state.starredOnly, state.view === 'reading' ? state.currentItem?.id ?? null : null);
  });
  /** True once the boot sequence has finished reading feeds/items from IndexedDB. */
  const [hydrated, setHydrated] = createSignal(false);
  let disposed = false;
  let awaySince = 0;
  const catchUpFeeds = async (pullThresholdMs: number) => {
    await pullIfStale(pullThresholdMs).catch(() => undefined);
    if (disposed) return;
    await refreshStaleFeeds({ catchUp: true });
  };
  const onVisibilityChange = async () => {
    if (disposed) return;
    if (document.visibilityState === 'hidden') {
      awaySince = isIdle() ? lastActivityAt() : Date.now();
      clearActivityOnHide();
    } else if (document.visibilityState === 'visible') {
      markReturned();
      idleJump.recheck();
      recomputeArrivalsAbove();
    }
    if (document.visibilityState === 'visible' && readMigrationState() === 'idle') {
      const away = Date.now() - awaySince;
      if (away > 5 * 60_000) {
        await reloadFeeds();
        if (disposed) return;
        await reloadItems(true);
        if (disposed) return;
        await catchUpFeeds(30_000);
      }
    }
  };
  const onOnline = () => {
    if (disposed || readMigrationState() !== 'idle') return;
    if (document.visibilityState === 'hidden' || isIdle()) void pullIfStale(120_000).catch(() => undefined);
    else void catchUpFeeds(120_000);
  };
  let stopCatchup: (() => void) | null = null;
  onCleanup(() => {
    disposed = true;
    idleJump.cancel();
    if (recomputeFrame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(recomputeFrame);
    stopCatchup?.();
    setOnScheduledSync(null);
    setRefreshScopeProvider(null);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
    if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
  });
  const [statsRevision, setStatsRevision] = createSignal(0);
  const [settings, setSettings] = createSignal<AppSettings>({
    theme: 'system',
    highContrast: false,
    lastRefreshRunAt: null,
    lastFeedUrl: null,
    statsSort: { ...DEFAULT_STATS_SORT },
  });
  const reconcileAfterLocalAction: { run?: (background: boolean) => Promise<void> } = {};

  const markReadAndSync = async (item: Item, read: boolean) => {
    await markRead(item.id, read);
    if (!read) await forgetShown(item.id);
    setItems(storedItems().map((i) => i.id === item.id ? { ...i, read } : i));
    const now = Date.now();
    enqueueFlag({
      itemId: item.id,
      feedId: item.feedId,
      read: read ? 1 : 0,
      readAt: now,
      starred: item.starred ? 1 : 0,
      starredAt: now,
    });
    if (read) {
      const [stats, marker] = await Promise.all([getFeedStats(item.feedId), getReadMarker(item.id)]);
      if (stats) {
        await enqueueStatsIfSync({
          feedId: item.feedId,
          totalSeen: stats.totalSeen,
          feedUrl: stats.url,
          title: stats.title,
        });
      }
      if (marker?.acknowledged === 0) {
        await enqueueReadMarkerIfSync({ itemId: marker.id, feedId: marker.feedId });
      }
    }
    scheduleFlush();
    if (state.view !== 'reading') await reconcileAfterLocalAction.run?.(items().length > 0);
  };

  const toggleStarAndSync = async (item: Item) => {
    await dbToggleStar(item.id);
    const starred = !item.starred;
    setItems(storedItems().map((i) => i.id === item.id ? { ...i, starred } : i));
    const now = Date.now();
    enqueueFlag({
      itemId: item.id,
      feedId: item.feedId,
      read: item.read ? 1 : 0,
      readAt: now,
      starred: starred ? 1 : 0,
      starredAt: now,
    });
    scheduleFlush();
  };

  const reloadFeeds = async () => {
    const previousFeeds = feeds();
    const previousScope = state.riverScope;
    const previousScopedFeed = previousScope
      ? previousFeeds.find((feed) => feed.id === previousScope)
      : undefined;
    const previousItem = state.currentItem;
    const previousItemFeed = previousItem
      ? previousFeeds.find((feed) => feed.id === previousItem.feedId)
      : undefined;
    const next = await listFeeds();
    if (disposed) return next;
    setFeeds(next);
    const feedForPrevious = (feed: Feed | undefined): Feed | undefined =>
      feed?.url ? next.find((candidate) => candidate.url === feed.url) : undefined;
    if (previousScope != null && !next.some((feed) => feed.id === previousScope)) {
      setState({ riverScope: feedForPrevious(previousScopedFeed)?.id ?? null });
    }
    const replacementFeed = feedForPrevious(previousItemFeed);
    if (previousItem && replacementFeed && replacementFeed.id !== previousItem.feedId) {
      const replacementId = `${replacementFeed.id}::${previousItem.guid}`;
      const replacementItem = { ...previousItem, id: replacementId, feedId: replacementFeed.id };
      setState({ currentItem: replacementItem, returnToItemId: replacementId });
      if (state.view === 'reading') writeItemHistory(replacementItem, true);
    }
    setStatsRevision((revision) => revision + 1);
    return next;
  };

  let reloadItemsPromise: Promise<void> | null = null;
  let publishedSelection: string | null = null;
  let knownForYou: Set<string> | null = null;
  let finishFrameWait: (() => void) | null = null;
  onCleanup(() => finishFrameWait?.());
  const reloadItems = async (background = false) => {
    if (disposed) return;
    requestedRevision += 1;
    if (!background) forcePublishThrough = requestedRevision;
    if (reloadItemsPromise) return reloadItemsPromise;
    const reload = (async () => {
      beginLibraryActivity();
      do {
        const revision = requestedRevision;
        const scope = state.riverScope;
        const tags = [...state.activeTags];
        const mode = state.readMode;
        const starred = state.starredOnly;
        const articleOrder = settings().articleOrder ?? 'latest';
        const rankingFeedback = settings().feedRankingFeedback ?? {};
        const selectedFeedIds = refreshTargetForSelection(feeds(), scope, tags);
        const forYou = articleOrder === 'for-you'
          ? await loadForYouLibrary({
            feedIds: selectedFeedIds,
            subscribedFeedIds: new Set(feeds().map((feed) => feed.id)),
            starredOnly: starred,
          })
          : null;
        if (disposed) return;
        const result = forYou
          ? {
            items: rankForYou(forYou.candidates, { preferences: forYou.preferences, shown: forYou.shown, feedback: rankingFeedback }, ARTICLE_LIST_LIMIT),
            hasStoredItems: forYou.hasStoredItems,
          }
          : await listSelectedItems({
            feedIds: selectedFeedIds,
            unreadOnly: mode === 'unread' && !starred,
            starredOnly: starred,
          });
        if (disposed) return;
        if (revision !== requestedRevision) continue;
        if (scope !== state.riverScope || mode !== state.readMode || starred !== state.starredOnly || articleOrder !== (settings().articleOrder ?? 'latest') || rankingFeedback !== settings().feedRankingFeedback || tags.join('\0') !== state.activeTags.join('\0')) continue;
        const existingIds = await getExistingItemIds(storedItems().map((item) => item.id));
        if (disposed) return;
        if (revision !== requestedRevision) continue;
        if (existingIds.size !== storedItems().length) setItems(storedItems().filter((item) => existingIds.has(item.id)));
        const river = document.querySelector<HTMLElement>('.river');
        const visibleRows = [...(river?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [])];
        const riverBounds = river?.getBoundingClientRect();
        const selection = JSON.stringify([scope, tags, mode, starred, articleOrder]);
        const selectionChanged = publishedSelection !== null && publishedSelection !== selection;
        const riverTop = riverBounds?.top ?? 0;
        const anchor = visibleRows.find((row) => row.getBoundingClientRect().bottom > riverTop);
        const anchorId = anchor?.dataset.itemId;
        const anchorOffset = anchor ? anchor.getBoundingClientRect().top - riverTop : null;
        const previousList = items();
        const previousAnchorIndex = anchorId ? previousList.findIndex((item) => item.id === anchorId) : -1;
        const focusedRow = document.activeElement instanceof Element ? document.activeElement.closest<HTMLElement>('[data-item-id]') : null;
        const focusedControl = focusedRow ? [...focusedRow.querySelectorAll('button')].findIndex((button) => button === document.activeElement) : -1;
        const focusedId = focusedRow?.dataset.itemId
          ?? previousList[state.focusedIndex]?.id;
        setHasScopedItems(result.hasStoredItems);
        if (forYou && knownForYou && background && revision > forcePublishThrough && !selectionChanged && items().length > 0) {
          const presented = mergePresentedRecords(storedItems(), [...forYou.records.values()]);
          const retainedId = state.view === 'reading' ? state.currentItem?.id ?? null : null;
          result.items = eligibleArticles(insertArrivals(presented, result.items, knownForYou), mode, starred, retainedId).slice(0, ARTICLE_LIST_LIMIT);
        }
        const retained = state.view === 'reading' ? storedItems().find((item) => item.id === state.currentItem?.id) : undefined;
        if (retained && !result.items.some((item) => item.id === retained.id) && refreshTargetForSelection(feeds(), scope, tags).has(retained.feedId)) {
          const position = storedItems().findIndex((item) => item.id === retained.id);
          result.items.splice(Math.min(position, result.items.length), 0, retained);
        }
        const current = items();
        const defer = background && revision > forcePublishThrough && current.length > 0 && arrivalsMode() === 'wait';
        if (defer) {
          candidateItems = result.items;
          const pendingLabel = pendingPresentation(current, result.items, ARTICLE_LIST_LIMIT);
          setItems(reuseUnchangedRecords(storedItems(), mergePresentedRecords(storedItems(), result.items)));
          updatePendingLabel(pendingLabel);
          if (!pendingLabel) candidateItems = null;
        } else {
          const automatic = background && revision > forcePublishThrough && current.length > 0 && arrivalsMode() !== 'wait';
          const revealTop = selectionChanged || (river?.scrollTop ?? 0) <= 0;
          setItems(reuseUnchangedRecords(storedItems(), result.items));
          publishedSelection = selection;
          knownForYou = forYou ? new Set([...forYou.records.keys(), ...result.items.map((item) => item.id)]) : null;
          candidateItems = null;
          updatePendingLabel(null);
          const unseenBefore = unseenArrivals.size;
          if (automatic) unseenArrivals = addArrivals(unseenArrivals, previousList.map((item) => item.id), result.items.map((item) => item.id));
          else clearArrivals();
          const addedArrivals = unseenArrivals.size > unseenBefore;
          const resultIds = new Set(result.items.map((item) => item.id));
          let restoreAnchorId = anchorId && resultIds.has(anchorId) && !revealTop ? anchorId : undefined;
          if (!restoreAnchorId && !revealTop && previousAnchorIndex >= 0) {
            for (let distance = 1; distance < previousList.length && !restoreAnchorId; distance += 1) {
              for (const neighborIndex of [previousAnchorIndex - distance, previousAnchorIndex + distance]) {
                const neighbor = previousList[neighborIndex];
                if (neighbor && resultIds.has(neighbor.id)) { restoreAnchorId = neighbor.id; break; }
              }
            }
          }
          if (selectionChanged && river) {
            ignoreScrollInputUntil = Date.now() + 150;
            river.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }
          const previousFocusIndex = focusedId ? previousList.findIndex((item) => item.id === focusedId) : -1;
          let restoreFocusId = focusedId && resultIds.has(focusedId) ? focusedId : undefined;
          if (!restoreFocusId && previousFocusIndex >= 0) {
            for (let distance = 1; distance < previousList.length && !restoreFocusId; distance += 1) {
              for (const neighborIndex of [previousFocusIndex - distance, previousFocusIndex + distance]) {
                const neighbor = previousList[neighborIndex];
                if (neighbor && resultIds.has(neighbor.id)) { restoreFocusId = neighbor.id; break; }
              }
            }
          }
          const restoreOffset = restoreAnchorId === anchorId ? anchorOffset : riverTop;
          if (state.view !== 'reading' && typeof requestAnimationFrame === 'function' && document.visibilityState !== 'hidden') {
            await new Promise<void>((resolve) => {
              let settled = false;
              const finish = () => {
                if (settled) return;
                settled = true;
                finishFrameWait = null;
                clearTimeout(frameFallback);
                document.removeEventListener('visibilitychange', onFrameVisibility);
                resolve();
              };
              const restore = () => {
                if ((!restoreAnchorId && !restoreFocusId) || document.visibilityState === 'hidden') return;
                const nextRiver = document.querySelector<HTMLElement>('.river');
                const nextAnchor = [...(nextRiver?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [])].find((row) => row.dataset.itemId === restoreAnchorId);
                if (restoreFocusId && focusedRow) [...(nextRiver?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [])].find((row) => row.dataset.itemId === restoreFocusId)?.querySelectorAll<HTMLElement>('button')[Math.max(0, focusedControl)]?.focus({ preventScroll: true });
                if (restoreFocusId) setState({ focusedIndex: result.items.findIndex((item) => item.id === restoreFocusId) });
                if (nextRiver && nextAnchor && restoreOffset !== null) ignoreScrollInputUntil = Date.now() + 150;
                if (nextRiver && nextAnchor && restoreOffset !== null) nextRiver.scrollTo({ top: nextRiver.scrollTop + nextAnchor.getBoundingClientRect().top - nextRiver.getBoundingClientRect().top - restoreOffset, behavior: 'instant' as ScrollBehavior });
              };
              const onFrameVisibility = () => { if (document.visibilityState === 'hidden') finish(); };
              const frameFallback = setTimeout(finish, 1000);
              document.addEventListener('visibilitychange', onFrameVisibility);
              finishFrameWait = finish;
              requestAnimationFrame(() => {
                if (settled) return;
                restore();
                requestAnimationFrame(finish);
              });
            });
            if (disposed) return;
          }
          if (automatic) {
            recomputeArrivalsNow();
            if (arrivalsMode() === 'top' && addedArrivals && state.view === 'river' && arrivalsAbove() > 0) idleJump.arm();
          }
        }
        if (revision === requestedRevision) break;
      } while (true);
    })();
    reloadItemsPromise = reload;
    try {
      await reload;
    } finally {
      if (reloadItemsPromise === reload) reloadItemsPromise = null;
      await endLibraryActivity();
    }
  };
  reconcileAfterLocalAction.run = reloadItems;

  const showPendingUpdates = async () => {
    await reloadItems(false);
    if (disposed) return;
    document.querySelector<HTMLElement>('.river')?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    queueMicrotask(() => document.querySelector<HTMLElement>('[data-item-idx] button, .river-empty button')?.focus());
  };

  const setReadMode = async (mode: ReadMode) => {
    setState({ readMode: mode, focusedIndex: -1 });
    await saveSettingsPatch({ articleReadMode: mode });
    await reloadItems();
  };

  const setArticleOrder = async (order: 'latest' | 'for-you') => {
    if ((settings().articleOrder ?? 'latest') === order) return;
    setState({ focusedIndex: -1 });
    await saveSettingsPatch({ articleOrder: order });
    await reloadItems();
  };

  const setFeedRankingFeedback = async (feedId: string, feedback: FeedRankingFeedback) => {
    const current = settings().feedRankingFeedback ?? {};
    const next = { ...current };
    if (current[feedId] === feedback) delete next[feedId];
    else next[feedId] = feedback;
    await saveSettingsPatch({ feedRankingFeedback: next });
    await reloadItems();
  };

  const setRiverScope = (feedId: string | null) => {
    if (state.view === 'stats' || state.view === 'settings') pushEntry(null, '/');
    const view = viewAfterScopeChange(state.view, typeof window === 'undefined' ? 0 : window.innerWidth);
    setState({ riverScope: feedId, activeTags: feedId === null ? [] : state.activeTags, focusedIndex: -1, view });
  };

  const openStats = () => {
    const hadRiverSelection = state.riverScope !== null || state.activeTags.length > 0;
    if (state.view !== 'stats') pushEntry(null, '/stats');
    setState({
      view: 'stats',
      riverScope: null,
      activeTags: [],
      currentItem: null,
      sidebarOpen: false,
      focusedIndex: -1,
    });
    if (hadRiverSelection) void reloadItems();
  };

  const openSettings = (section: SettingsSection | null = null) => {
    if (state.view === 'settings') {
      setState({ sidebarOpen: false });
      if (section !== state.settingsPath) selectSettingsSection(section);
      return;
    }
    const focused = state.view === 'river' ? items()[state.focusedIndex] : undefined;
    pushEntry(OPEN_SETTINGS_STATE, settingsUrl(section));
    setState({
      view: 'settings',
      settingsPath: section,
      currentItem: null,
      sidebarOpen: false,
      returnToItemId: focused?.id ?? state.returnToItemId,
    });
  };

  const selectSettingsSection = (section: SettingsSection | null) => {
    if (state.view !== 'settings') return;
    if (section === null) {
      if (historyFlag('settingsListBelow')) {
        leaveEntries(1);
        return;
      }
      history.replaceState({ settingsFromApp: historyFlag('settingsFromApp') }, '', settingsUrl(null));
    } else if (isNarrowViewport() && state.settingsPath === null) {
      pushEntry({ settingsFromApp: historyFlag('settingsFromApp'), settingsListBelow: true }, settingsUrl(section));
    } else {
      history.replaceState({ settingsFromApp: historyFlag('settingsFromApp') }, '', settingsUrl(section));
    }
    setState({ settingsPath: section });
  };

  const closeSettings = () => {
    if (state.view !== 'settings') return;
    if (historyFlag('settingsFromApp')) {
      leaveEntries(1);
      return;
    }
    history.replaceState(null, '', '/');
    setState({ view: 'river', settingsPath: null });
  };

  const toggleTag = (tag: string) => {
    if (state.view === 'stats' || state.view === 'settings') pushEntry(null, '/');
    const view = viewAfterScopeChange(state.view, typeof window === 'undefined' ? 0 : window.innerWidth);
    const current = state.activeTags;
    const idx = current.indexOf(tag);
    if (idx >= 0) {
      const next = current.filter((t) => t !== tag);
      setState({ activeTags: next, riverScope: null, focusedIndex: -1, view });
      void reloadItems();
    } else {
      setState({ activeTags: [...current, tag], riverScope: null, focusedIndex: -1, view });
      void reloadItems();
    }
  };

  const toggleStarFilter = () => {
    setState({ starredOnly: !state.starredOnly, focusedIndex: -1 });
    void reloadItems();
  };

  const clearTags = () => {
    if (state.activeTags.length === 0) return;
    setState({ activeTags: [], focusedIndex: -1 });
    void reloadItems();
  };

  const openItem = async (item: Item, replace = false) => {
    idleJump.cancel();
    const idx = items().findIndex((i) => i.id === item.id);
    const depth = replace || state.view === 'reading' ? readerDepth() : 0;
    const listBelow = state.view === 'river' || depth > 0;
    setState({ view: 'reading', currentItem: item, sidebarOpen: false, returnToItemId: item.id, focusedIndex: idx });
    writeItemHistory(item, replace, replace || !listBelow ? depth : depth + 1);
    if (!item.read) {
      await markReadAndSync(item, true);
    }
    if (state.readMode === 'unread' && !state.starredOnly) {
      await reloadItems(true);
      setState({ focusedIndex: items().findIndex((entry) => entry.id === item.id) });
    }
  };

  const closeReading = async (fromHistory = false) => {
    const previous = items();
    const openedId = state.currentItem?.id;
    setState({ view: 'river', currentItem: null, returnToItemId: null });
    if (!fromHistory) {
      const depth = readerDepth();
      if (depth > 0) leaveEntries(depth);
      else history.replaceState(null, '', '/');
    }
    try {
      await reloadItems(true);
      if (openedId) {
        const neighbour = remainingNeighbour(previous, items(), openedId);
        setState({ returnToItemId: neighbour, focusedIndex: neighbour ? items().findIndex((item) => item.id === neighbour) : -1 });
      }
    } catch {
      // reload failure is non-fatal
    }
  };

  const toggleSidebar = () => setState({ sidebarOpen: !state.sidebarOpen, sidebarHiddenDesktop: false });
  const toggleSidebarDesktop = () =>
    setState({ sidebarHiddenDesktop: !state.sidebarHiddenDesktop });

  const openModal = (modal: ModalKind) => setState({ modal });
  const closeModal = () => setState({ modal: { kind: 'none' } });

  const jumpTo = (offset: number) => {
    const list = items();
    if (list.length === 0) return;
    let idx = state.focusedIndex;
    if (idx < 0) {
      const els = document.querySelectorAll<HTMLElement>('[data-item-idx]');
      let closest = 0;
      let closestDist = Infinity;
      const viewportCenter = window.innerHeight / 2;
      els.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const dist = Math.abs(rect.top + rect.height / 2 - viewportCenter);
        const itemIdx = parseInt(el.dataset.itemIdx ?? '0');
        if (dist < closestDist) {
          closestDist = dist;
          closest = itemIdx;
        }
      });
      idx = closest;
    }
    const next = Math.max(0, Math.min(list.length - 1, idx + offset));
    setState({ focusedIndex: next });
  };

  const [notice, setNotice] = createSignal('');
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  const showNotice = (message: string) => {
    clearTimeout(noticeTimer);
    if (disposed) return;
    setNotice(message);
    if (message) noticeTimer = setTimeout(() => setNotice(''), REFRESH_NOTICE_MS);
  };
  onCleanup(() => clearTimeout(noticeTimer));

  let manualRefreshTail = Promise.resolve();
  let activeManualRefresh: Promise<void> | null = null;
  let manualRefreshDepth = 0;

  const performManualRefresh = async (target: ReadonlySet<string>, requested: boolean, ignoreRetry: boolean): Promise<void> => {
    beginLibraryActivity();
    manualRefreshDepth++;
    let refreshError: unknown = null;
    let reloadError: unknown = null;
    let refreshFailed = false;
    let reloadFailed = false;
    try {
      if (requested) {
        showNotice('');
        if (navigator.onLine === false) {
          if (target.size > 0) showNotice(OFFLINE_NOTICE);
          return;
        }
        try {
          await pullNow();
        } catch {
          // Sync server unreachable — continue with local feeds only.
        }
      }
      try {
        await refreshStaleFeeds({ forceAll: true, target, ignoreRetry });
      } catch (error) {
        refreshError = error;
        refreshFailed = true;
      }
      try {
        await reloadFeeds();
      } catch (error) {
        reloadError = error;
        reloadFailed = true;
      }
      try {
        await reloadItems();
      } catch (error) {
        if (!reloadFailed) {
          reloadError = error;
          reloadFailed = true;
        }
      }
      if (requested) {
        const failure = refreshFailed ? REFRESH_FAILED_NOTICE : refreshNotice(feeds(), target);
        showNotice(failure && navigator.onLine === false ? OFFLINE_NOTICE : failure);
      }
      if (refreshFailed) throw refreshError;
      if (reloadFailed) throw reloadError;
    } finally {
      manualRefreshDepth = Math.max(0, manualRefreshDepth - 1);
      setManualFetching((n) => Math.max(0, n - 1));
      await endLibraryActivity();
    }
  };

  const enqueueManualRefresh = (target: ReadonlySet<string>, requested: boolean, coalesce: boolean, ignoreRetry = false): Promise<void> => {
    if (coalesce && activeManualRefresh) return activeManualRefresh;
    setManualFetching((n) => n + 1);
    const operation = manualRefreshTail.then(() => performManualRefresh(target, requested, ignoreRetry));
    manualRefreshTail = operation.catch(() => {});
    activeManualRefresh = operation;
    void operation.then(
      () => { if (activeManualRefresh === operation) activeManualRefresh = null; },
      () => { if (activeManualRefresh === operation) activeManualRefresh = null; },
    );
    return operation;
  };

  const refreshSelected = () => enqueueManualRefresh(
    refreshTargetForSelection(feeds(), state.riverScope, state.activeTags),
    true,
    true,
  );

  const refreshFeeds = (feedIds: readonly string[]) => enqueueManualRefresh(new Set(feedIds), false, false);

  const retryFeed = (feedId: string) => enqueueManualRefresh(new Set([feedId]), false, false, true);

  const reloadBoth = async () => {
    await reloadFeeds();
    const availableFeeds = new Set(feeds().map((feed) => feed.id));
    const retainedItems = storedItems().filter((item) => availableFeeds.has(item.feedId));
    if (retainedItems.length !== storedItems().length) setItems(retainedItems);
    await reloadItems(true);
  };

  const toggleStar = async (item: Item) => {
    await toggleStarAndSync(item);
    await reloadItems(true);
  };

  const saveSettingsPatch = async (patch: Partial<AppSettings>) => {
    const previous = settings();
    const next = { ...previous, ...patch };
    setSettings(next);
    try {
      await saveSettings(next);
    } catch (error) {
      setSettings(previous);
      throw error;
    }
    if (previous.newArticles !== next.newArticles) {
      const mode = next.newArticles ?? 'wait';
      if (mode === 'wait') clearArrivals();
      else if (mode === 'add') idleJump.cancel();
      else if (arrivalsAbove() > 0 && state.view === 'river') idleJump.arm();
      if (mode !== 'wait' && (previous.newArticles ?? 'wait') === 'wait') await reloadItems(false);
    }
    if ('theme' in patch || 'highContrast' in patch) {
      applyTheme(next.theme, next.highContrast);
    }
  };

  const updateSettingsWith = async (patch: Partial<AppSettings>) => {
    const next = { ...settings(), ...patch };
    setSettings(next);
    await saveSettings(next);
  };

  const enableSync = async () => {
    let key = await getStoredSyncKey();
    if (!key) {
      key = generateSyncKey();
      await setStoredSyncKey(key);
    }
    await updateSettingsWith({ syncKey: key });
    try {
      // runFirstTimeSetup registers the key before its first pull.
      await triggerFirstTime();
    } catch (e) {
      await disableSync();
      throw e;
    }
  };

  const disableSync = async () => {
    await updateSettingsWith({ syncKey: null, lastSyncAt: null, lastStatsSyncAt: null, lastItemsCursor: null, serverOffset: null });
    clearServerCoverage();
    await clearPendingRotation();
    clearAllDirty();
    resetSyncStatus();
  };

  const pairSyncWithKey = async (key: string) => {
    if (!isValidSyncKey(key)) {
      throw new Error('Invalid sync key format');
    }
    const previousKey = settings().syncKey ?? null;
    await setStoredSyncKey(key);
    await updateSettingsWith({ syncKey: key });
    try {
      // runFirstTimeSetup registers the key before its first pull.
      await triggerFirstTime();
    } catch (e) {
      if (previousKey) {
        await setStoredSyncKey(previousKey);
        await updateSettingsWith({ syncKey: previousKey });
      } else {
        await disableSync();
      }
      throw e;
    } finally {
      await reloadFeeds();
      await reloadItems();
    }
    const pairedFeedIds = feeds().map((feed) => feed.id);
    if (pairedFeedIds.length > 0) {
      void refreshFeeds(pairedFeedIds).catch((e: unknown) => {
        console.error('Failed to fetch feeds after pairing:', e);
      });
    }
  };

  const regenerateSyncKey = async () => {
    let newKey: string;
    try {
      newKey = await rotateStoredSyncKey();
    } catch (e) {
      console.error('Failed to rotate sync key on server:', e);
      throw e;
    }
    await settlePulls();
    await updateSettingsWith({ syncKey: newKey, lastSyncAt: null, lastStatsSyncAt: null, lastItemsCursor: null, serverOffset: null });
    clearServerCoverage();
    await clearPendingRotation();
    clearAllDirty();
    resetSyncStatus();
    try {
      // The server registered the new, empty account; first-time setup
      // uploads this device's library. If it fails, the next pull runs it.
      await triggerFirstTime({ register: false });
    } catch (e) {
      console.error('Failed to upload to the new sync account:', e);
    }
  };

  const syncNow = async () => {
    await pullNow();
    await flushNow();
  };

  const syncKey = (): string | null => {
    const k = settings().syncKey;
    return isValidSyncKey(k ?? null) ? (k as string) : null;
  };

  const subscribeFeedCtx = async (input: SubscribeInput, options: { fetchNow?: boolean } = {}) => {
    await subscribeFeedSvc(input);
    await reloadFeeds();
    await reloadItems();
    if (options.fetchNow !== false) void fetchNewFeeds().catch(() => undefined);
  };

  const unsubscribeFeedCtx = async (feedId: string) => {
    await unsubscribeFeedSvc(feedId);
    if (state.riverScope === feedId) {
      setRiverScope(null);
    }
    await reloadFeeds();
    await reloadItems();
  };

  const value: AppContext = {
    state,
    setState,
    feeds,
    feedMap,
    items,
    hasScopedItems,
    setReadMode,
    setArticleOrder,
    setFeedRankingFeedback,
    allTags,
    activeTagSet,
    settings,
    fetching: manualFetching,
    feedErrors: fetchingState.feedErrors,
    fetchingFeeds: fetchingState.fetchingFeeds,
    hydrated,
    reloadFeeds,
    reloadItems,
    setRiverScope,
    toggleTag,
    clearTags,
    toggleStarFilter,
    openItem,
    closeReading,
    pendingUpdateLabel,
    pendingAnnouncement,
    refreshNotice: notice,
    arrivalsAbove,
    goToArrivalsAbove,
    noteListInput,
    recomputeArrivalsAbove,
    showPendingUpdates,
    libraryUpdating,
    toggleSidebar,
    toggleSidebarDesktop,
    openModal,
    closeModal,
    jumpTo,
    refreshSelected,
    refreshFeeds,
    retryFeed,
    saveSettingsPatch,
    enableSync,
    disableSync,
    pairSyncWithKey,
    regenerateSyncKey,
    syncNow,
    syncKey,
    subscribeFeed: subscribeFeedCtx,
    unsubscribeFeed: unsubscribeFeedCtx,
    updateFeedMeta,
    changeFeedUrl,
    updateFeedTags: (feedId, tags) => updateFeedMeta(feedId, { tags }),
    markReadAndSync,
    toggleStar,
    statsRevision,
    openStats,
    openSettings,
    selectSettingsSection,
    closeSettings,
  };

  // Boot: load settings + initial feeds/items, then kick the scheduler.
  // The `finally` guarantees the loading state is released even if any
  // boot step rejects (e.g. a blocked IndexedDB open).
  void (async () => {
    if (readMigrationState() !== 'idle') return;
    if (await getMeta<boolean>('lidora-migration-complete', false)) {
      setMigrationState('complete');
      return;
    }
    const s = await getSettings();
    if (disposed) return;
    setSettings(s);
    applyTheme(s.theme, s.highContrast);

    await reloadFeeds();
    if (disposed) return;
    const matchingFeed = s.lastFeedUrl ? feeds().find((f) => f.url === s.lastFeedUrl) : undefined;
    const validFeedId = matchingFeed?.id ?? null;
    setState({
      riverScope: state.view === 'stats' ? null : validFeedId,
      readMode: normalizeReadMode(s.articleReadMode),
      sidebarWidth: s.sidebarWidth,
      articleListWidth: s.articleListWidth ?? defaultArticleListWidth(currentViewportWidth()),
      articleListWidthCustomized: s.articleListWidthCustomized ?? false,
      focusMode: s.focusMode ?? false,
    });
    await reloadItems();
    if (disposed) return;
    const hash = parseItemIdFromUrl();
    if (hash) {
      const historyId = itemIdFromHistoryState(history.state, hash);
      const item = items().find(i => hashId(i.id) === hash)
        ?? (historyId ? await getItem(historyId) : (await listSelectedItems({ feedIds: new Set(feeds().map((feed) => feed.id)), unreadOnly: false, starredOnly: false, limit: Infinity })).items.find((entry) => hashId(entry.id) === hash));
      if (disposed) return;
      if (item) {
        setState({ view: 'reading', currentItem: item, sidebarOpen: false, returnToItemId: item.id });
        writeItemHistory(item, true);
        if (!storedItems().some((entry) => entry.id === item.id)) setItems([...storedItems(), item].sort((a, b) => b.publishedAt - a.publishedAt));
        if (!item.read) {
          await markReadAndSync(item, true);
          if (disposed) return;
        }
        await reloadItems();
        if (disposed) return;
      }
    }
    void reconcileItemFlags().catch((e: unknown) => console.error('Failed to reconcile article flags:', e));
    setRefreshScopeProvider(() => ({ riverScope: state.riverScope, activeTags: state.activeTags }));
    setOnRefresh(async () => { if (readMigrationState() === 'idle' && manualRefreshDepth === 0 && !isIdle()) await reloadBoth(); });
    setOnSync(async (force) => {
      if (readMigrationState() !== 'idle') return;
      if (manualRefreshDepth === 0 && (force || !isIdle())) await reloadBoth();
      void fetchNewFeeds().catch(() => undefined);
    });
    setOnSyncActivity((active) => { if (active) beginLibraryActivity(); else void endLibraryActivity(); });
    setOnLibraryActivity((active) => { if (active) beginLibraryActivity(); else void endLibraryActivity(); });
    setOnScheduledSync(async () => { if (readMigrationState() === 'idle') await pullIfStale(SCHEDULED_PULL_INTERVAL_MS); });
    stopCatchup = onCatchup(() => {
      if (readMigrationState() !== 'idle') return;
      void catchUpFeeds(30_000);
      void reloadItems(true);
    });

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    if (readMigrationState() === 'idle') {
      try {
        await bootSync();
      } catch (e) {
        console.error('Sync failed on startup:', e);
      }
      if (!disposed && readMigrationState() === 'idle') startScheduler();
    }
    if (disposed) return;
    const params = new URLSearchParams(window.location.search);
    const pairCode = params.get('pair');
    if (pairCode) {
      let result: PairResult;
      if (syncKey()) {
        result = { kind: 'confirm', code: pairCode };
      } else {
        try {
          const key = await redeemCode(pairCode);
          await pairSyncWithKey(key);
          result = { kind: 'success' };
        } catch (e) {
          result = { kind: 'failure', code: pairCode, message: pairingErrorMessage(e) };
        }
      }
      history.replaceState(null, '', window.location.pathname);
      setState({ pairResult: result });
      openSettings('devices');
    }
  })().finally(() => {
    if (!disposed) setHydrated(true);
  });

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
};

export function applyTheme(theme: ThemePreference, highContrast: boolean): void {
  const root = document.documentElement;
  root.removeAttribute('data-theme');
  root.removeAttribute('data-a11y');
  if (highContrast) {
    root.setAttribute('data-a11y', 'true');
  }
  if (theme === 'light') {
    root.setAttribute('data-theme', 'light');
  } else if (theme === 'dark') {
    root.setAttribute('data-theme', 'dark');
  }
}
