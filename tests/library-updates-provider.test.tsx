import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { AppProvider, useApp, type AppContext } from '../src/state';
import { refreshStaleFeeds } from '../src/feeds/scheduler';
import type { Item } from '../src/db/types';
import { listSelectedItems } from '../src/db/items';
import { upsertFeed } from '../src/db/feeds';
import { bulkUpsertItems } from '../src/db/items';
import { getDb } from '../src/db/open';
import { getShownCounts, recordShown } from '../src/db/shown';

vi.mock('../src/db/items', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/db/items')>(),
  listSelectedItems: vi.fn(),
}));
vi.mock('../src/sync/init', () => ({
  bootSync: vi.fn(async () => {}),
  pullIfStale: vi.fn(async () => {}),
  pullNow: vi.fn(async () => {}),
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
function Probe() { ctx = useApp(); return null; }
const item = (id: string): Item => ({ id, feedId: 'feed', guid: id, title: id, publishedAt: 1, updatedAt: 1, excerpt: '', read: false, starred: false, createdAt: 1 });
const result = (items: Item[]) => ({ items, hasStoredItems: items.length > 0 });

beforeEach(async () => {
  const db = await getDb();
  for (const store of ['feeds', 'items', 'itemBodies', 'itemFlags', 'feedStats', 'readMarkers', 'meta'] as const) await db.clear(store);
  vi.mocked(listSelectedItems).mockReset();
  vi.mocked(listSelectedItems).mockResolvedValue(result([item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia;
  window.innerWidth = 1200;
  history.replaceState(null, '', '/');
  document.body.innerHTML = '';
  await upsertFeed({ id: 'feed', url: 'https://example.com/feed.xml', title: 'Feed', learnedIntervalMs: 3_600_000, lastFetched: Date.now() });
  await bulkUpsertItems([item('old')]);
});
afterEach(() => { dispose?.(); dispose = undefined; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function mount() {
  dispose = render(() => <AppProvider><Probe /></AppProvider>, document.body);
  await vi.waitFor(() => expect(ctx.hydrated()).toBe(true));
}

describe('library update reconciliation', () => {
  it('acknowledges a manual refresh synchronously and coalesces repeated actions', async () => {
    await mount();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 304 }));
    const first = ctx.refreshSelected();
    expect(ctx.fetching()).toBe(1);
    const repeated = ctx.refreshSelected();
    expect(ctx.fetching()).toBe(1);
    await Promise.all([first, repeated]);
    expect(ctx.fetching()).toBe(0);
  });

  it('says when a requested refresh fails and clears the notice when the next one succeeds', async () => {
    await mount();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await ctx.refreshSelected();
    expect(ctx.refreshNotice()).toContain('Couldn’t refresh Feed');
    fetchSpy.mockResolvedValue(new Response(null, { status: 304 }));
    await ctx.refreshSelected();
    expect(ctx.refreshNotice()).toBe('');
  });

  it('says the device is offline without marking feeds as failed', async () => {
    await mount();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 304 }));
    fetchSpy.mockClear();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await ctx.refreshSelected();
    expect(ctx.refreshNotice()).toContain('You’re offline');
    expect(ctx.fetching()).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ctx.feeds()[0].refreshError).toBeFalsy();
  });

  it('stays quiet when a background refresh fails', async () => {
    await mount();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await refreshStaleFeeds({ forceAll: true });
    await ctx.reloadFeeds();
    expect(ctx.feeds()[0].refreshError).toBeTruthy();
    expect(ctx.refreshNotice()).toBe('');
  });

  it('replays a stale background query and promotes a concurrent explicit request', async () => {
    await mount();
    let finishStale: ((value: ReturnType<typeof result>) => void) | undefined;
    let finishCurrent: ((value: ReturnType<typeof result>) => void) | undefined;
    vi.mocked(listSelectedItems)
      .mockReturnValueOnce(new Promise((resolve) => { finishStale = resolve; }) as ReturnType<typeof listSelectedItems>)
      .mockReturnValueOnce(new Promise((resolve) => { finishCurrent = resolve; }) as ReturnType<typeof listSelectedItems>);

    const background = ctx.reloadItems(true);
    await vi.waitFor(() => expect(listSelectedItems).toHaveBeenCalledTimes(2));
    const explicit = ctx.reloadItems(false);
    finishStale?.(result([item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await vi.waitFor(() => expect(listSelectedItems).toHaveBeenCalledTimes(3));
    finishCurrent?.(result([item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await Promise.all([background, explicit]);

    expect(ctx.items().map(({ id }) => id)).toEqual(['new', 'old']);
    expect(ctx.pendingUpdateLabel()).toBeNull();
  });

  it('holds a background candidate until Show is activated, then commits the newest result', async () => {
    await mount();
    vi.mocked(listSelectedItems).mockResolvedValueOnce(result([item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await ctx.reloadItems(true);
    expect(ctx.items().map(({ id }) => id)).toEqual(['old']);
    expect(ctx.pendingUpdateLabel()).toBe('Show 1 new');
    vi.mocked(listSelectedItems).mockResolvedValueOnce(result([item('newer'), item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await ctx.showPendingUpdates();
    expect(ctx.items().map(({ id }) => id)).toEqual(['newer', 'new', 'old']);
    expect(ctx.pendingUpdateLabel()).toBeNull();
  });

  it('fills an empty unread list after a local read action even with arrivals waiting', async () => {
    await mount();
    await ctx.setReadMode('unread');
    vi.mocked(listSelectedItems).mockResolvedValueOnce(result([item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await ctx.reloadItems(true);
    expect(ctx.pendingUpdateLabel()).toBe('Show 1 new');
    vi.mocked(listSelectedItems).mockResolvedValueOnce(result([item('new')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await ctx.markReadAndSync(item('old'), true);
    expect(ctx.items().map(({ id }) => id)).toEqual(['new']);
    expect(ctx.pendingUpdateLabel()).toBeNull();
  });

  it('abandons a reload whose library read finishes after the provider is disposed', async () => {
    await mount();
    let finishRead: ((value: ReturnType<typeof result>) => void) | undefined;
    vi.mocked(listSelectedItems).mockReturnValueOnce(new Promise((resolve) => { finishRead = resolve; }) as ReturnType<typeof listSelectedItems>);
    const callers = [ctx.reloadItems(), ctx.reloadItems(), ctx.showPendingUpdates()];
    dispose?.();
    dispose = undefined;
    vi.stubGlobal('document', undefined);
    finishRead?.(result([item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);

    await expect(Promise.all(callers)).resolves.toEqual([undefined, undefined, undefined]);
    expect(ctx.items().map(({ id }) => id)).toEqual(['old']);
  });

  it('releases a reload waiting for a frame when the provider is disposed', async () => {
    await mount();
    const frames = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(1);
    const reload = ctx.reloadItems();
    await vi.waitFor(() => expect(frames).toHaveBeenCalled());
    dispose?.();
    dispose = undefined;
    vi.stubGlobal('document', undefined);

    const outcome = await Promise.race([
      reload.then(() => 'released'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting'), 200)),
    ]);
    expect(outcome).toBe('released');
  });

  describe('list position', () => {
    let river: HTMLElement;
    let scrollTo: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
      await upsertFeed({ id: 'other', url: 'https://example.com/other.xml', title: 'Other', learnedIntervalMs: 3_600_000, lastFetched: Date.now() });
      river = document.createElement('main');
      river.className = 'river';
      scrollTo = vi.fn(({ top }: ScrollToOptions) => { river.scrollTop = top ?? 0; });
      river.scrollTo = scrollTo as unknown as typeof river.scrollTo;
      const row = document.createElement('article');
      row.dataset.itemId = 'old';
      row.getBoundingClientRect = () => ({ top: 100 - river.scrollTop, bottom: 200 - river.scrollTop }) as DOMRect;
      river.appendChild(row);
      document.body.appendChild(river);
      await mount();
      scrollTo.mockClear();
      vi.mocked(listSelectedItems).mockResolvedValue(result([item('new'), item('old')]) as Awaited<ReturnType<typeof listSelectedItems>>);
    });

    it('stays at the top when an explicit reload finds new articles there', async () => {
      await ctx.reloadItems();
      expect(ctx.items().map(({ id }) => id)).toEqual(['new', 'old']);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it('keeps the visible article when an explicit reload runs further down', async () => {
      river.scrollTop = 50;
      await ctx.reloadItems();
      expect(scrollTo).toHaveBeenCalledOnce();
      expect(river.scrollTop).not.toBe(0);
    });

    it.each([
      ['Unread is turned on', () => ctx.setReadMode('unread')],
      ['Starred is turned on', () => ctx.toggleStarFilter()],
      ['the article order changes', () => ctx.setArticleOrder('for-you')],
    ])('shows the list from the top when %s', async (_name, change) => {
      river.scrollTop = 50;
      await change();
      await vi.waitFor(() => expect(river.scrollTop).toBe(0));
    });

    it('shows a newly selected feed from the top', async () => {
      river.scrollTop = 50;
      ctx.setRiverScope('feed');
      await ctx.reloadItems();
      expect(river.scrollTop).toBe(0);
    });
  });

  describe('For you order', () => {
    const recent = (id: string, minutesAgo: number) => {
      const at = Date.now() - minutesAgo * 60_000;
      return { ...item(id), publishedAt: at, updatedAt: at, createdAt: at };
    };
    const ids = () => ctx.items().map(({ id }) => id);

    beforeEach(async () => {
      await (await getDb()).clear('items');
      await (await getDb()).clear('shownArticles');
      await bulkUpsertItems([recent('a', 1), recent('b', 2), recent('c', 3)]);
      vi.mocked(listSelectedItems).mockImplementation(async ({ unreadOnly, starredOnly }) => {
        const stored = await (await getDb()).getAllFromIndex('items', 'by-published');
        return { items: stored.reverse().filter((entry) => (!unreadOnly || !entry.read) && (!starredOnly || entry.starred)), hasStoredItems: stored.length > 0 };
      });
      await mount();
      await ctx.setArticleOrder('for-you');
    });

    it('keeps an article just read in place until the list is rebuilt', async () => {
      expect(ids()).toEqual(['a', 'b', 'c']);
      await ctx.openItem(ctx.items()[1]);
      await ctx.closeReading();
      expect(ids()).toEqual(['a', 'b', 'c']);
      expect(ctx.items()[1].read).toBe(true);
      expect(ctx.pendingUpdateLabel()).toBeNull();
      await ctx.reloadItems();
      expect(ids()).toEqual(['a', 'c']);
    });

    it('does not reorder or offer updates when only the ranking has changed', async () => {
      await recordShown(['a'], Date.now());
      await ctx.reloadItems(true);
      expect(ids()).toEqual(['a', 'b', 'c']);
      expect(ctx.pendingUpdateLabel()).toBeNull();
      await ctx.reloadItems();
      expect(ids()).toEqual(['b', 'c', 'a']);
    });

    it('offers new arrivals and rebuilds when they are shown', async () => {
      await ctx.openItem(ctx.items()[0]);
      await bulkUpsertItems([recent('new', 0)]);
      await ctx.closeReading();
      expect(ids()).toEqual(['a', 'b', 'c']);
      expect(ctx.pendingUpdateLabel()).toBe('Show 1 new');
      await ctx.showPendingUpdates();
      expect(ids()).toEqual(['new', 'b', 'c']);
    });

    it('adds arrivals without moving other articles when automatic arrivals are on', async () => {
      await ctx.saveSettingsPatch({ newArticles: 'add' });
      await ctx.markReadAndSync(ctx.items()[1], true);
      await bulkUpsertItems([recent('new', 0)]);
      await ctx.reloadItems(true);
      expect(ids()).toEqual(['new', 'a', 'b', 'c']);
    });

    it('drops an article just read on return when Unread is also on', async () => {
      await ctx.setReadMode('unread');
      await ctx.openItem(ctx.items()[1]);
      expect(ids()).toEqual(['a', 'b', 'c']);
      await ctx.closeReading();
      expect(ids()).toEqual(['a', 'c']);
    });

    it('keeps read articles in Starred', async () => {
      await ctx.toggleStar(ctx.items()[1]);
      await ctx.markReadAndSync(ctx.items()[1], true);
      ctx.toggleStarFilter();
      await vi.waitFor(() => expect(ids()).toEqual(['b']));
      await ctx.reloadItems();
      expect(ids()).toEqual(['b']);
    });

    it('forgets that an article was shown when it is marked unread', async () => {
      await recordShown(['a'], Date.now());
      await ctx.markReadAndSync(ctx.items()[0], true);
      await ctx.markReadAndSync(ctx.items()[0], false);
      expect((await getShownCounts()).has('a')).toBe(false);
    });
  });

  it('updates harmless metadata in place when membership and order are unchanged', async () => {
    await mount();
    vi.mocked(listSelectedItems).mockResolvedValueOnce(result([{ ...item('old'), title: 'Updated title' }]) as Awaited<ReturnType<typeof listSelectedItems>>);
    await ctx.reloadItems(true);
    expect(ctx.items().map(({ id }) => id)).toEqual(['old']);
    expect(ctx.items()[0].title).toBe('Updated title');
    expect(ctx.pendingUpdateLabel()).toBeNull();
  });
});
