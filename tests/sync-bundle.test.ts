// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { createSyncRoutes } from '../server/sync/routes';
import { LocalD1Database } from './helpers/local-d1';
import { getDb } from '../src/db/open';
import { upsertFeed } from '../src/db/feeds';
import { setStoredSyncKey, setStoredLastSyncAt, setStoredLastStatsSyncAt, setStoredLastItemsCursor } from '../src/sync/key';
import { resetSyncCapabilityCache } from '../src/sync/capabilities';
import { runPull } from '../src/sync/merge';

function makeSyncKey(label: string): string {
  return (label + 'xxxxxxxxxxxxxxxxxxxxxx').slice(0, 22).replace(/[^A-Za-z0-9_-]/g, 'x');
}

describe('sync bundle & query optimizations', () => {
  let db: LocalD1Database;
  let app: ReturnType<typeof createSyncRoutes>;

  beforeEach(async () => {
    db = new LocalD1Database();
    app = createSyncRoutes(db as unknown as Parameters<typeof createSyncRoutes>[0]);
    resetSyncCapabilityCache();
    const idb = await getDb();
    await idb.clear('feeds');
    await idb.clear('items');
    await idb.clear('itemBodies');
    await idb.clear('itemFlags');
    await idb.clear('feedStats');
    await idb.clear('readMarkers');
    await idb.clear('meta');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('batches authoritative feed_stats read across multiple feeds in POST /sync/stats/push', async () => {
    const key = makeSyncKey('stats-batch');
    await app.request('/sync/register', { method: 'POST', headers: { 'X-Sync-Key': key } });

    const res = await app.request('/sync/stats/push', {
      method: 'POST',
      headers: { 'X-Sync-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stats: [
          { feedId: 'f1', totalSeen: 5, title: 'One' },
          { feedId: 'f2', totalSeen: 10, title: 'Two' },
        ],
        markers: [{ itemId: 'f1::a1', feedId: 'f1' }],
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      acknowledged: string[];
      stats: Array<{ feed_id: string; total_seen: number; read_once: number }>;
    };
    expect(body.acknowledged).toEqual(['f1::a1']);
    expect(body.stats.map((s) => [s.feed_id, s.total_seen, s.read_once]).sort()).toEqual([
      ['f1', 5, 1],
      ['f2', 10, 0],
    ]);
  });

  it('returns feeds, flags, stats, and markers in one GET /sync/bundle response and drives runPull()', async () => {
    const key = makeSyncKey('bundle');
    await app.request('/sync/register', { method: 'POST', headers: { 'X-Sync-Key': key } });
    await app.request('/sync/push', {
      method: 'POST',
      headers: { 'X-Sync-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        feeds: [{ feedId: 'f1', feedUrl: 'https://example.com/feed.xml', title: 'Example', deleted: 0 }],
      }),
    });
    await app.request('/sync/stats/push', {
      method: 'POST',
      headers: { 'X-Sync-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stats: [{ feedId: 'f1', totalSeen: 12, title: 'Example' }],
      }),
    });

    const requestedUrls: string[] = [];
    vi.stubGlobal('fetch', (async (input: RequestInfo | URL, init?: RequestInit) => {
      const reqUrl = String(input);
      requestedUrls.push(reqUrl);
      const res = await app.request(reqUrl, init);
      return new Response(res.body, { status: res.status, headers: res.headers });
    }) as typeof globalThis.fetch);

    await setStoredSyncKey(key);
    await setStoredLastSyncAt(0);
    await setStoredLastStatsSyncAt(0);
    await setStoredLastItemsCursor(0);
    await upsertFeed({
      id: 'local-placeholder',
      url: 'https://placeholder.example/rss',
      title: 'Placeholder',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });

    const serverTime = await runPull();
    expect(serverTime).toBeTypeOf('number');
    expect(requestedUrls.some((u) => u.startsWith('/sync/bundle?'))).toBe(true);
    expect(requestedUrls.some((u) => u.startsWith('/sync/pull?'))).toBe(false);
    expect(requestedUrls.some((u) => u.startsWith('/sync/stats/pull?'))).toBe(false);
  });
});
