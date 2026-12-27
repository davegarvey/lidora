import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '../src/db/open';
import { bulkSetFlags, getFlag, reconcileItemFlags, FLAGS_RECONCILED_KEY } from '../src/db/flags';
import { getItem, listForYouCandidates, listSelectedItems, markRead, toggleStar } from '../src/db/items';
import { rekeyFeedId } from '../src/db/feeds';
import { mergeLibraries, readLibrarySnapshot } from '../src/db/library-transfer';
import { applyRemoteState } from '../src/sync/apply';
import { encodeItemId } from '../src/sync/itemId';
import type { Feed, Item } from '../src/db/types';

const feed = (id: string): Feed => ({ id, url: `https://example.com/${id}.xml`, title: id, lastFetched: 1, learnedIntervalMs: 3_600_000 });
const item = (guid: string, feedId: string, publishedAt: number, read = true, starred = false): Item => ({
  id: `${feedId}::${guid}`, feedId, guid, title: guid, excerpt: '', publishedAt, updatedAt: publishedAt, createdAt: publishedAt, read, starred,
});

async function store(feeds: string[], items: Item[], withFlags = true) {
  const db = await getDb();
  const tx = db.transaction(['feeds', 'items', 'itemFlags'], 'readwrite');
  for (const id of feeds) void tx.objectStore('feeds').put(feed(id));
  for (const entry of items) {
    void tx.objectStore('items').put(entry);
    if (withFlags) void tx.objectStore('itemFlags').put({ id: entry.id, feedId: entry.feedId, read: entry.read ? 1 : 0, starred: entry.starred ? 1 : 0 });
  }
  await tx.done;
}

const ids = (result: { items: Item[] }) => result.items.map((entry) => entry.id);
const unread = (feedIds: string[], limit?: number) => ({ feedIds: new Set(feedIds), unreadOnly: true, starredOnly: false, limit });

beforeEach(async () => {
  const db = await getDb();
  for (const name of ['feeds', 'items', 'itemBodies', 'itemFlags', 'feedStats', 'readMarkers', 'meta'] as const) await db.clear(name);
  vi.restoreAllMocks();
});

describe('indexed article selection', () => {
  it('returns the same lists before and after the indexes are ready', async () => {
    const feeds = ['a', 'b', 'c', 'd'];
    const items = Array.from({ length: 240 }, (_, i) => item(`g${i}`, feeds[(i * 7) % 3], 1000 + Math.floor(i / 3), i % 5 !== 0, i % 11 === 0));
    await store(feeds, items);
    const scopes = [feeds, ['a'], ['a', 'c'], ['d'], []];
    const cases = scopes.flatMap((scope) => [[false, false], [true, false], [false, true]].flatMap(([unreadOnly, starredOnly]) => (
      [5, 500].map((limit) => ({ feedIds: new Set(scope), unreadOnly, starredOnly, limit }))
    )));
    const expected = cases.map(({ feedIds, unreadOnly, starredOnly, limit }) => ({
      ids: items.filter((entry) => feedIds.has(entry.feedId) && (!unreadOnly || !entry.read) && (!starredOnly || entry.starred))
        .sort((x, y) => y.publishedAt - x.publishedAt || (x.id < y.id ? 1 : -1)).slice(0, limit).map((entry) => entry.id),
      stored: items.some((entry) => feedIds.has(entry.feedId)),
    }));
    const read = () => Promise.all(cases.map(async (options) => {
      const result = await listSelectedItems(options);
      return { ids: ids(result), stored: result.hasStoredItems };
    }));
    expect(await read()).toEqual(expected);
    const forYou = async () => (await listForYouCandidates(unread(feeds, 6))).items.map((entry) => entry.id).sort();
    const candidates = await forYou();
    await reconcileItemFlags();
    expect(await read()).toEqual(expected);
    expect(await forYou()).toEqual(candidates);
  });

  it('reads only matching records once the indexes are ready', async () => {
    await store(['a', 'b'], Array.from({ length: 300 }, (_, i) => item(`g${i}`, i % 2 ? 'a' : 'b', i, i !== 3)));
    await reconcileItemFlags();
    const get = vi.spyOn(IDBObjectStore.prototype, 'get');
    const cursor = vi.spyOn(IDBIndex.prototype, 'openCursor');
    expect(ids(await listSelectedItems(unread(['a', 'b'])))).toEqual(['a::g3']);
    expect(cursor).not.toHaveBeenCalled();
    expect(get.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('finds the newest matches when more match than the index path reads', async () => {
    await store(['a'], Array.from({ length: 2100 }, (_, i) => item(`g${i}`, 'a', i, false)));
    await reconcileItemFlags();
    expect(ids(await listSelectedItems(unread(['a'], 2)))).toEqual(['a::g2099', 'a::g2098']);
  });

  it('follows read and star changes', async () => {
    await store(['a'], [item('1', 'a', 1, false), item('2', 'a', 2, false)]);
    await reconcileItemFlags();
    await markRead('a::2');
    await toggleStar('a::2');
    expect(ids(await listSelectedItems(unread(['a'])))).toEqual(['a::1']);
    expect(ids(await listSelectedItems({ feedIds: new Set(['a']), unreadOnly: false, starredOnly: true }))).toEqual(['a::2']);
  });
});

describe('article flag reconciliation', () => {
  it('applies flags to stale records, adds missing flags and runs once', async () => {
    await store(['a'], [item('stale', 'a', 1, false), item('missing', 'a', 2, false)], false);
    const db = await getDb();
    await db.put('itemFlags', { id: 'a::stale', feedId: 'a', read: 1, starred: 1 });
    await reconcileItemFlags();
    expect(await getItem('a::stale')).toMatchObject({ read: true, starred: true });
    expect(await getFlag('a::missing')).toMatchObject({ read: 0, starred: 0 });
    expect(ids(await listSelectedItems(unread(['a'])))).toEqual(['a::missing']);
    await db.put('items', item('stale', 'a', 1, false));
    await reconcileItemFlags();
    expect((await getItem('a::stale'))?.read).toBe(false);
  });

  it('updates records when flags are set', async () => {
    await store(['a'], [item('1', 'a', 1, false)]);
    await bulkSetFlags([{ id: 'a::1', feedId: 'a', read: 1, starred: 1 }, { id: 'a::unknown', feedId: 'a', read: 1, starred: 0 }]);
    expect(await getItem('a::1')).toMatchObject({ read: true, starred: true });
    expect(await getItem('a::unknown')).toBeUndefined();
  });

  it('applies remote read marks to articles older than the newest 500', async () => {
    await store(['a'], Array.from({ length: 501 }, (_, i) => item(`g${i}`, 'a', i, false)));
    await applyRemoteState({ serverTime: 10, feeds: [], flags: [{ item_id: encodeItemId('a', 'g0'), feed_id: 'a', read: 1, read_at: 5, row_at: 5 }] });
    expect((await getItem('a::g0'))?.read).toBe(true);
  });

  it('keeps flags attached to GUIDs containing the separator when a feed is rekeyed', async () => {
    await store(['old'], [item('tag::1', 'old', 1, false)]);
    await rekeyFeedId('old', 'new');
    expect(await getFlag('new::tag::1')).toMatchObject({ feedId: 'new', read: 0 });
    expect((await (await getDb()).getAllKeys('itemFlags'))).toEqual(['new::tag::1']);
  });

  it('checks a transferred library again', async () => {
    await store(['a'], [item('1', 'a', 1)]);
    await reconcileItemFlags();
    const snapshot = await readLibrarySnapshot();
    expect(snapshot.meta.some((row) => row.key === FLAGS_RECONCILED_KEY)).toBe(true);
    expect(mergeLibraries(snapshot, snapshot).meta.some((row) => row.key === FLAGS_RECONCILED_KEY)).toBe(false);
  });
});
