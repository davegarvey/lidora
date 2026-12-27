import { createSignal } from 'solid-js';
import { getFeed, listFeeds, updateFeed, upsertFeed } from '../db/feeds';
import { bulkUpsertItems } from '../db/items';
import { fetchFeed, type FeedSourceStatus } from './fetch';
import { parseFeedResponsive, parsedToItems } from './parse';
import { refreshTiersForSelection, type RefreshTarget } from './scope';
import type { Feed, FeedRefreshError } from '../db/types';
import {
  DEFAULT_LEARNED_INTERVAL_MS,
  MIN_LEARNED_INTERVAL_MS,
  MAX_LEARNED_INTERVAL_MS,
  ERROR_RETRY_FLOOR_MS,
  ERROR_RETRY_MAX_MS,
  UNREACHABLE_RETRY_FLOOR_MS,
} from '../db/types';
import { isIdle } from '../util/idle';
import { ensureFeedStats, getFeedStats } from '../db/stats';
import { adoptFeedUrl } from './service';
import { enqueueStatsIfSync } from '../sync/queue';
import { runStorageRetention } from '../db/storage-retention';
import { isServerCovered } from '../sync/coverage';

const TICK_MS = 5 * 60 * 1000;
const RATE_LIMIT_STATUSES = new Set([419, 429]);
const QUIET_FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;
const TRANSIENT_FAILURE_STATUSES = new Set([0, 408, 419, 425, 429]);
const FEED_JITTER_WINDOW_MS = 15 * 60 * 1000;
const FIRST_PROGRESS_RECONCILE_MS = 250;
const PROGRESS_RECONCILE_MS = 1000;
const PROGRESS_RECONCILE_COST_FACTOR = 4;
const UNREACHABLE_STATUS = 0;
export const ARRIVAL_RECHECK_MS = 60 * 60 * 1000;

const [inFlight, setInFlight] = createSignal(0);
const [feedErrors, setFeedErrors] = createSignal<Record<string, string>>({});
const [fetchingFeeds, setFetchingFeeds] = createSignal<Set<string>>(new Set());
const feedRefreshes = new Map<string, Promise<void>>();
const refreshStartedAt = new Map<string, number>();
let storedArticleCount = 0;

let tickTimer: ReturnType<typeof setInterval> | null = null;
let dueTimer: ReturnType<typeof setTimeout> | null = null;
let schedulerEpoch: number | null = null;
let onRefresh: (() => void | Promise<void>) | null = null;
let onLibraryActivity: ((active: boolean) => void) | null = null;
let onScheduledSync: (() => Promise<void>) | null = null;

export interface RefreshScopeSelection {
  riverScope: string | null;
  activeTags: readonly string[];
}

export type RefreshScopeProvider = () => RefreshScopeSelection;

let refreshScopeProvider: RefreshScopeProvider | null = null;

export function setRefreshScopeProvider(fn: RefreshScopeProvider | null): void {
  refreshScopeProvider = fn;
}

export function setOnRefresh(fn: (() => void | Promise<void>) | null): void {
  onRefresh = fn;
}

export function setOnLibraryActivity(fn: ((active: boolean) => void) | null): void {
  onLibraryActivity = fn;
}

export function setOnScheduledSync(fn: (() => Promise<void>) | null): void {
  onScheduledSync = fn;
}

function automaticWorkPaused(): boolean {
  return document.visibilityState === 'hidden' || isIdle();
}

async function runScheduledTick(): Promise<void> {
  if (automaticWorkPaused()) return;
  await onScheduledSync?.().catch(() => undefined);
  await refreshStaleFeeds();
}

export function startScheduler(): void {
  if (tickTimer) return;
  schedulerEpoch = Date.now();
  void refreshStaleFeeds({ catchUp: true });
  tickTimer = setInterval(() => {
    void runScheduledTick();
  }, TICK_MS);
  void scheduleAutomaticRun();
}

export function stopScheduler(): void {
  if (tickTimer) clearInterval(tickTimer);
  if (dueTimer) clearTimeout(dueTimer);
  tickTimer = null;
  dueTimer = null;
  schedulerEpoch = null;
}

export const fetchingState = {
  inFlight,
  setInFlight,
  feedErrors,
  fetchingFeeds,
};

export interface RefreshOptions {
  forceAll?: boolean;
  target?: RefreshTarget;
  ignoreRetry?: boolean;
  /** The reader has just arrived: fetch every feed that is due or was last checked over an hour ago now, without jitter. */
  catchUp?: boolean;
}

export async function refreshStaleFeeds(options: RefreshOptions = {}): Promise<void> {
  const forceAll = options.forceAll ?? false;
  const target = options.target;
  const ignoreRetry = options.ignoreRetry ?? false;
  const catchUp = options.catchUp ?? false;
  if (!forceAll && navigator.onLine === false) return;
  const feeds = await listFeeds();
  const now = Date.now();
  const stale = feeds.filter((f) => {
    if (!f.url) return false;
    if (f.removedAt != null) return false;
    if (target !== undefined && !target.has(f.id)) return false;
    if (f.refreshError && f.refreshError.retryAt > now) {
      const status = f.refreshError.lastStatus;
      const mayRetry = (ignoreRetry && !RATE_LIMIT_STATUSES.has(status ?? 0)) || (forceAll && status === UNREACHABLE_STATUS);
      if (!mayRetry) return false;
    }
    if (forceAll) return true;
    if (catchUp && f.lastFetched != null && now - f.lastFetched > ARRIVAL_RECHECK_MS) return true;
    if (f.lastFetched != null && isServerCovered(f.id, now)) return false;
    return (catchUp ? feedCadenceAt(f, now) : scheduledFeedDueAt(f, schedulerEpoch, now)) <= now;
  });
  await runRefresh(stale, { reload: !forceAll, prioritise: target === undefined && !forceAll });
  void scheduleAutomaticRun();
}

export async function fetchNewFeeds(): Promise<void> {
  const feeds = await listFeeds();
  const pending = feeds.filter((f) => Boolean(f.url) && f.removedAt == null && f.lastFetched == null && !f.refreshError);
  await runRefresh(pending, { reload: true });
  void scheduleAutomaticRun();
}

async function runRefresh(feeds: Feed[], options: { reload: boolean; prioritise?: boolean }): Promise<void> {
  if (feeds.length > 0) onLibraryActivity?.(true);
  try {
    if (options.prioritise && refreshScopeProvider) {
      await runPrioritisedRefresh(feeds, refreshScopeProvider, options.reload);
    } else {
      await mapConcurrent(feeds, (f) => refreshFeed(f), 4);
    }
    await runStorageRetention().catch(() => undefined);
    if (options.reload && feeds.length > 0 && onRefresh && !isIdle()) {
      await onRefresh();
    }
  } finally {
    if (feeds.length > 0) onLibraryActivity?.(false);
  }
}

async function runPrioritisedRefresh(
  feeds: Feed[],
  provider: RefreshScopeProvider,
  reload: boolean,
): Promise<void> {
  const cycleStartedAt = Date.now();
  const pending = mostOverdueFirst(feeds, cycleStartedAt);
  const unfinished = new Set(feeds.map((feed) => feed.id));
  const earlyRiverKeys = new Set<string>();
  let reconciledArticleCount = storedArticleCount;
  let reconciledAt = cycleStartedAt;
  let reconcileGapMs = FIRST_PROGRESS_RECONCILE_MS;
  let progressTimer: ReturnType<typeof setTimeout> | null = null;
  let progressReconcile: Promise<void> | null = null;
  const reconcile = async () => {
    if (!onRefresh || isIdle()) return;
    reconciledArticleCount = storedArticleCount;
    const startedAt = Date.now();
    try {
      await onRefresh();
    } finally {
      reconciledAt = Date.now();
      reconcileGapMs = Math.max(PROGRESS_RECONCILE_MS, (reconciledAt - startedAt) * PROGRESS_RECONCILE_COST_FACTOR);
    }
  };
  const scheduleProgress = () => {
    if (!reload || progressTimer || progressReconcile || unfinished.size === 0 || storedArticleCount === reconciledArticleCount) return;
    progressTimer = setTimeout(() => {
      progressTimer = null;
      if (storedArticleCount === reconciledArticleCount) return;
      progressReconcile = reconcile().catch(() => undefined).finally(() => {
        progressReconcile = null;
        scheduleProgress();
      });
    }, Math.max(0, reconciledAt + reconcileGapMs - Date.now()));
  };
  const currentTiers = () => {
    const selection = provider();
    return refreshTiersForSelection(feeds, selection.riverScope, selection.activeTags);
  };
  const takeNext = (): Feed | undefined => {
    const { river, tags } = currentTiers();
    const riverIndex = pending.findIndex((feed) => river.has(feed.id));
    if (riverIndex >= 0) return pending.splice(riverIndex, 1)[0];
    const tagIndex = pending.findIndex((feed) => tags.has(feed.id));
    if (tagIndex >= 0) return pending.splice(tagIndex, 1)[0];
    return pending.shift();
  };
  const workers = Array.from({ length: Math.min(4, feeds.length) }, async () => {
    while (pending.length > 0) {
      const feed = takeNext();
      if (!feed) return;
      if ((refreshStartedAt.get(feed.id) ?? 0) < cycleStartedAt || feedRefreshes.has(feed.id)) await refreshFeed(feed);
      unfinished.delete(feed.id);
      const riverIds = [...currentTiers().river];
      if (reload && unfinished.size > 0 && riverIds.length > 0 && riverIds.every((id) => !unfinished.has(id))) {
        const key = riverIds.sort().join('\0');
        if (!earlyRiverKeys.has(key)) {
          earlyRiverKeys.add(key);
          await reconcile();
        }
      }
      scheduleProgress();
    }
  });
  const settled = await Promise.allSettled(workers);
  unfinished.clear();
  if (progressTimer) clearTimeout(progressTimer);
  await progressReconcile;
  const failure = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failure) throw failure.reason;
}

function mostOverdueFirst(feeds: Feed[], now: number): Feed[] {
  const overdue = (feed: Feed) =>
    feed.lastFetched == null ? Number.MAX_VALUE : (now - feed.lastFetched) / feed.learnedIntervalMs;
  return [...feeds].sort((a, b) => overdue(b) - overdue(a));
}

export function stableFeedJitter(feedId: string): number {
  let hash = 2166136261;
  for (let index = 0; index < feedId.length; index += 1) {
    hash ^= feedId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % FEED_JITTER_WINDOW_MS;
}

function feedCadenceAt(feed: Feed, now: number): number {
  if (feed.refreshError) return feed.refreshError.retryAt;
  return feed.lastFetched == null ? now : feed.lastFetched + feed.learnedIntervalMs;
}

export function scheduledFeedDueAt(feed: Feed, startedAt: number | null, now = Date.now()): number {
  if (feed.lastFetched == null && !feed.refreshError) return now;
  const cadenceAt = feedCadenceAt(feed, now);
  if (feed.refreshError?.lastStatus === UNREACHABLE_STATUS) return cadenceAt;
  const startupFloor = startedAt ?? cadenceAt;
  return Math.max(cadenceAt, startupFloor) + (startedAt === null ? 0 : stableFeedJitter(feed.id));
}

async function scheduleAutomaticRun(): Promise<void> {
  if (!tickTimer || schedulerEpoch === null) return;
  if (dueTimer) clearTimeout(dueTimer);
  const feeds = await listFeeds();
  const nextAt = feeds
    .filter((feed) => Boolean(feed.url) && feed.removedAt == null && !(feed.lastFetched != null && isServerCovered(feed.id)))
    .reduce((earliest, feed) => Math.min(earliest, scheduledFeedDueAt(feed, schedulerEpoch)), Number.POSITIVE_INFINITY);
  if (!Number.isFinite(nextAt)) return;
  dueTimer = setTimeout(() => {
    dueTimer = null;
    if (!automaticWorkPaused()) {
      void refreshStaleFeeds();
    }
  }, Math.max(0, nextAt - Date.now()));
}

async function mapConcurrent<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results: R[] = [];
  const entries = items.map((item, i) => ({ item, i }));
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (entries.length > 0) {
      const { item, i } = entries.shift()!;
      results[i] = await fn(item);
    }
  });
  const settled = await Promise.allSettled(workers);
  const failure = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results;
}

function nextRetryAt(status: number, retryAfterMs: number | undefined, attempts: number, floorMs: number): number {
  const now = Date.now();
  if ((status === 429 || status === 419) && retryAfterMs !== undefined) {
    return now + Math.max(0, retryAfterMs);
  }
  const backoff = Math.min(floorMs * 2 ** (attempts - 1), ERROR_RETRY_MAX_MS);
  return now + backoff;
}

export function isQuietFeedFailure(feed: Feed, status: number, now = Date.now()): boolean {
  const transient = TRANSIENT_FAILURE_STATUSES.has(status) || (status >= 500 && status <= 599);
  const receivedAt = feed.sourceFetchedAt ?? feed.lastFetched;
  return transient && receivedAt != null && now - receivedAt < QUIET_FAILURE_WINDOW_MS;
}

function sourceFields(status: FeedSourceStatus, now: number): Pick<Feed, 'sourceFetchedAt' | 'nextCheckAt'> {
  return {
    sourceFetchedAt: now - status.sourceAgeMs,
    nextCheckAt: status.nextCheckInMs === undefined ? null : now + status.nextCheckInMs,
  };
}

async function recordFeedError(feed: Feed, message: string, status: number, retryAfterMs?: number, retryFloorMs = ERROR_RETRY_FLOOR_MS): Promise<void> {
  if (isQuietFeedFailure(feed, status)) {
    clearFeedError(feed);
  } else {
    setFeedErrors((prev) => ({ ...prev, [feed.id]: message }));
  }
  if (status === 410) {
    await updateFeed(feed.id, { removedAt: Date.now(), refreshError: null, lastError: message });
    onRefresh?.();
    return;
  }
  const attempts = (feed.refreshError?.attempts ?? 0) + 1;
  const refreshError: FeedRefreshError = {
    retryAt: nextRetryAt(status, retryAfterMs, attempts, retryFloorMs),
    attempts,
    lastStatus: status,
    lastRetryAfter: retryAfterMs ?? null,
  };
  await updateFeed(feed.id, { refreshError, lastError: message, removedAt: null });
}

function clearFeedError(feed: Feed): void {
  setFeedErrors((prev) => {
    const next = { ...prev };
    delete next[feed.id];
    return next;
  });
}

export function refreshFeed(feed: Feed): Promise<void> {
  const existing = feedRefreshes.get(feed.id);
  if (existing) return existing;

  refreshStartedAt.set(feed.id, Date.now());
  const operation = refreshFeedOnce(feed);
  const tracked = operation.finally(() => {
    if (feedRefreshes.get(feed.id) === tracked) feedRefreshes.delete(feed.id);
  });
  feedRefreshes.set(feed.id, tracked);
  return tracked;
}

async function refreshFeedOnce(feed: Feed): Promise<void> {
  setInFlight((n) => n + 1);
  setFetchingFeeds((prev) => new Set(prev).add(feed.id));
  try {
    const result = await fetchFeed(feed.url, {
      etag: feed.etag,
      lastModified: feed.lastModified,
    });
    let workingFeed = feed;
    if (result.independentObservation) {
      const redirectUrl = result.kind === 'error' ? undefined : result.permanentRedirectUrl;
      if (redirectUrl) {
        const count = feed.redirectCandidateUrl === redirectUrl ? (feed.redirectCandidateCount ?? 0) + 1 : 1;
        if (count >= 2) {
          try {
            await adoptFeedUrl(feed.id, redirectUrl);
            const adopted = await getFeed(feed.id);
            workingFeed = {
              ...feed,
              ...adopted,
              url: redirectUrl,
              redirectCandidateUrl: null,
              redirectCandidateCount: 0,
              removedAt: null,
              etag: null,
              lastModified: null,
            };
          } catch {
            await updateFeed(feed.id, { redirectCandidateUrl: null, redirectCandidateCount: 0 });
          }
        } else {
          workingFeed = { ...feed, redirectCandidateUrl: redirectUrl, redirectCandidateCount: count };
          await updateFeed(feed.id, { redirectCandidateUrl: redirectUrl, redirectCandidateCount: count });
        }
      } else if (feed.redirectCandidateUrl) {
        workingFeed = { ...feed, redirectCandidateUrl: null, redirectCandidateCount: 0 };
        await updateFeed(feed.id, { redirectCandidateUrl: null, redirectCandidateCount: 0 });
      }
    }
    if (result.kind === 'error') {
      await recordFeedError(
        workingFeed,
        result.message,
        result.status,
        result.retryAfterMs,
        result.status === UNREACHABLE_STATUS ? UNREACHABLE_RETRY_FLOOR_MS : ERROR_RETRY_FLOOR_MS,
      );
      return;
    }
    if (result.kind === 'not-modified') {
      const now = Date.now();
      const learnedIntervalMs = adaptInterval(
        workingFeed,
        0,
        workingFeed.lastFetched == null ? 0 : now - workingFeed.lastFetched,
      );
      await updateFeed(workingFeed.id, {
        lastFetched: now,
        learnedIntervalMs,
        ...sourceFields(result, now),
        lastError: null,
        refreshError: null,
        removedAt: null,
      });
      clearFeedError(workingFeed);
      return;
    }
    const parsed = await parseFeedResponsive(result.body, result.permanentRedirectUrl ?? workingFeed.url);
    if (!parsed) {
      await recordFeedError(workingFeed, 'Failed to parse feed', 200);
      return;
    }
    const items = parsedToItems(parsed, workingFeed.id);
    let newItemIds: string[] = [];
    if (items.length > 0) {
      newItemIds = await bulkUpsertItems(items);
      storedArticleCount += newItemIds.length;
    }
    const lastItemPublishedAt = items.length
      ? Math.max(...items.map((i) => i.publishedAt))
      : workingFeed.lastItemPublishedAt ?? null;
    const now = Date.now();
    const learnedIntervalMs = workingFeed.lastFetched == null && workingFeed.refreshError && workingFeed.learnedIntervalMs > DEFAULT_LEARNED_INTERVAL_MS
      ? DEFAULT_LEARNED_INTERVAL_MS
      : adaptInterval(
        workingFeed,
        newItemIds.length,
        workingFeed.lastFetched == null ? 0 : now - workingFeed.lastFetched,
      );
    const updatedFeed: Feed = {
      ...workingFeed,
      title: workingFeed.title || parsed.title,
      htmlUrl: workingFeed.htmlUrl ?? parsed.htmlUrl,
      htmlUrlAt: workingFeed.htmlUrlAt ?? (workingFeed.htmlUrl == null && parsed.htmlUrl ? now : undefined),
      lastFetched: now,
      ...sourceFields(result, now),
      etag: result.etag ?? null,
      lastModified: result.lastModified ?? null,
      lastItemPublishedAt,
      learnedIntervalMs,
      lastError: null,
      refreshError: null,
    };
    await upsertFeed(updatedFeed);
    await ensureFeedStats(updatedFeed);
    const stats = await getFeedStats(updatedFeed.id);
    await enqueueStatsIfSync({
      feedId: updatedFeed.id,
      totalSeen: stats?.totalSeen ?? 0,
      feedUrl: updatedFeed.url,
      title: updatedFeed.title,
    });
    clearFeedError(workingFeed);
  } catch (error) {
    await recordFeedError(feed, error instanceof Error ? error.message : 'Feed processing failed', 0);
  } finally {
    setFetchingFeeds((prev) => {
      const next = new Set(prev);
      next.delete(feed.id);
      return next;
    });
    setInFlight((n) => Math.max(0, n - 1));
  }
}

function adaptInterval(feed: Feed, newItemCount: number, elapsedMs: number): number {
  const day = 24 * 60 * 60 * 1000;
  if (feed.lastFetched == null) return feed.learnedIntervalMs;
  if (newItemCount === 0) {
    if (elapsedMs >= feed.learnedIntervalMs) {
      return Math.min(MAX_LEARNED_INTERVAL_MS, Math.round(feed.learnedIntervalMs * 1.5));
    }
    return feed.learnedIntervalMs;
  }
  const itemsPerDay = newItemCount / Math.max(1 / 24, elapsedMs / day);
  if (itemsPerDay > 10) {
    return Math.max(MIN_LEARNED_INTERVAL_MS, Math.floor(feed.learnedIntervalMs / 2));
  }
  return Math.min(feed.learnedIntervalMs, DEFAULT_LEARNED_INTERVAL_MS);
}
