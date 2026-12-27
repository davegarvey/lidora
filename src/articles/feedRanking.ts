import type { Item } from '../db/types';

export type FeedRankingFeedback = 'more' | 'less';

export interface RankingContext {
  /** Per-feed preference in freshness half-lives; absent feeds are neutral. */
  preferences: ReadonlyMap<string, number>;
  feedback: Readonly<Record<string, FeedRankingFeedback>>;
  /** Times each article has been on screen, by article ID. */
  shown: ReadonlyMap<string, number>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const FRESHNESS_HALF_LIFE_MS = 3 * DAY_MS;
const MATURITY_MS = 2 * DAY_MS;
const BACKLOG_MS = 7 * DAY_MS;
const PREFERENCE_HALF_LIFE_MS = 30 * DAY_MS;
const PRIOR_ARTICLES = 10;
const MAX_PREFERENCE = 1.5;
const FEEDBACK_ADJUSTMENT = 1;
const REPEAT_FEED_PENALTY = 0.75;
const REPEAT_FEED_WINDOW = 10;
const MISSED_EVERY = 5;
const MISSED_MIN_AGE_MS = DAY_MS;
const MISSED_MAX_AGE_MS = 7 * DAY_MS;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * How much more often than average the reader opens each feed's articles, as a
 * bounded base-2 logarithm. Unopened articles count only once they have been in
 * the library long enough to be read, and never if they were already old when
 * they arrived (the back catalogue of a new subscription).
 */
export function feedPreferences(articles: readonly Item[], now = Date.now()): Map<string, number> {
  const totals = new Map<string, { opened: number; articles: number }>();
  let opened = 0;
  let counted = 0;
  for (const article of articles) {
    const isOpened = article.read || article.firstOpenedAt != null;
    const age = Math.max(0, now - article.createdAt);
    if (!isOpened && (age < MATURITY_MS || article.createdAt - article.publishedAt > BACKLOG_MS)) continue;
    const weight = 0.5 ** (age / PREFERENCE_HALF_LIFE_MS);
    const total = totals.get(article.feedId) ?? { opened: 0, articles: 0 };
    total.articles += weight;
    counted += weight;
    if (isOpened) {
      total.opened += weight;
      opened += weight;
    }
    totals.set(article.feedId, total);
  }
  const preferences = new Map<string, number>();
  if (opened === 0) return preferences;
  const baseline = opened / counted;
  for (const [feedId, total] of totals) {
    const rate = (total.opened + PRIOR_ARTICLES * baseline) / (total.articles + PRIOR_ARTICLES);
    preferences.set(feedId, clamp(Math.log2(rate / baseline), -MAX_PREFERENCE, MAX_PREFERENCE));
  }
  return preferences;
}

interface Candidate {
  item: Item;
  score: number;
}

interface FeedQueue {
  candidates: Candidate[];
  position: number;
}

function queueByFeed(candidates: Candidate[]): Map<string, FeedQueue> {
  candidates.sort((a, b) => b.score - a.score || b.item.publishedAt - a.item.publishedAt || a.item.id.localeCompare(b.item.id));
  const queues = new Map<string, FeedQueue>();
  for (const candidate of candidates) {
    const queue = queues.get(candidate.item.feedId);
    if (queue) queue.candidates.push(candidate);
    else queues.set(candidate.item.feedId, { candidates: [candidate], position: 0 });
  }
  return queues;
}

export function rankForYou(items: readonly Item[], context: RankingContext, limit = items.length, now = Date.now()): Item[] {
  const ranked: Candidate[] = [];
  const missed: Candidate[] = [];
  for (const item of items) {
    const feedback = context.feedback[item.feedId];
    const adjustment = feedback === 'more' ? FEEDBACK_ADJUSTMENT : feedback === 'less' ? -FEEDBACK_ADJUSTMENT : 0;
    const preference = (context.preferences.get(item.feedId) ?? 0) + adjustment;
    const age = Math.max(0, now - item.publishedAt);
    const shown = context.shown.get(item.id) ?? 0;
    ranked.push({ item, score: preference - age / FRESHNESS_HALF_LIFE_MS - shown });
    if (preference > 0 && shown === 0 && !item.read && age > MISSED_MIN_AGE_MS && age < MISSED_MAX_AGE_MS) {
      missed.push({ item, score: preference });
    }
  }

  const rankedQueues = queueByFeed(ranked);
  const missedQueues = queueByFeed(missed);
  const used = new Set<string>();
  const recentFeeds: string[] = [];
  const result: Item[] = [];
  const take = (queues: Map<string, FeedQueue>): Item | undefined => {
    let chosen: Candidate | undefined;
    let chosenScore = -Infinity;
    for (const [feedId, queue] of queues) {
      while (queue.position < queue.candidates.length && used.has(queue.candidates[queue.position].item.id)) queue.position += 1;
      const candidate = queue.candidates[queue.position];
      if (!candidate) continue;
      const repeats = recentFeeds.filter((recent) => recent === feedId).length;
      const score = candidate.score - repeats * REPEAT_FEED_PENALTY;
      if (score > chosenScore || (score === chosenScore && chosen && candidate.item.publishedAt > chosen.item.publishedAt)) {
        chosen = candidate;
        chosenScore = score;
      }
    }
    return chosen?.item;
  };

  while (result.length < Math.min(limit, items.length)) {
    const missedTurn = result.length % MISSED_EVERY === MISSED_EVERY - 1;
    const item = (missedTurn ? take(missedQueues) : undefined) ?? take(rankedQueues);
    if (!item) break;
    result.push(item);
    used.add(item.id);
    recentFeeds.push(item.feedId);
    if (recentFeeds.length > REPEAT_FEED_WINDOW) recentFeeds.shift();
  }
  return result;
}

/** Adds arrivals at their ranked positions without moving the articles already presented past one another. */
export function insertArrivals(presented: readonly Item[], ranked: readonly Item[], known: ReadonlySet<string>): Item[] {
  const result = [...presented];
  const presentedIds = new Set(presented.map((item) => item.id));
  ranked.forEach((item, index) => {
    if (!known.has(item.id) && !presentedIds.has(item.id)) result.splice(Math.min(index, result.length), 0, item);
  });
  return result;
}
