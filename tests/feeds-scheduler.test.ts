// @vitest-environment jsdom
/**
 * Feed scheduler tests: background fetches must never touch user-authority
 * fields (modifiedAt, urlAt) — only user-initiated mutations may.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import 'fake-indexeddb/auto';
import { getDb } from '../src/db/open';
import { upsertFeed, getFeed } from '../src/db/feeds';
import { bulkUpsertItems, getItemBody, saveExtractedHtml } from '../src/db/items';
import { parseFeed, parsedToItems } from '../src/feeds/parse';

beforeEach(async () => {
  const db = await getDb();
  await db.clear('feeds');
  await db.clear('items');
  await db.clear('itemBodies');
  await db.clear('itemFlags');
  await db.clear('feedStats');
  await db.clear('readMarkers');
});

const RSS = `<rss version="2.0"><channel><title>X</title><link>https://x.example</link><description>d</description></channel></rss>`;

function rssWithItems(ids: string[]): string {
  const date = new Date(Date.now() - 60_000).toUTCString();
  const entries = ids.map((id) => `<item><guid>${id}</guid><title>${id}</title><link>https://x.example/${id}</link><pubDate>${date}</pubDate></item>`).join('');
  return `<rss version="2.0"><channel><title>X</title><link>https://x.example</link><description>d</description>${entries}</channel></rss>`;
}

function stubFetch(status: number, body: string, headers?: Record<string, string>): void {
  // 304 is a null-body status; Response('', { status: 304 }) throws in Node.
  const payload = status === 304 ? null : body;
  globalThis.fetch = (async () =>
    new Response(payload, { status, headers })) as unknown as typeof globalThis.fetch;
}

describe('refreshFeed', () => {
  it('force-refreshes only the explicit target IDs', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    await upsertFeed({
      id: 'target-feed',
      url: 'https://target.example/feed.xml',
      title: 'Target',
      learnedIntervalMs: 3_600_000,
      lastFetched: Date.now(),
    });
    await upsertFeed({
      id: 'other-feed',
      url: 'https://other.example/feed.xml',
      title: 'Other',
      learnedIntervalMs: 3_600_000,
      lastFetched: Date.now(),
    });
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds({ forceAll: true, target: new Set(['target-feed']) });

    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain(encodeURIComponent('https://target.example/feed.xml'));
  });

  it('does not fetch when the explicit target is empty', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    await upsertFeed({
      id: 'empty-target-feed',
      url: 'https://empty-target.example/feed.xml',
      title: 'Feed',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds({ forceAll: true, target: new Set() });

    expect(calls).toBe(0);
  });

  it('coalesces concurrent refreshes for the same feed', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'coalesced-feed';
    await upsertFeed({
      id,
      url: 'https://coalesced.example/feed.xml',
      title: 'Feed',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    let calls = 0;
    let release: (() => void) | undefined;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    globalThis.fetch = (async () => {
      calls++;
      await blocked;
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    const feed = (await getFeed(id))!;
    const first = refreshFeed(feed);
    const second = refreshFeed(feed);
    release!();
    await Promise.all([first, second]);

    expect(calls).toBe(1);
  });

  it('records parser worker failures as actionable feed errors', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const parser = await import('../src/feeds/parse');
    const id = 'worker-failure-feed';
    await upsertFeed({
      id,
      url: 'https://worker-failure.example/feed.xml',
      title: 'Feed',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    stubFetch(200, RSS);
    const parse = vi.spyOn(parser, 'parseFeedResponsive').mockRejectedValue(new Error('parser worker failed'));
    try {
      await refreshFeed((await getFeed(id))!);
    } finally {
      parse.mockRestore();
    }
    expect((await getFeed(id))?.refreshError?.lastStatus).toBe(0);
    expect((await getFeed(id))?.lastError).toBe('parser worker failed');
  });

  it('does not invoke the background callback for a forced targeted refresh', async () => {
    const { refreshStaleFeeds, setOnRefresh } = await import('../src/feeds/scheduler');
    await upsertFeed({
      id: 'forced-callback',
      url: 'https://forced.example/feed.xml',
      title: 'Forced',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    stubFetch(304, '');
    const callback = vi.fn();
    setOnRefresh(callback);
    try {
      await refreshStaleFeeds({ forceAll: true, target: new Set(['forced-callback']) });
    } finally {
      setOnRefresh(null);
    }

    expect(callback).not.toHaveBeenCalled();
  });

  it('does not stamp modifiedAt or urlAt on a 304 not-modified', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      urlAt: 1000,
      modifiedAt: 2000,
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
      etag: '"abc"',
    });
    stubFetch(304, '');
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.lastFetched).toBeTypeOf('number');
    expect(feed.modifiedAt).toBe(2000);
    expect(feed.urlAt).toBe(1000);
  });

  it('does not stamp modifiedAt or urlAt on a successful fetch', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-2';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      urlAt: 1000,
      modifiedAt: 2000,
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    stubFetch(200, RSS);
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.lastFetched).toBeTypeOf('number');
    expect(feed.modifiedAt).toBe(2000);
    expect(feed.urlAt).toBe(1000);
  });

  it('does not refresh an error feed before retryAt even when lastFetched is old', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    const id = 'feed-id-3';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: Date.now() - 10 * 24 * 3_600_000,
      refreshError: { retryAt: Date.now() + 3_600_000, attempts: 1, lastStatus: 429, lastRetryAfter: null },
    });
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response('', { status: 500 });
    }) as unknown as typeof globalThis.fetch;
    await refreshStaleFeeds();
    await refreshStaleFeeds({ forceAll: true });
    expect(calls).toBe(0);
  });

  it('lets an explicit retry bypass client backoff except after rate limiting', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    await upsertFeed({
      id: 'feed-retry-404',
      url: 'https://retry-404.example/feed.xml',
      title: 'Missing',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
      refreshError: { retryAt: Date.now() + 3_600_000, attempts: 1, lastStatus: 404, lastRetryAfter: null },
    });
    await upsertFeed({
      id: 'feed-retry-429',
      url: 'https://retry-429.example/feed.xml',
      title: 'Limited',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
      refreshError: { retryAt: Date.now() + 3_600_000, attempts: 1, lastStatus: 429, lastRetryAfter: null },
    });
    const requested: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requested.push(String(input));
      return new Response('', { status: 500 });
    }) as unknown as typeof globalThis.fetch;
    await refreshStaleFeeds({ forceAll: true, target: new Set(['feed-retry-404', 'feed-retry-429']) });
    expect(requested).toHaveLength(0);
    await refreshStaleFeeds({ forceAll: true, target: new Set(['feed-retry-404', 'feed-retry-429']), ignoreRetry: true });
    expect(requested).toHaveLength(1);
    expect(decodeURIComponent(requested[0])).toContain('retry-404.example');
  });

  it('lets a requested refresh retry a feed that could not reach Lidora', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    await upsertFeed({
      id: 'feed-retry-unreachable',
      url: 'https://retry-unreachable.example/feed.xml',
      title: 'Unreachable',
      learnedIntervalMs: 3_600_000,
      lastFetched: Date.now(),
      refreshError: { retryAt: Date.now() + 3_600_000, attempts: 5, lastStatus: 0, lastRetryAfter: null },
    });
    const fetchSpy = vi.fn(async () => new Response(null, { status: 304 }));
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;
    const target = new Set(['feed-retry-unreachable']);
    await refreshStaleFeeds({ target });
    expect(fetchSpy).not.toHaveBeenCalled();
    await refreshStaleFeeds({ forceAll: true, target });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('refreshes an error feed once retryAt has passed', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    const id = 'feed-id-4';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
      refreshError: { retryAt: Date.now() - 1000, attempts: 3, lastStatus: 429, lastRetryAfter: null },
    });
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response('', { status: 429 });
    }) as unknown as typeof globalThis.fetch;
    await refreshStaleFeeds();
    expect(calls).toBe(1);
  });

  it('honors Retry-After beyond the generic ceiling without touching learnedIntervalMs', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-5';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    const now = Date.now();
    stubFetch(429, '', { 'Retry-After': String(10 * 3600) });
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.refreshError?.retryAt).toBeGreaterThan(now + 10 * 3_600_000 - 5000);
    expect(feed.refreshError?.retryAt).toBeLessThan(now + 10 * 3_600_000 + 5000);
    expect(feed.refreshError?.lastStatus).toBe(429);
    expect(feed.learnedIntervalMs).toBe(3_600_000);
    expect(feed.lastFetched).toBeNull();
  });

  it('does not clamp an oversized Retry-After at 24h', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-6';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    const now = Date.now();
    stubFetch(429, '', { 'Retry-After': String(48 * 3600) });
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.refreshError?.retryAt).toBeGreaterThan(now + 48 * 3_600_000 - 5000);
    expect(feed.refreshError?.retryAt).toBeLessThan(now + 48 * 3_600_000 + 5000);
  });

  it('honors Retry-After on a 419 response', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-419';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    const now = Date.now();
    stubFetch(419, '', { 'Retry-After': String(48 * 3600) });
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.refreshError?.lastStatus).toBe(419);
    expect(feed.refreshError?.retryAt).toBeGreaterThan(now + 48 * 3_600_000 - 5000);
    expect(feed.refreshError?.retryAt).toBeLessThan(now + 48 * 3_600_000 + 5000);
  });

  it('does not relearn a shorter cadence from an unchanged large snapshot', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'unchanged-snapshot';
    const body = rssWithItems(Array.from({ length: 20 }, (_, index) => `item-${index}`));
    const parsed = parseFeed(body, 'https://x.example/feed.xml')!;
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 60 * 60_000,
      lastFetched: Date.now() - 4 * 60 * 60_000,
    });
    await bulkUpsertItems(parsedToItems(parsed, id));
    stubFetch(200, body);

    await refreshFeed((await getFeed(id))!);

    expect((await getFeed(id))!.learnedIntervalMs).toBe(90 * 60_000);
  });

  it('backs off quiet feeds on 304 and snaps back when new items arrive', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'quiet-backoff';
    await upsertFeed({
      id,
      url: 'https://x.example/quiet.xml',
      title: 'X',
      learnedIntervalMs: 60 * 60_000,
      lastFetched: Date.now() - 2 * 60 * 60_000,
      etag: '"v1"',
    });
    stubFetch(304, '');
    await refreshFeed((await getFeed(id))!);
    expect((await getFeed(id))!.learnedIntervalMs).toBe(90 * 60_000);

    await upsertFeed({
      ...(await getFeed(id))!,
      lastFetched: Date.now() - 24 * 60 * 60_000,
    });
    stubFetch(200, rssWithItems(['fresh-1']));
    await refreshFeed((await getFeed(id))!);
    expect((await getFeed(id))!.learnedIntervalMs).toBe(60 * 60_000);
  });

  it('stores feed HTML in the body store on refresh and replaces a cached extraction when it changes', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-with-content';
    const date = new Date(Date.now() - 60_000).toUTCString();
    const rss = (html: string) => `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>X</title><link>https://x.example</link><description>d</description><item><guid>post</guid><title>Post</title><link>https://x.example/post</link><pubDate>${date}</pubDate><content:encoded><![CDATA[${html}]]></content:encoded></item></channel></rss>`;
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });

    stubFetch(200, rss('<p>First version</p>'));
    await refreshFeed((await getFeed(id))!);
    expect(await getItemBody(`${id}::post`)).toEqual({
      id: `${id}::post`,
      feedId: id,
      html: '<p>First version</p>',
      htmlBaseUrl: 'https://x.example/feed.xml',
    });
    expect('html' in ((await (await getDb()).get('items', `${id}::post`)) ?? {})).toBe(false);

    await saveExtractedHtml({ id: `${id}::post`, feedId: id }, '<p>Extracted</p>');
    stubFetch(200, rss('<p>Second version</p>'));
    await refreshFeed((await getFeed(id))!);
    expect(await getItemBody(`${id}::post`)).toEqual({
      id: `${id}::post`,
      feedId: id,
      html: '<p>Second version</p>',
      htmlBaseUrl: 'https://x.example/feed.xml',
    });
  });

  it('learns cadence from new IDs and respects the minimum interval', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'new-arrivals';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 31 * 60_000,
      lastFetched: Date.now() - 4 * 60 * 60_000,
    });
    stubFetch(200, rssWithItems(Array.from({ length: 20 }, (_, index) => `new-${index}`)));

    await refreshFeed((await getFeed(id))!);

    expect((await getFeed(id))!.learnedIntervalMs).toBe(30 * 60_000);
  });

  it('uses stable jitter without scheduling before the learned interval', async () => {
    const { scheduledFeedDueAt, stableFeedJitter } = await import('../src/feeds/scheduler');
    const startedAt = 1_000_000;
    const feed = {
      id: 'stable-jitter',
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 60 * 60_000,
      lastFetched: startedAt - 2 * 60 * 60_000,
    };
    const due = scheduledFeedDueAt(feed, startedAt, startedAt);

    expect(stableFeedJitter(feed.id)).toBe(stableFeedJitter(feed.id));
    expect(due).toBe(startedAt + stableFeedJitter(feed.id));
    expect(due).toBeGreaterThanOrEqual(feed.lastFetched + feed.learnedIntervalMs);
    expect(due).toBeLessThan(startedAt + 15 * 60_000);
  });

  it('escalates generic errors exponentially from 30min to a 6h ceiling', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-7';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    const deltas: number[] = [];
    for (let i = 0; i < 6; i++) {
      const now = Date.now();
      stubFetch(500, '');
      await refreshFeed((await getFeed(id))!);
      const feed = (await getFeed(id))!;
      deltas.push(feed.refreshError!.retryAt - now);
    }
    expect(deltas[0]).toBeGreaterThan(29 * 60_000);
    expect(deltas[0]).toBeLessThan(31 * 60_000);
    expect(deltas[1]).toBeGreaterThan(59 * 60_000);
    expect(deltas[1]).toBeLessThan(61 * 60_000);
    expect(deltas[2]).toBeGreaterThan(119 * 60_000);
    expect(deltas[2]).toBeLessThan(121 * 60_000);
    expect(deltas[4]).toBeGreaterThan(359 * 60_000);
    expect(deltas[4]).toBeLessThan(361 * 60_000);
    expect(deltas[5]).toBeGreaterThan(359 * 60_000);
    expect(deltas[5]).toBeLessThan(361 * 60_000);
  });

  it('clears error state and resets an inflated learnedIntervalMs on success', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-8';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 24 * 3_600_000,
      lastFetched: null,
      lastError: 'HTTP 429',
      refreshError: { retryAt: Date.now() + 3_600_000, attempts: 4, lastStatus: 429, lastRetryAfter: 3600 },
    });
    stubFetch(200, RSS);
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.refreshError).toBeNull();
    expect(feed.lastError).toBeNull();
    expect(feed.learnedIntervalMs).toBe(60 * 60 * 1000);
  });

  it('clears error state on 304 but leaves learnedIntervalMs unchanged', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-9';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 24 * 3_600_000,
      lastFetched: null,
      lastError: 'HTTP 429',
      refreshError: { retryAt: Date.now() + 3_600_000, attempts: 4, lastStatus: 429, lastRetryAfter: 3600 },
      etag: '"abc"',
    });
    stubFetch(304, '');
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.refreshError).toBeNull();
    expect(feed.lastError).toBeNull();
    expect(feed.learnedIntervalMs).toBe(24 * 3_600_000);
  });

  it('backs off parse failures as generic errors without touching learnedIntervalMs', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'feed-id-10';
    await upsertFeed({
      id,
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    const now = Date.now();
    stubFetch(200, 'this is not a feed');
    await refreshFeed((await getFeed(id))!);
    const feed = (await getFeed(id))!;
    expect(feed.refreshError?.lastStatus).toBe(200);
    expect(feed.refreshError?.retryAt).toBeGreaterThan(now + 29 * 60_000);
    expect(feed.refreshError?.retryAt).toBeLessThan(now + 31 * 60_000);
    expect(feed.lastError).toBe('Failed to parse feed');
    expect(feed.learnedIntervalMs).toBe(3_600_000);
  });

});

describe('refresh prioritisation', () => {
  const ids = ['priority-a', 'priority-b', 'priority-c', 'priority-d', 'priority-e', 'priority-f', 'priority-g', 'priority-h'];

  async function seed(tags: Record<string, string[]> = {}): Promise<void> {
    for (const id of ids) {
      await upsertFeed({
        id,
        url: `https://${id}.example/feed.xml`,
        title: id,
        tags: tags[id],
        learnedIntervalMs: 3_600_000,
        lastFetched: null,
      });
    }
  }

  function requestedId(call: string): string | undefined {
    return ids.find((id) => call.includes(`${id}.example`));
  }

  function deferFetches() {
    const calls: string[] = [];
    const releases: Array<() => void> = [];
    let open = true;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      if (open) await new Promise<void>((resolve) => { releases.push(resolve); });
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;
    return {
      calls,
      releases,
      releaseAll: () => {
        open = false;
        for (const release of releases) release();
      },
    };
  }

  afterEach(async () => {
    const { setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    setRefreshScopeProvider(null);
    setOnRefresh(null);
  });

  it('fetches the river, tag context, then remaining feeds', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider } = await import('../src/feeds/scheduler');
    await seed({
      'priority-a': ['news'],
      'priority-b': ['news'],
      'priority-f': ['news'],
    });
    setRefreshScopeProvider(() => ({ riverScope: 'priority-f', activeTags: ['news'] }));
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds();

    expect(calls).toHaveLength(8);
    expect(calls.slice(0, 4).map(requestedId)).toEqual([
      'priority-f',
      'priority-a',
      'priority-b',
      'priority-c',
    ]);
  });

  it('retains normal order and one final callback in All mode', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    await seed();
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: [] }));
    const callback = vi.fn(async () => {});
    setOnRefresh(callback);
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds();

    expect(calls.slice(0, 4).map(requestedId)).toEqual(ids.slice(0, 4));
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('promotes a newly selected pending feed without duplicating in-flight fetches', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider } = await import('../src/feeds/scheduler');
    await seed();
    let riverScope: string | null = null;
    setRefreshScopeProvider(() => ({ riverScope, activeTags: [] }));
    const deferred = deferFetches();
    const cycle = refreshStaleFeeds();
    try {
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(4));
      riverScope = 'priority-b';
      deferred.releases[0]!();
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(5));
      expect(requestedId(deferred.calls[4]!)).toBe('priority-e');
      expect(deferred.calls.filter((call) => requestedId(call) === 'priority-b')).toHaveLength(1);

      riverScope = 'priority-h';
      deferred.releases[1]!();
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(6));
      expect(requestedId(deferred.calls[5]!)).toBe('priority-h');

      deferred.releases[2]!();
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(7));
      expect(requestedId(deferred.calls[6]!)).toBe('priority-f');
      deferred.releases[3]!();
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(8));
      expect(requestedId(deferred.calls[7]!)).toBe('priority-g');
    } finally {
      deferred.releaseAll();
      await cycle;
    }
    expect(deferred.calls).toHaveLength(8);
    expect(new Set(deferred.calls.map(requestedId)).size).toBe(8);
  });

  it('reconciles the river tier early and still reconciles at cycle end', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    await seed();
    markActive();
    setRefreshScopeProvider(() => ({ riverScope: 'priority-a', activeTags: [] }));
    const callback = vi.fn(async () => {});
    setOnRefresh(callback);
    const deferred = deferFetches();
    let settled = false;
    const cycle = refreshStaleFeeds().then(() => { settled = true; });
    try {
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(4));
      deferred.releases[0]!();
      await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
      expect(settled).toBe(false);
    } finally {
      deferred.releaseAll();
      await cycle;
    }
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('does not repeat early reconciliation when returning to a previous river', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    await seed();
    markActive();
    let riverScope: string | null = 'priority-a';
    setRefreshScopeProvider(() => ({ riverScope, activeTags: [] }));
    const callback = vi.fn(async () => {});
    setOnRefresh(callback);
    const deferred = deferFetches();
    const cycle = refreshStaleFeeds();
    try {
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(4));
      deferred.releases[0]!();
      await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(5));

      riverScope = 'priority-b';
      deferred.releases[1]!();
      await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(2));
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(6));

      riverScope = 'priority-a';
      deferred.releases[2]!();
      await vi.waitFor(() => expect(deferred.calls).toHaveLength(7));
      expect(callback).toHaveBeenCalledTimes(2);
    } finally {
      deferred.releaseAll();
      await cycle;
    }
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it('continues remaining tiers when the prioritised feed fails', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider } = await import('../src/feeds/scheduler');
    await seed();
    setRefreshScopeProvider(() => ({ riverScope: 'priority-a', activeTags: [] }));
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const call = decodeURIComponent(String(input));
      calls.push(call);
      return requestedId(call) === 'priority-a'
        ? new Response('', { status: 500 })
        : new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds();

    expect(calls).toHaveLength(8);
    expect((await getFeed('priority-a'))?.refreshError?.lastStatus).toBe(500);
    expect((await getFeed('priority-f'))?.lastFetched).toBeTypeOf('number');
  });
});

describe('refresh status', () => {
  async function seed(id: string, sourceFetchedAt: number | null): Promise<void> {
    await upsertFeed({
      id,
      url: `https://${id}.example/feed.xml`,
      title: 'Feed',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
      sourceFetchedAt,
    });
  }

  it('records when the server received the feed and its next check', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    await seed('status-feed', null);
    stubFetch(200, RSS, { Age: '2400', 'X-Lidora-Retry-After': '900' });
    const now = Date.now();
    await refreshFeed((await getFeed('status-feed'))!);
    const feed = (await getFeed('status-feed'))!;
    expect(feed.sourceFetchedAt).toBeGreaterThan(now - 2_400_000 - 5000);
    expect(feed.sourceFetchedAt).toBeLessThan(now - 2_400_000 + 5000);
    expect(feed.nextCheckAt).toBeGreaterThan(now + 895_000);
    expect(feed.nextCheckAt).toBeLessThan(now + 905_000);

    stubFetch(304, '');
    await refreshFeed(feed);
    const refreshed = (await getFeed('status-feed'))!;
    expect(refreshed.nextCheckAt).toBeNull();
    expect(refreshed.sourceFetchedAt).toBeGreaterThanOrEqual(now);
  });

  it('keeps a rate limit on a recently received feed quiet but still backs off', async () => {
    const { refreshFeed, fetchingState } = await import('../src/feeds/scheduler');
    await seed('quiet-feed', Date.now() - 2 * 3_600_000);
    stubFetch(429, '', { 'Retry-After': '600' });
    await refreshFeed((await getFeed('quiet-feed'))!);
    expect(fetchingState.feedErrors()['quiet-feed']).toBeUndefined();
    expect((await getFeed('quiet-feed'))!.refreshError?.lastStatus).toBe(429);
  });

  it('shows non-transient and prolonged failures', async () => {
    const { refreshFeed, fetchingState } = await import('../src/feeds/scheduler');
    await seed('gone-feed', Date.now() - 60_000);
    stubFetch(404, 'missing');
    await refreshFeed((await getFeed('gone-feed'))!);
    expect(fetchingState.feedErrors()['gone-feed']).toBe('HTTP 404');

    await seed('prolonged-feed', Date.now() - 25 * 3_600_000);
    stubFetch(429, '');
    await refreshFeed((await getFeed('prolonged-feed'))!);
    expect(fetchingState.feedErrors()['prolonged-feed']).toBe('HTTP 429');

    await seed('new-feed', null);
    stubFetch(503, '');
    await refreshFeed((await getFeed('new-feed'))!);
    expect(fetchingState.feedErrors()['new-feed']).toBe('HTTP 503');
  });

  it('adopts the same permanent redirect after two independent fetches', async () => {
    const { refreshFeed } = await import('../src/feeds/scheduler');
    const id = 'redirect-feed';
    await upsertFeed({
      id,
      url: 'https://old.example/feed.xml',
      urlAt: 1000,
      modifiedAt: 2000,
      title: 'Feed',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    const destination = 'https://new.example/feed.xml';
    globalThis.fetch = (async () => new Response(RSS, {
      status: 200,
      headers: { 'X-Lidora-Cache': 'miss', 'X-Lidora-Permanent-Redirect': destination },
    })) as unknown as typeof globalThis.fetch;

    await refreshFeed((await getFeed(id))!);
    expect((await getFeed(id))?.url).toBe('https://old.example/feed.xml');
    expect((await getFeed(id))?.redirectCandidateCount).toBe(1);

    globalThis.fetch = (async () => new Response(RSS, {
      status: 200,
      headers: { 'X-Lidora-Cache': 'hit', 'X-Lidora-Permanent-Redirect': destination },
    })) as unknown as typeof globalThis.fetch;
    await refreshFeed((await getFeed(id))!);
    expect((await getFeed(id))?.redirectCandidateCount).toBe(1);

    globalThis.fetch = (async () => new Response(RSS, {
      status: 200,
      headers: { 'X-Lidora-Cache': 'revalidated', 'X-Lidora-Permanent-Redirect': destination },
    })) as unknown as typeof globalThis.fetch;
    await refreshFeed((await getFeed(id))!);
    const updated = (await getFeed(id))!;
    expect(updated.url).toBe(destination);
    expect(updated.urlAt).toBeGreaterThan(1000);
    expect(updated.modifiedAt).toBe(2000);
    expect(updated.redirectCandidateUrl).toBeNull();
  });

  it('marks a 410 feed removed and does not refresh it again automatically', async () => {
    const { refreshFeed, refreshStaleFeeds } = await import('../src/feeds/scheduler');
    const id = 'gone-feed';
    await upsertFeed({
      id,
      url: 'https://gone.example/feed.xml',
      title: 'Gone',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
    });
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response('Gone', { status: 410 });
    }) as unknown as typeof globalThis.fetch;

    await refreshFeed((await getFeed(id))!);
    expect((await getFeed(id))?.removedAt).toBeTypeOf('number');
    await refreshStaleFeeds({ forceAll: true });
    expect(calls).toBe(1);
  });
});


describe('new feed arrival', () => {
  it('makes a never-fetched feed due at once without jitter', async () => {
    const { scheduledFeedDueAt, stableFeedJitter } = await import('../src/feeds/scheduler');
    const startedAt = 1_000_000;
    const now = startedAt + 1000;
    const feed = { id: 'new-feed-due', url: 'https://x.example/feed.xml', title: 'X', learnedIntervalMs: 3_600_000, lastFetched: null };
    expect(stableFeedJitter(feed.id)).toBeGreaterThan(0);
    expect(scheduledFeedDueAt(feed, startedAt, now)).toBe(now);
    expect(scheduledFeedDueAt(feed, null, now)).toBe(now);
  });

  it('keeps the retry time for a never-fetched feed with a pending retry', async () => {
    const { scheduledFeedDueAt, stableFeedJitter } = await import('../src/feeds/scheduler');
    const startedAt = 1_000_000;
    const retryAt = startedAt + 600_000;
    const feed = {
      id: 'new-feed-retry',
      url: 'https://x.example/feed.xml',
      title: 'X',
      learnedIntervalMs: 3_600_000,
      lastFetched: null,
      refreshError: { retryAt, attempts: 1, lastStatus: 500, lastRetryAfter: null },
    };
    expect(scheduledFeedDueAt(feed, startedAt, startedAt)).toBe(retryAt + stableFeedJitter(feed.id));
  });

  it('fetches only never-fetched feeds without a pending retry', async () => {
    const { fetchNewFeeds, fetchingState } = await import('../src/feeds/scheduler');
    const base = { learnedIntervalMs: 3_600_000 };
    await upsertFeed({ id: 'arrival-new', url: 'https://new.example/feed.xml', title: 'New', lastFetched: null, ...base });
    await upsertFeed({ id: 'arrival-fetched', url: 'https://fetched.example/feed.xml', title: 'Fetched', lastFetched: Date.now(), ...base });
    await upsertFeed({
      id: 'arrival-retry',
      url: 'https://retry.example/feed.xml',
      title: 'Retry',
      lastFetched: null,
      refreshError: { retryAt: Date.now() - 1000, attempts: 1, lastStatus: 500, lastRetryAfter: null },
      ...base,
    });
    await upsertFeed({ id: 'arrival-removed', url: 'https://removed.example/feed.xml', title: 'Removed', lastFetched: null, removedAt: 1, ...base });
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(rssWithItems(['one']), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    await fetchNewFeeds();

    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain(encodeURIComponent('https://new.example/feed.xml'));
    expect((await getFeed('arrival-new'))?.lastFetched).toBeTypeOf('number');
    expect(fetchingState.inFlight()).toBe(0);

    await fetchNewFeeds();
    expect(calls).toHaveLength(1);
  });

  it('reloads the library through the refresh callback', async () => {
    const { fetchNewFeeds, setOnRefresh } = await import('../src/feeds/scheduler');
    await upsertFeed({ id: 'arrival-reload', url: 'https://reload.example/feed.xml', title: 'Reload', learnedIntervalMs: 3_600_000, lastFetched: null });
    stubFetch(200, rssWithItems(['one']));
    const callback = vi.fn();
    setOnRefresh(callback);
    try {
      await fetchNewFeeds();
    } finally {
      setOnRefresh(null);
    }
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('does not fetch a feed twice when arrival overlaps another refresh', async () => {
    const { fetchNewFeeds, refreshStaleFeeds } = await import('../src/feeds/scheduler');
    await upsertFeed({ id: 'arrival-overlap', url: 'https://overlap.example/feed.xml', title: 'Overlap', learnedIntervalMs: 3_600_000, lastFetched: null });
    let calls = 0;
    let release: (() => void) | undefined;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    globalThis.fetch = (async () => {
      calls++;
      await blocked;
      return new Response(rssWithItems(['one']), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    const arrival = fetchNewFeeds();
    const manual = refreshStaleFeeds({ forceAll: true, target: new Set(['arrival-overlap']) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    release!();
    await Promise.all([arrival, manual]);

    expect(calls).toBe(1);
  });

  it('records a first-fetch failure for display', async () => {
    const { fetchNewFeeds, fetchingState } = await import('../src/feeds/scheduler');
    await upsertFeed({ id: 'arrival-fail', url: 'https://fail.example/feed.xml', title: 'Fail', learnedIntervalMs: 3_600_000, lastFetched: null });
    stubFetch(404, 'nope');
    await fetchNewFeeds();
    expect(fetchingState.feedErrors()['arrival-fail']).toBeTypeOf('string');
    expect((await getFeed('arrival-fail'))?.refreshError).toBeTruthy();
  });
});

describe('server coverage', () => {
  it('skips covered feeds in automatic refreshes but not manual or first fetches', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    const { setServerCoverage, clearServerCoverage } = await import('../src/sync/coverage');
    const old = Date.now() - 3 * 60 * 60_000;
    await upsertFeed({ id: 'covered', url: 'https://covered.example/feed.xml', title: 'C', learnedIntervalMs: 3_600_000, lastFetched: old });
    await upsertFeed({ id: 'uncovered', url: 'https://uncovered.example/feed.xml', title: 'U', learnedIntervalMs: 3_600_000, lastFetched: old });
    await upsertFeed({ id: 'covered-new', url: 'https://covered-new.example/feed.xml', title: 'N', learnedIntervalMs: 3_600_000, lastFetched: null });
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;
    setServerCoverage(['covered', 'covered-new']);
    try {
      await refreshStaleFeeds();
      expect(calls.some((url) => url.includes('https://covered.example/'))).toBe(false);
      expect(calls.some((url) => url.includes('https://uncovered.example/'))).toBe(true);
      expect(calls.some((url) => url.includes('https://covered-new.example/'))).toBe(true);

      calls.length = 0;
      await refreshStaleFeeds({ forceAll: true, target: new Set(['covered']) });
      expect(calls).toHaveLength(1);
      expect(calls[0]).toContain('https://covered.example/');
    } finally {
      clearServerCoverage();
    }
  });

  it('re-checks covered feeds on arrival only when last checked over an hour ago', async () => {
    const { refreshStaleFeeds, ARRIVAL_RECHECK_MS } = await import('../src/feeds/scheduler');
    const { setServerCoverage, clearServerCoverage } = await import('../src/sync/coverage');
    const day = 24 * 3_600_000;
    await upsertFeed({ id: 'polled-old', url: 'https://polled-old.example/feed.xml', title: 'O', learnedIntervalMs: day, lastFetched: Date.now() - ARRIVAL_RECHECK_MS - 1_000 });
    await upsertFeed({ id: 'polled-recent', url: 'https://polled-recent.example/feed.xml', title: 'R', learnedIntervalMs: 1_800_000, lastFetched: Date.now() - ARRIVAL_RECHECK_MS + 60_000 });
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;
    setServerCoverage(['polled-old', 'polled-recent']);
    try {
      await refreshStaleFeeds();
      expect(calls).toHaveLength(0);

      await refreshStaleFeeds({ catchUp: true });
      expect(calls).toHaveLength(1);
      expect(calls[0]).toContain('https://polled-old.example/');

      await refreshStaleFeeds({ catchUp: true });
      expect(calls).toHaveLength(1);
    } finally {
      clearServerCoverage();
    }
  });

  it('fetches quiet feeds on arrival once an hour old, but not on a scheduled run', async () => {
    const { refreshStaleFeeds, ARRIVAL_RECHECK_MS } = await import('../src/feeds/scheduler');
    const day = 24 * 60 * 60 * 1000;
    const retryLater = { retryAt: Date.now() + day, attempts: 1, lastStatus: 503, lastRetryAfter: null };
    await upsertFeed({ id: 'quiet-old', url: 'https://quiet-old.example/feed.xml', title: 'O', learnedIntervalMs: day, lastFetched: Date.now() - ARRIVAL_RECHECK_MS - 1_000 });
    await upsertFeed({ id: 'quiet-recent', url: 'https://quiet-recent.example/feed.xml', title: 'R', learnedIntervalMs: day, lastFetched: Date.now() - ARRIVAL_RECHECK_MS + 60_000 });
    await upsertFeed({ id: 'quiet-failing', url: 'https://quiet-failing.example/feed.xml', title: 'F', learnedIntervalMs: day, lastFetched: Date.now() - 3 * ARRIVAL_RECHECK_MS, refreshError: retryLater });
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds();
    expect(calls).toHaveLength(0);

    await refreshStaleFeeds({ catchUp: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('https://quiet-old.example/');

    await refreshStaleFeeds({ catchUp: true });
    expect(calls).toHaveLength(1);
  });

  it('refreshes covered feeds again once coverage expires', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    const { setServerCoverage, clearServerCoverage, COVERAGE_VALIDITY_MS } = await import('../src/sync/coverage');
    await upsertFeed({ id: 'lapsed', url: 'https://lapsed.example/feed.xml', title: 'L', learnedIntervalMs: 3_600_000, lastFetched: Date.now() - 3 * 60 * 60_000 });
    let calls = 0;
    globalThis.fetch = (async () => { calls++; return new Response(null, { status: 304 }); }) as unknown as typeof globalThis.fetch;
    setServerCoverage(['lapsed'], Date.now() - COVERAGE_VALIDITY_MS);
    try {
      await refreshStaleFeeds();
      expect(calls).toBe(1);
    } finally {
      clearServerCoverage();
    }
  });
});

describe('automatic work while idle', () => {
  it('runs the scheduled sync only on active, visible ticks', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'Date'] });
    const { startScheduler, stopScheduler, setOnScheduledSync } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    let syncs = 0;
    setOnScheduledSync(async () => { syncs++; });
    globalThis.fetch = (async () => new Response(null, { status: 304 })) as unknown as typeof globalThis.fetch;
    try {
      markActive();
      startScheduler();
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      markActive();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(syncs).toBe(1);

      await vi.advanceTimersByTimeAsync(15 * 60_000);
      expect(syncs).toBe(1);

      document.dispatchEvent(new Event('mousemove'));
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(syncs).toBe(2);
    } finally {
      stopScheduler();
      setOnScheduledSync(null);
      vi.useRealTimers();
    }
  });

  it('does not refresh due feeds while the user is idle', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'Date'] });
    const { startScheduler, stopScheduler } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    await upsertFeed({ id: 'idle-due', url: 'https://idle-due.example/feed.xml', title: 'I', learnedIntervalMs: 3_600_000, lastFetched: Date.now() - 50 * 60_000 });
    let calls = 0;
    globalThis.fetch = (async () => { calls++; return new Response(null, { status: 304 }); }) as unknown as typeof globalThis.fetch;
    try {
      markActive();
      startScheduler();
      await vi.advanceTimersByTimeAsync(40 * 60_000);
      expect(calls).toBe(0);
    } finally {
      stopScheduler();
      vi.useRealTimers();
    }
  });
});

describe('catch-up on arrival', () => {
  const HOUR = 3_600_000;
  const jittered = ['arrive-a', 'arrive-b', 'arrive-c'];

  async function seedDue(ids: string[]): Promise<void> {
    for (const id of ids) {
      await upsertFeed({ id, url: `https://${id}.example/feed.xml`, title: id, learnedIntervalMs: HOUR, lastFetched: Date.now() - 5 * HOUR });
    }
  }

  afterEach(async () => {
    const { stopScheduler, setOnRefresh, setRefreshScopeProvider } = await import('../src/feeds/scheduler');
    stopScheduler();
    setOnRefresh(null);
    setRefreshScopeProvider(null);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('fetches overdue feeds at launch without waiting for their jitter', async () => {
    const { startScheduler, stableFeedJitter } = await import('../src/feeds/scheduler');
    await seedDue(jittered);
    await upsertFeed({ id: 'arrive-fresh', url: 'https://arrive-fresh.example/feed.xml', title: 'F', learnedIntervalMs: HOUR, lastFetched: Date.now() - 60_000 });
    expect(Math.min(...jittered.map(stableFeedJitter))).toBeGreaterThan(5_000);
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(decodeURIComponent(String(input)));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    startScheduler();

    await vi.waitFor(() => expect(calls).toHaveLength(3));
    expect(calls.some((url) => url.includes('arrive-fresh'))).toBe(false);
  });

  it('starts with the feeds being viewed, including server-polled ones, and offers them first', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    const { setServerCoverage, clearServerCoverage } = await import('../src/sync/coverage');
    const { markActive } = await import('../src/util/idle');
    const ids = Array.from({ length: 12 }, (_, index) => `view-${String(index).padStart(2, '0')}`);
    const viewed = ['view-09', 'view-11'];
    await seedDue(ids);
    for (const id of viewed) await upsertFeed({ ...(await getFeed(id))!, tags: ['viewed'] });
    markActive();
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: ['viewed'] }));
    const calls: string[] = [];
    let releaseOthers: (() => void) | undefined;
    const others = new Promise<void>((resolve) => { releaseOthers = resolve; });
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const id = ids.find((entry) => String(input).includes(entry))!;
      calls.push(id);
      if (!viewed.includes(id)) await others;
      return new Response(rssWithItems(['one']), { status: 200 });
    }) as unknown as typeof globalThis.fetch;
    const callback = vi.fn(async () => {});
    setOnRefresh(callback);
    setServerCoverage(['view-11']);

    const cycle = refreshStaleFeeds({ catchUp: true });
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1), { timeout: 900 });
      expect(calls.slice(0, 2)).toEqual(viewed);
    } finally {
      releaseOthers!();
      await cycle;
      clearServerCoverage();
    }
    expect(calls).toHaveLength(12);
  });

  it('fetches each feed once when two arrival refreshes overlap', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider } = await import('../src/feeds/scheduler');
    const ids = Array.from({ length: 12 }, (_, index) => `overlap-${index}`);
    await seedDue(ids);
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: [] }));
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      await new Promise((resolve) => setTimeout(resolve, 10));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await Promise.all([refreshStaleFeeds({ catchUp: true }), refreshStaleFeeds({ catchUp: true })]);

    expect(calls).toHaveLength(12);
  });

  it('reconciles new articles while slower feeds are still pending', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    await seedDue(['slow-feed', 'quick-feed']);
    markActive();
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: [] }));
    const callback = vi.fn(async () => {});
    setOnRefresh(callback);
    let releaseSlow: (() => void) | undefined;
    const slow = new Promise<void>((resolve) => { releaseSlow = resolve; });
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).includes('slow-feed')) await slow;
      return new Response(rssWithItems(['one']), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    const cycle = refreshStaleFeeds({ catchUp: true });
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1), { timeout: 3_000 });
      expect((await getFeed('slow-feed'))!.lastFetched).toBeLessThan(Date.now() - 4 * HOUR);
    } finally {
      releaseSlow!();
      await cycle;
    }
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('fetches the most overdue feeds first within the visible scope', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider } = await import('../src/feeds/scheduler');
    const lastFetched = Date.now() - 3 * HOUR;
    const intervals: Array<[string, number]> = [['order-quiet', 24], ['order-daily', 12], ['order-busy', 0.5], ['order-hourly', 1], ['order-slow', 6]];
    for (const [id, hours] of intervals) {
      await upsertFeed({ id, url: `https://${id}.example/feed.xml`, title: id, learnedIntervalMs: hours * HOUR, lastFetched });
    }
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: [] }));
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(new URL(new URL(String(input), 'https://lidora.test').searchParams.get('url')!).hostname.replace('.example', ''));
      return new Response(null, { status: 304 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds({ catchUp: true });

    expect(calls).toEqual(['order-busy', 'order-hourly', 'order-slow', 'order-daily', 'order-quiet']);
  });

  it('offers the first new articles within half a second while other feeds are pending', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    await seedDue(['pending-feed', 'ready-feed']);
    markActive();
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: [] }));
    const callback = vi.fn(async () => {});
    setOnRefresh(callback);
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).includes('pending-feed')) await pending;
      return new Response(rssWithItems(['one']), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    const cycle = refreshStaleFeeds({ catchUp: true });
    try {
      await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1), { timeout: 500 });
    } finally {
      release!();
      await cycle;
    }
  });

  it('spaces out reconciles that are expensive', async () => {
    const { refreshStaleFeeds, setRefreshScopeProvider, setOnRefresh } = await import('../src/feeds/scheduler');
    const { markActive } = await import('../src/util/idle');
    await seedDue(Array.from({ length: 48 }, (_, index) => `costly-${index}`));
    markActive();
    setRefreshScopeProvider(() => ({ riverScope: null, activeTags: [] }));
    const spans: Array<{ start: number; end: number }> = [];
    setOnRefresh(async () => {
      const start = Date.now();
      await new Promise((resolve) => setTimeout(resolve, 400));
      spans.push({ start, end: Date.now() });
    });
    globalThis.fetch = (async () => {
      await new Promise((resolve) => setTimeout(resolve, 320));
      return new Response(rssWithItems(['one']), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds({ catchUp: true });

    expect(spans.length).toBeGreaterThanOrEqual(3);
    expect(spans[1].start - spans[0].end).toBeGreaterThanOrEqual(1_500);
  }, 15_000);

  it('leaves feeds untouched while the browser is offline', async () => {
    const { refreshStaleFeeds } = await import('../src/feeds/scheduler');
    await seedDue(['offline-feed']);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fetchSpy = vi.fn(async () => new Response(null, { status: 304 }));
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;

    await refreshStaleFeeds({ catchUp: true });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await getFeed('offline-feed'))!.refreshError).toBeUndefined();
  });

  it('retries soon, without jitter, when the Lidora server could not be reached', async () => {
    const { refreshFeed, scheduledFeedDueAt } = await import('../src/feeds/scheduler');
    await seedDue(['unreachable-feed']);
    globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof globalThis.fetch;
    const before = Date.now();

    await refreshFeed((await getFeed('unreachable-feed'))!);
    const first = (await getFeed('unreachable-feed'))!;
    expect(first.refreshError!.retryAt - before).toBeGreaterThanOrEqual(60_000);
    expect(first.refreshError!.retryAt - before).toBeLessThan(65_000);
    expect(scheduledFeedDueAt(first, before)).toBe(first.refreshError!.retryAt);

    await refreshFeed(first);
    expect((await getFeed('unreachable-feed'))!.refreshError!.retryAt - before).toBeGreaterThanOrEqual(120_000);
  });
});
