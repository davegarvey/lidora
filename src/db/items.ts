import { getDb } from './open';
import type { FeedStats, Item, ItemBody, ItemInput } from './types';
import { sanitiseArticleHtml } from '../articles/sanitise';
import { flagToRead, flagToStar, readToFlag, starToFlag, FLAGS_RECONCILED_KEY, READ_UNREAD, STAR_STARRED, STAR_UNSTARRED } from './flags';

/**
 * Merge an incoming item into an existing stored record. First-seen state
 * (`createdAt`, and for fallback-dated items `publishedAt`) is preserved so
 * refreshes never re-stamp dates with the refresh time. `dateFallback` is
 * managed explicitly: the spread alone cannot clear it (real-date items
 * carry no key) or keep it across a preserved merge.
 */
function mergeItem(existing: Item, incoming: Item): Item {
  const incomingIsFallback = incoming.dateFallback === true;
  const existingDateUsable = existing.publishedAt <= Date.now();
  const preserveDate = incomingIsFallback && existingDateUsable;
  return {
    ...existing,
    ...incoming,
    read: existing.read,
    starred: existing.starred,
    firstOpenedAt: existing.firstOpenedAt,
    createdAt: existing.createdAt,
    updatedAt: preserveDate ? existing.updatedAt : incoming.updatedAt,
    publishedAt: preserveDate ? existing.publishedAt : incoming.publishedAt,
    dateFallback: preserveDate ? existing.dateFallback : incoming.dateFallback,
    id: existing.id,
  };
}

export async function insertOrUpdateItem(item: ItemInput): Promise<void> {
  await bulkUpsertItems([item]);
}

export async function bulkUpsertItems(inputs: ItemInput[], options: { insertOnly?: boolean } = {}): Promise<string[]> {
  if (inputs.length === 0) return [];
  const sanitized: ItemInput[] = [];
  for (let offset = 0; offset < inputs.length; offset += 24) {
    sanitized.push(...inputs.slice(offset, offset + 24).map((input) => (
      input.html ? { ...input, html: sanitiseArticleHtml(input.html) } : input
    )));
    if (offset + 24 < inputs.length) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  inputs = sanitized;
  const db = await getDb();
  const feedId = inputs[0].feedId;

  // Batch-read existing items and flags for this feed.
  const itemRange = IDBKeyRange.bound([feedId, -Infinity], [feedId, Infinity]);
  const existingItems = await db.getAllFromIndex('items', 'by-feed-published', itemRange);
  const existingByKey = new Map(existingItems.map((e) => [e.id, e]));

  const existingFlags = await db.getAllFromIndex('itemFlags', 'by-feed-id', feedId);
  const flagByKey = new Map(existingFlags.map((f) => [f.id, f]));

  const tx = db.transaction(['items', 'itemBodies', 'itemFlags', 'feedStats', 'readMarkers'], 'readwrite');
  const itemsStore = tx.objectStore('items');
  const bodiesStore = tx.objectStore('itemBodies');
  const flagsStore = tx.objectStore('itemFlags');
  const statsStore = tx.objectStore('feedStats');
  const markersStore = tx.objectStore('readMarkers');
  const statsByFeed = new Map<string, FeedStats>();
  const insertedIds: string[] = [];
  const lastSeenAt = Date.now();

  const getStats = async (feedId: string): Promise<FeedStats> => {
    const cached = statsByFeed.get(feedId);
    if (cached) return cached;
    const existing = await statsStore.get(feedId);
    const stats: FeedStats = existing ?? {
      feedId,
      totalSeen: 0,
      readOnce: 0,
      serverReadOnce: 0,
      title: '',
      url: '',
    };
    statsByFeed.set(feedId, stats);
    return stats;
  };

  for (const { html, htmlBaseUrl, ...item } of inputs) {
    const existing = existingByKey.get(item.id);
    if (existing) {
      if (options.insertOnly) {
        await itemsStore.put({ ...existing, lastSeenAt });
        continue;
      }
      const merged = { ...mergeItem(existing, item), lastSeenAt };
      await itemsStore.put(merged);
      if (html) await bodiesStore.put({
        id: item.id,
        feedId: item.feedId,
        html,
        ...(htmlBaseUrl ? { htmlBaseUrl } : {}),
      } satisfies ItemBody);
      const flag = flagByKey.get(item.id);
      await flagsStore.put({
        id: item.id,
        feedId: item.feedId,
        read: flag ? flag.read : readToFlag(existing.read),
        starred: flag ? flag.starred : starToFlag(existing.starred),
      });
      existingByKey.set(item.id, merged);
    } else {
      insertedIds.push(item.id);
      const existingFlag = flagByKey.get(item.id);
      const stored = { ...item, lastSeenAt };
      await itemsStore.put(existingFlag
        ? { ...stored, read: flagToRead(existingFlag.read), starred: flagToStar(existingFlag.starred) }
        : stored);
      await flagsStore.put({
        id: item.id,
        feedId: item.feedId,
        read: existingFlag ? existingFlag.read : readToFlag(item.read),
        starred: existingFlag ? existingFlag.starred : starToFlag(item.starred),
      });
      if (html) await bodiesStore.put({
        id: item.id,
        feedId: item.feedId,
        html,
        ...(htmlBaseUrl ? { htmlBaseUrl } : {}),
      } satisfies ItemBody);
      existingByKey.set(item.id, stored);
      const stats = await getStats(item.feedId);
      stats.totalSeen += 1;
      if (item.read && !(await markersStore.get(item.id))) {
        await markersStore.put({ id: item.id, feedId: item.feedId, acknowledged: 0 });
        stats.readOnce += 1;
      }
    }
  }
  for (const stats of statsByFeed.values()) {
    stats.totalSeen = Math.max(stats.totalSeen, stats.readOnce);
    await statsStore.put(stats);
  }
  await tx.done;
  return insertedIds;
}

export async function getItem(id: string): Promise<Item | undefined> {
  const db = await getDb();
  return db.get('items', id);
}

export async function getExistingItemIds(ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const db = await getDb();
  const tx = db.transaction('items', 'readonly');
  const keys = await Promise.all(ids.map((id) => tx.store.getKey(id)));
  await tx.done;
  return new Set(keys.filter((key): key is string => typeof key === 'string'));
}

export async function getItemBody(id: string): Promise<ItemBody | undefined> {
  const db = await getDb();
  return db.get('itemBodies', id);
}

export async function saveExtractedHtml(item: Pick<Item, 'id' | 'feedId'>, extractedHtml: string): Promise<void> {
  const safeHtml = sanitiseArticleHtml(extractedHtml);
  const db = await getDb();
  const tx = db.transaction(['items', 'itemBodies'], 'readwrite');
  if (await tx.objectStore('items').getKey(item.id) !== undefined) {
    const bodies = tx.objectStore('itemBodies');
    const existing = await bodies.get(item.id);
    await bodies.put({ ...existing, id: item.id, feedId: item.feedId, extractedHtml: safeHtml });
  }
  await tx.done;
}

export async function updateItem(
  id: string,
  patch: Partial<Item>,
  options: { trackReadOnce?: boolean } = {},
): Promise<void> {
  const db = await getDb();
  const flagsChanged = 'read' in patch || 'starred' in patch;
  if (flagsChanged) {
    const tx = db.transaction(['items', 'itemFlags', 'feedStats', 'readMarkers'], 'readwrite');
    const itemsStore = tx.objectStore('items');
    const flagsStore = tx.objectStore('itemFlags');
    const statsStore = tx.objectStore('feedStats');
    const markersStore = tx.objectStore('readMarkers');
    const existing = await itemsStore.get(id);
    if (!existing) {
      await tx.done;
      return;
    }
    const updated = { ...existing, ...patch, id };
    await itemsStore.put(updated);
    const flag = await flagsStore.get(id);
    if (flag) {
      await flagsStore.put({
        ...flag,
        read: 'read' in patch ? readToFlag(patch.read!) : flag.read,
        starred: 'starred' in patch ? starToFlag(patch.starred!) : flag.starred,
      });
    }
    if (options.trackReadOnce !== false && patch.read === true && !existing.read) {
      const marker = await markersStore.get(id);
      if (!marker) {
        await markersStore.put({ id, feedId: existing.feedId, acknowledged: 0 });
        const stats = await statsStore.get(existing.feedId) ?? {
          feedId: existing.feedId,
          totalSeen: 0,
          readOnce: 0,
          serverReadOnce: 0,
          title: '',
          url: '',
        } satisfies FeedStats;
        stats.readOnce += 1;
        stats.totalSeen = Math.max(stats.totalSeen, stats.readOnce);
        await statsStore.put(stats);
      }
    }
    await tx.done;
  } else {
    const existing = await db.get('items', id);
    if (!existing) return;
    await db.put('items', { ...existing, ...patch, id });
  }
}

export async function listItemsByFeed(
  feedId: string,
  limit = 500,
): Promise<Item[]> {
  const db = await getDb();
  const range = IDBKeyRange.bound([feedId, -Infinity], [feedId, Infinity]);
  const results: Item[] = [];
  let cursor = await db
    .transaction('items', 'readonly')
    .store.index('by-feed-published')
    .openCursor(range, 'prev');
  while (cursor && results.length < limit) {
    results.push(cursor.value);
    cursor = await cursor.continue();
  }
  return results;
}

export async function listItems(limit = 500): Promise<Item[]> {
  const db = await getDb();
  const results: Item[] = [];
  let cursor = await db
    .transaction('items', 'readonly')
    .store.index('by-published')
    .openCursor(null, 'prev');
  while (cursor && results.length < limit) {
    results.push(cursor.value);
    cursor = await cursor.continue();
  }
  return results;
}

export async function listUnreadAcrossFeeds(limit = 200): Promise<Item[]> {
  const db = await getDb();
  const results: Item[] = [];
  let cursor = await db
    .transaction('itemFlags', 'readonly')
    .store.index('by-read')
    .openCursor(IDBKeyRange.only(0), 'prev');
  while (cursor && results.length < limit) {
    const item = await db.get('items', cursor.value.id);
    if (item) results.push(item);
    cursor = await cursor.continue();
  }
  results.sort((a, b) => b.publishedAt - a.publishedAt);
  return results;
}

export async function listStarred(limit = 200): Promise<Item[]> {
  const db = await getDb();
  const results: Item[] = [];
  let cursor = await db
    .transaction('itemFlags', 'readonly')
    .store.index('by-starred')
    .openCursor(IDBKeyRange.only(1), 'prev');
  while (cursor && results.length < limit) {
    const item = await db.get('items', cursor.value.id);
    if (item) results.push(item);
    cursor = await cursor.continue();
  }
  results.sort((a, b) => b.publishedAt - a.publishedAt);
  return results;
}

export async function markRead(id: string, read = true): Promise<void> {
  await updateItem(id, { read });
}

export async function toggleStar(id: string): Promise<void> {
  const item = await getItem(id);
  if (!item) return;
  await updateItem(id, { starred: !item.starred });
}

export async function searchItems(query: string, limit = 50, signal?: AbortSignal): Promise<Item[]> {
  const db = await getDb();
  const q = query.toLowerCase();
  const titleMatches: Item[] = [];
  const excerptMatches: Item[] = [];
  let cursor = await db
    .transaction('items', 'readonly')
    .store.index('by-published')
    .openCursor(null, 'prev');
  while (cursor && titleMatches.length < limit) {
    if (signal?.aborted) return [];
    const v = cursor.value;
    if (v.title.toLowerCase().includes(q)) titleMatches.push(v);
    else if (excerptMatches.length < limit && v.excerpt.toLowerCase().includes(q)) excerptMatches.push(v);
    cursor = await cursor.continue();
  }
  return [...titleMatches, ...excerptMatches].slice(0, limit);
}

export async function deleteItemsByFeed(feedId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['items', 'itemBodies', 'itemFlags'], 'readwrite');
  const itemsStore = tx.objectStore('items');
  const bodiesStore = tx.objectStore('itemBodies');
  const flagsStore = tx.objectStore('itemFlags');
  const itemIndex = itemsStore.index('by-feed-published');
  let itemCursor = await itemIndex.openCursor(
    IDBKeyRange.bound([feedId, -Infinity], [feedId, Infinity]),
  );
  while (itemCursor) {
    itemCursor.delete();
    itemCursor = await itemCursor.continue();
  }
  let bodyCursor = await bodiesStore.index('by-feed-id').openCursor(IDBKeyRange.only(feedId));
  while (bodyCursor) {
    bodyCursor.delete();
    bodyCursor = await bodyCursor.continue();
  }
  let flagCursor = await flagsStore.index('by-feed-id').openCursor(IDBKeyRange.only(feedId));
  while (flagCursor) {
    flagCursor.delete();
    flagCursor = await flagCursor.continue();
  }
  await tx.done;
}

const INDEXED_FILTER_LIMIT = 2000;

interface SelectionOptions {
  feedIds: ReadonlySet<string>;
  unreadOnly: boolean;
  starredOnly: boolean;
  limit?: number;
}

function matchesSelection(item: Item, options: SelectionOptions): boolean {
  return options.feedIds.has(item.feedId) && (!options.unreadOnly || !item.read) && (!options.starredOnly || item.starred);
}

function newestFirst(a: Item, b: Item): number {
  return b.publishedAt - a.publishedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

function feedRange(feedId: string): IDBKeyRange {
  return IDBKeyRange.bound([feedId, -Infinity], [feedId, Infinity]);
}

/**
 * Reads a filtered list through the flag indexes. Returns null when a scan is
 * the better choice: no filter, flags not yet reconciled, or so many matches
 * that a newest-first scan reaches the limit sooner.
 */
async function listFlaggedItems(options: SelectionOptions): Promise<Item[] | null> {
  if (!options.unreadOnly && !options.starredOnly) return null;
  const db = await getDb();
  const tx = db.transaction(['items', 'itemFlags', 'meta'], 'readonly');
  if ((await tx.objectStore('meta').get(FLAGS_RECONCILED_KEY))?.value !== true) return null;
  const flags = tx.objectStore('itemFlags');
  const index = options.starredOnly ? flags.index('by-starred') : flags.index('by-read');
  const range = IDBKeyRange.only(options.starredOnly ? STAR_STARRED : READ_UNREAD);
  if (await index.count(range) > INDEXED_FILTER_LIMIT) return null;
  const keys = await index.getAllKeys(range);
  const items = await Promise.all(keys.map((key) => tx.objectStore('items').get(key)));
  return items.filter((item): item is Item => item !== undefined && matchesSelection(item, options)).sort(newestFirst);
}

async function hasItemsInFeeds(feedIds: ReadonlySet<string>): Promise<boolean> {
  const db = await getDb();
  const index = db.transaction('items', 'readonly').store.index('by-feed-published');
  const keys = await Promise.all([...feedIds].map((feedId) => index.getKey(feedRange(feedId))));
  return keys.some((key) => key !== undefined);
}

async function listItemsAcrossFeeds(options: SelectionOptions, limit: number): Promise<{ items: Item[]; hasStoredItems: boolean }> {
  const db = await getDb();
  const index = db.transaction('items', 'readonly').store.index('by-feed-published');
  const opened = await Promise.all([...options.feedIds].map((feedId) => index.openCursor(feedRange(feedId), 'prev')));
  let cursors = opened.filter((cursor) => cursor !== null);
  const hasStoredItems = cursors.length > 0;
  const items: Item[] = [];
  while (cursors.length > 0 && items.length < limit) {
    const newest = cursors.reduce((best, cursor) => newestFirst(cursor.value, best.value) < 0 ? cursor : best);
    if (matchesSelection(newest.value, options)) items.push(newest.value);
    if (items.length >= limit) break;
    const next = await newest.continue();
    cursors = next ? cursors.map((cursor) => cursor === newest ? next : cursor) : cursors.filter((cursor) => cursor !== newest);
  }
  return { items, hasStoredItems };
}

export const ARTICLE_LIST_LIMIT = 500;

export async function listSelectedItems(options: SelectionOptions): Promise<{ items: Item[]; hasStoredItems: boolean }> {
  const limit = options.limit ?? ARTICLE_LIST_LIMIT;
  const flagged = await listFlaggedItems(options);
  if (flagged) {
    return { items: flagged.slice(0, limit), hasStoredItems: flagged.length > 0 || await hasItemsInFeeds(options.feedIds) };
  }
  const db = await getDb();
  if (options.feedIds.size < await db.count('feeds')) return listItemsAcrossFeeds(options, limit);
  const items: Item[] = [];
  let hasStoredItems = false;
  let cursor = await db.transaction('items', 'readonly').store.index('by-published').openCursor(null, 'prev');
  while (cursor) {
    const item = cursor.value;
    if (options.feedIds.has(item.feedId)) hasStoredItems = true;
    if (matchesSelection(item, options)) items.push(item);
    if (items.length >= limit) break;
    cursor = await cursor.continue();
  }
  return { items, hasStoredItems };
}

export async function listForYouCandidates(options: SelectionOptions): Promise<{ items: Item[]; hasStoredItems: boolean }> {
  const limit = options.limit ?? ARTICLE_LIST_LIMIT;
  const perFeedLimit = Math.max(1, Math.min(limit, Math.ceil((limit * 2) / Math.max(1, options.feedIds.size))));
  const flagged = await listFlaggedItems(options);
  if (flagged) {
    const taken = new Map<string, number>();
    const items = flagged.filter((item) => {
      const count = (taken.get(item.feedId) ?? 0) + 1;
      taken.set(item.feedId, count);
      return count <= perFeedLimit;
    });
    return { items, hasStoredItems: flagged.length > 0 || await hasItemsInFeeds(options.feedIds) };
  }
  const results = await Promise.all([...options.feedIds].map(async (feedId) => {
    const db = await getDb();
    const tx = db.transaction('items', 'readonly');
    const index = tx.store.index('by-feed-published');
    const range = IDBKeyRange.bound([feedId, -Infinity], [feedId, Infinity]);
    const [hasStoredItems, items] = await Promise.all([
      index.getKey(range).then((key) => key !== undefined),
      (async () => {
        const matches: Item[] = [];
        let cursor = await index.openCursor(range, 'prev');
        while (cursor && matches.length < perFeedLimit) {
          const item = cursor.value;
          if ((!options.unreadOnly || !item.read) && (!options.starredOnly || item.starred)) matches.push(item);
          cursor = await cursor.continue();
        }
        return matches;
      })(),
    ]);
    await tx.done;
    return { hasStoredItems, items };
  }));
  return {
    items: results.flatMap((result) => result.items),
    hasStoredItems: results.some((result) => result.hasStoredItems),
  };
}
