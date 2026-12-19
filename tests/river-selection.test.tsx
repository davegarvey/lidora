import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { AppProvider, useApp, type AppContext } from '../src/state';
import { Sidebar } from '../src/components/Sidebar';
import { upsertFeed } from '../src/db/feeds';
import { bulkUpsertItems } from '../src/db/items';
import { getDb } from '../src/db/open';
import { setMeta } from '../src/db/meta';
import { refreshStaleFeeds, setRefreshScopeProvider, startScheduler, type RefreshScopeSelection } from '../src/feeds/scheduler';
import type { Feed, Item } from '../src/db/types';

vi.mock('../src/feeds/scheduler', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/feeds/scheduler')>(),
  startScheduler: vi.fn(),
  stopScheduler: vi.fn(),
  refreshStaleFeeds: vi.fn(async () => {}),
  fetchNewFeeds: vi.fn(async () => {}),
  setRefreshScopeProvider: vi.fn(),
}));
vi.mock('../src/sync/init', () => ({
  bootSync: vi.fn(async () => {}),
  pullIfStale: vi.fn(async () => {}),
  pullNow: vi.fn(async () => {}),
  settlePulls: vi.fn(async () => {}),
  triggerFirstTime: vi.fn(async () => {}),
}));
vi.mock('../src/sync/capabilities', () => ({
  isSyncAvailable: async () => false,
  getSyncCapabilities: async () => ({ sync: false, stats: false, items: false }),
  isStatsSyncAvailable: async () => false,
  isItemSyncAvailable: async () => false,
  resetSyncCapabilityCache: () => {},
}));

let ctx: AppContext;
let dispose: (() => void) | undefined;

function Probe() {
  ctx = useApp();
  return null;
}

const feed = (id: string, tags: string[]): Feed => ({
  id,
  url: `https://${id}.example/feed`,
  title: id,
  tags,
  lastFetched: Date.now(),
  learnedIntervalMs: 3_600_000,
});

const item = (feedId: string, publishedAt: number): Item => ({
  id: `${feedId}::item`,
  feedId,
  guid: 'item',
  title: `${feedId} item`,
  publishedAt,
  updatedAt: publishedAt,
  excerpt: '',
  read: false,
  starred: false,
  createdAt: publishedAt,
});

beforeEach(async () => {
  const db = await getDb();
  for (const store of ['feeds', 'items', 'itemBodies', 'itemFlags', 'feedStats', 'readMarkers', 'meta'] as const) await db.clear(store);
  await Promise.all([
    upsertFeed(feed('news-a', ['news'])),
    upsertFeed(feed('news-b', ['news'])),
    upsertFeed(feed('design', ['design'])),
  ]);
  await bulkUpsertItems([item('news-a', 3), item('news-b', 2), item('design', 1)]);
  window.innerWidth = 1200;
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia;
  history.replaceState(null, '', '/');
  document.body.innerHTML = '';
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 304 })));
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function mount(withSidebar = false) {
  dispose = render(() => <AppProvider>{withSidebar ? <Sidebar /> : null}<Probe /></AppProvider>, document.body);
  await vi.waitFor(() => expect(ctx.hydrated()).toBe(true));
}

function feedRow(feedId: string): HTMLElement {
  const row = [...document.querySelectorAll<HTMLElement>('.feed')]
    .find((entry) => entry.querySelector('.title')?.textContent === feedId);
  if (!row) throw new Error(`Feed row not found: ${feedId}`);
  return row;
}

describe('river feed and tag selection', () => {
  it('preserves the tag while narrowing to a feed and clears both for All', async () => {
    await mount();
    expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a', 'news-b', 'design']);

    ctx.toggleTag('news');
    await vi.waitFor(() => expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a', 'news-b']));

    ctx.setRiverScope('news-a');
    await ctx.reloadItems();
    expect(ctx.state.activeTags).toEqual(['news']);
    expect(ctx.state.riverScope).toBe('news-a');
    expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a']);

    ctx.setRiverScope(null);
    await ctx.reloadItems();
    expect(ctx.state.activeTags).toEqual([]);
    expect(ctx.state.riverScope).toBeNull();
    expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a', 'news-b', 'design']);
  });

  it('provides the restored selection before the boot scheduler starts', async () => {
    await setMeta('settings', { lastFeedUrl: 'https://news-a.example/feed' });
    await mount();

    expect(ctx.state.riverScope).toBe('news-a');
    const provider = vi.mocked(setRefreshScopeProvider).mock.calls.at(-1)?.[0];
    expect(provider).toBeTypeOf('function');
    expect(provider!()).toEqual({ riverScope: 'news-a', activeTags: [] });
    const providerOrder = vi.mocked(setRefreshScopeProvider).mock.invocationCallOrder.at(-1)!;
    const schedulerOrder = vi.mocked(startScheduler).mock.invocationCallOrder.at(-1)!;
    expect(providerOrder).toBeLessThan(schedulerOrder);
  });

  it('uses the restored selection for a foreground refresh', async () => {
    await setMeta('settings', { lastFeedUrl: 'https://news-a.example/feed' });
    await mount();
    const provider = vi.mocked(setRefreshScopeProvider).mock.calls.at(-1)?.[0];
    expect(provider).toBeTypeOf('function');
    let observed: RefreshScopeSelection | undefined;
    vi.mocked(refreshStaleFeeds).mockClear();
    vi.mocked(refreshStaleFeeds).mockImplementation(async () => { observed = provider!(); });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    const now = Date.now();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now + 6 * 60_000);

    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));

    await vi.waitFor(() => expect(observed).toEqual({ riverScope: 'news-a', activeTags: [] }));
  });

  it('provides live feed and tag selection changes to the scheduler', async () => {
    await mount();
    const provider = vi.mocked(setRefreshScopeProvider).mock.calls.at(-1)?.[0];
    expect(provider).toBeTypeOf('function');

    ctx.toggleTag('news');
    ctx.setRiverScope('news-a');

    expect(provider!()).toEqual({ riverScope: 'news-a', activeTags: ['news'] });
  });

  it('toggles a feed off when its sidebar row is clicked again', async () => {
    await mount(true);

    feedRow('news-a').click();
    await vi.waitFor(() => expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a']));
    expect(ctx.state.riverScope).toBe('news-a');
    expect(ctx.settings().lastFeedUrl).toBe('https://news-a.example/feed');

    feedRow('news-a').click();
    await vi.waitFor(() => expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a', 'news-b', 'design']));
    expect(ctx.state.riverScope).toBeNull();
    expect(ctx.settings().lastFeedUrl).toBeNull();
  });

  it('clears the feed and tags when the selected sidebar row is clicked again', async () => {
    await mount(true);
    ctx.toggleTag('news');
    await vi.waitFor(() => expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a', 'news-b']));

    feedRow('news-a').click();
    await vi.waitFor(() => expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a']));
    expect(ctx.state.activeTags).toEqual(['news']);

    feedRow('news-a').click();
    await vi.waitFor(() => expect(ctx.items().map((entry) => entry.feedId)).toEqual(['news-a', 'news-b', 'design']));
    expect(ctx.state.riverScope).toBeNull();
    expect(ctx.state.activeTags).toEqual([]);
  });
});
