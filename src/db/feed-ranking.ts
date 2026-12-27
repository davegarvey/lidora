import { feedPreferences } from '../articles/feedRanking';
import { ARTICLE_LIST_LIMIT, listSelectedItems } from './items';
import { getDb } from './open';
import { getShownCounts } from './shown';
import type { Item } from './types';

const PREFERENCE_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;
const CANDIDATE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export interface ForYouLibrary {
  /** Articles eligible for ranking. Read articles are left out unless Starred is active. */
  candidates: Item[];
  /** Every article read from storage, for refreshing rows already on screen. */
  records: Map<string, Item>;
  preferences: Map<string, number>;
  shown: Map<string, number>;
  hasStoredItems: boolean;
}

export async function loadForYouLibrary(options: {
  feedIds: ReadonlySet<string>;
  subscribedFeedIds: ReadonlySet<string>;
  starredOnly: boolean;
  now?: number;
}): Promise<ForYouLibrary> {
  const now = options.now ?? Date.now();
  const db = await getDb();
  const [stored, shown] = await Promise.all([
    db.getAllFromIndex('items', 'by-published', IDBKeyRange.lowerBound(now - PREFERENCE_WINDOW_MS)),
    getShownCounts(),
  ]);
  const recent = stored.filter((item) => options.subscribedFeedIds.has(item.feedId));
  let candidates = options.starredOnly ? [] : recent.filter((item) =>
    options.feedIds.has(item.feedId) && !item.read && item.publishedAt >= now - CANDIDATE_WINDOW_MS);
  let hasStoredItems = candidates.length > 0;
  if (candidates.length < ARTICLE_LIST_LIMIT) {
    const selected = await listSelectedItems({ feedIds: options.feedIds, unreadOnly: !options.starredOnly, starredOnly: options.starredOnly });
    candidates = selected.items;
    hasStoredItems = selected.hasStoredItems;
  }
  return {
    candidates,
    records: new Map([...recent, ...candidates].map((item) => [item.id, item])),
    preferences: feedPreferences(recent, now),
    shown,
    hasStoredItems,
  };
}
