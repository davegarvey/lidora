import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '../src/App';
import { upsertFeed } from '../src/db/feeds';
import { bulkUpsertItems } from '../src/db/items';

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

let dispose: (() => void) | undefined;
const reading = () => document.querySelector('.app-shell')?.getAttribute('data-reading') === 'true';

function press(target: Element, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

beforeEach(async () => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia;
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  window.innerWidth = 1200;
  history.replaceState(null, '', '/');
  document.body.innerHTML = '';
  const now = Date.now();
  await upsertFeed({ id: 'feed', url: 'https://example.com/feed.xml', title: 'Feed', learnedIntervalMs: 3_600_000, lastFetched: now });
  await bulkUpsertItems(['one', 'two'].map((guid, index) => ({
    id: `feed::${guid}`, feedId: 'feed', guid, title: guid, excerpt: '', publishedAt: now - index, updatedAt: now, createdAt: now, read: false, starred: false,
  })));
  dispose = render(() => <App />, document.body);
  await vi.waitFor(() => expect(document.querySelectorAll('.river-item')).toHaveLength(2));
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.unstubAllGlobals();
});

describe('Enter in the article list', () => {
  it('leaves Enter to a focused button', () => {
    press(document.body, 'j');
    const button = document.querySelector<HTMLButtonElement>('.river-header-toggle')!;
    button.focus();
    expect(press(button, 'Enter').defaultPrevented).toBe(false);
    expect(reading()).toBe(false);
  });

  it('opens the selected article after j moves on from a focused button', async () => {
    const button = document.querySelector<HTMLButtonElement>('.river-header-toggle')!;
    button.focus();
    press(button, 'j');
    expect(document.activeElement).toBe(document.body);
    expect(press(document.body, 'Enter').defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(reading()).toBe(true));
  });
});
