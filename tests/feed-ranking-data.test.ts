import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../src/db/open';
import { loadForYouLibrary } from '../src/db/feed-ranking';
import { forgetShown, getShownCounts, pruneShown, recordShown, SHOWN_RETENTION_MS } from '../src/db/shown';
import type { Item } from '../src/db/types';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = 1000 * DAY;

function item(id: string, feedId: string, ageDays: number, patch: Partial<Item> = {}): Item {
  const at = NOW - ageDays * DAY;
  return { id, feedId, guid: id, title: id, excerpt: '', publishedAt: at, updatedAt: at, createdAt: at, read: false, starred: false, ...patch };
}

async function store(items: Item[]) {
  const db = await getDb();
  const tx = db.transaction('items', 'readwrite');
  for (const value of items) void tx.store.put(value);
  await tx.done;
}

const load = (feedIds: string[], starredOnly = false, subscribed = ['a', 'b']) =>
  loadForYouLibrary({ feedIds: new Set(feedIds), subscribedFeedIds: new Set(subscribed), starredOnly, now: NOW });
const candidateIds = async (...args: Parameters<typeof load>) => (await load(...args)).candidates.map((entry) => entry.id).sort();

beforeEach(async () => {
  const db = await getDb();
  await db.clear('items');
  await db.clear('shownArticles');
});

describe('For you library', () => {
  it('leaves out read articles and other feeds', async () => {
    await store([item('unread', 'a', 1), item('read', 'a', 1, { read: true }), item('elsewhere', 'b', 1)]);
    expect(await candidateIds(['a'])).toEqual(['unread']);
  });

  it('includes read articles when Starred is active', async () => {
    await store([item('read-star', 'a', 100, { read: true, starred: true }), item('star', 'a', 1, { starred: true }), item('plain', 'a', 1)]);
    expect(await candidateIds(['a'], true)).toEqual(['read-star', 'star']);
  });

  it('considers a buried article from a busy feed', async () => {
    await store([...Array.from({ length: 700 }, (_, index) => item(`new${index}`, 'a', index / 1000)), item('buried', 'a', 6)]);
    expect((await load(['a'])).candidates.map((entry) => entry.id)).toContain('buried');
  });

  it('fills a quiet library with older unread articles', async () => {
    await store([item('recent', 'a', 1), item('ancient', 'a', 200)]);
    expect(await candidateIds(['a'])).toEqual(['ancient', 'recent']);
  });

  it('reports stored articles when all of them are read', async () => {
    await store([item('read', 'a', 1, { read: true })]);
    expect(await load(['a'])).toMatchObject({ candidates: [], hasStoredItems: true });
    expect(await load(['b'])).toMatchObject({ candidates: [], hasStoredItems: false });
  });

  it('learns preferences from every subscribed feed, not only the selected ones', async () => {
    await store([
      ...Array.from({ length: 10 }, (_, index) => item(`a${index}`, 'a', 5, { read: index < 5 })),
      ...Array.from({ length: 10 }, (_, index) => item(`b${index}`, 'b', 5)),
      ...Array.from({ length: 10 }, (_, index) => item(`gone${index}`, 'gone', 5, { read: true })),
    ]);
    const { preferences } = await load(['a']);
    expect(preferences.get('a')).toBeGreaterThan(0);
    expect(preferences.get('b')).toBeLessThan(0);
    expect(preferences.has('gone')).toBe(false);
  });
});

describe('shown articles', () => {
  it('counts a repeat only after an hour', async () => {
    await recordShown(['x', 'x', 'y'], NOW);
    await recordShown(['x'], NOW + HOUR / 2);
    expect(await getShownCounts()).toEqual(new Map([['x', 1], ['y', 1]]));
    await recordShown(['x'], NOW + HOUR);
    expect((await getShownCounts()).get('x')).toBe(2);
  });

  it('forgets an article and drops old records', async () => {
    await recordShown(['old'], NOW - SHOWN_RETENTION_MS);
    await recordShown(['kept', 'forgotten'], NOW);
    await forgetShown('forgotten');
    await pruneShown(NOW);
    expect([...(await getShownCounts()).keys()]).toEqual(['kept']);
  });
});
