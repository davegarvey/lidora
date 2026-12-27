import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { AppProvider, useApp, type AppContext } from '../src/state';
import { getDb } from '../src/db/open';
import { refreshStaleFeeds } from '../src/feeds/scheduler';
import { pullIfStale } from '../src/sync/init';
import { isIdle, markActive } from '../src/util/idle';

vi.mock('../src/feeds/scheduler', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/feeds/scheduler')>(),
  startScheduler: vi.fn(),
  stopScheduler: vi.fn(),
  refreshStaleFeeds: vi.fn(async () => {}),
  fetchNewFeeds: vi.fn(async () => {}),
}));
vi.mock('../src/sync/init', () => ({
  bootSync: vi.fn(async () => {}),
  pullIfStale: vi.fn(async () => {}),
  pullNow: vi.fn(async () => {}),
  settlePulls: vi.fn(async () => {}),
  triggerFirstTime: vi.fn(async () => {}),
}));

const MINUTE = 60_000;
let ctx: AppContext;
let dispose: (() => void) | undefined;
let visibility: { mockReturnValue(value: DocumentVisibilityState): unknown };

function Probe() {
  ctx = useApp();
  return null;
}

function setVisibility(value: DocumentVisibilityState): void {
  visibility.mockReturnValue(value);
  document.dispatchEvent(new Event('visibilitychange'));
}

function advance(ms: number): void {
  vi.setSystemTime(Date.now() + ms);
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(async () => {
  const db = await getDb();
  for (const store of ['feeds', 'items', 'itemBodies', 'itemFlags', 'feedStats', 'readMarkers', 'meta'] as const) await db.clear(store);
  window.innerWidth = 1200;
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia;
  history.replaceState(null, '', '/');
  document.body.innerHTML = '';
  vi.useFakeTimers({ toFake: ['Date'] });
  visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  dispose = render(() => <AppProvider><Probe /></AppProvider>, document.body);
  await vi.waitFor(() => expect(ctx.hydrated()).toBe(true));
  markActive();
  await settle();
  vi.mocked(refreshStaleFeeds).mockClear();
  vi.mocked(pullIfStale).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('returning to an open app', () => {
  it('refreshes due feeds and counts the reader as present before any input', async () => {
    setVisibility('hidden');
    advance(60 * MINUTE);
    expect(isIdle()).toBe(true);
    setVisibility('visible');

    expect(isIdle()).toBe(false);
    await vi.waitFor(() => expect(refreshStaleFeeds).toHaveBeenCalledExactlyOnceWith({ catchUp: true }));
    expect(pullIfStale).toHaveBeenCalledTimes(1);
  });

  it('refreshes when the reader was already idle before the page was hidden', async () => {
    advance(20 * MINUTE);
    setVisibility('hidden');
    advance(MINUTE);
    setVisibility('visible');
    document.dispatchEvent(new Event('mousemove'));

    await vi.waitFor(() => expect(refreshStaleFeeds).toHaveBeenCalledWith({ catchUp: true }));
    await settle();
    expect(refreshStaleFeeds).toHaveBeenCalledTimes(1);
  });

  it('does nothing after a short absence', async () => {
    setVisibility('hidden');
    advance(2 * MINUTE);
    setVisibility('visible');
    await settle();

    expect(refreshStaleFeeds).not.toHaveBeenCalled();
    expect(pullIfStale).not.toHaveBeenCalled();
  });

  it('refreshes feeds even when the sync pull fails', async () => {
    vi.mocked(pullIfStale).mockRejectedValue(new TypeError('Failed to fetch'));
    setVisibility('hidden');
    advance(60 * MINUTE);
    setVisibility('visible');

    await vi.waitFor(() => expect(refreshStaleFeeds).toHaveBeenCalledTimes(1));
  });

  it('refreshes due feeds on reconnection only while the reader is present', async () => {
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(refreshStaleFeeds).toHaveBeenCalledExactlyOnceWith({ catchUp: true }));

    vi.mocked(refreshStaleFeeds).mockClear();
    advance(20 * MINUTE);
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(refreshStaleFeeds).not.toHaveBeenCalled();
    expect(pullIfStale).toHaveBeenLastCalledWith(120_000);
  });
});
