import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import type { AppContext } from '../src/state';
import { App } from '../src/App';
import { bulkUpsertItems } from '../src/db/items';
import { upsertFeed } from '../src/db/feeds';
import type { Feed } from '../src/db/types';

const contextRef = vi.hoisted(() => ({ value: undefined as unknown }));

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

vi.mock('../src/components/Stats', async () => {
  const { useApp } = await import('../src/state');
  return { Stats: () => { contextRef.value = useApp(); return null; } };
});

vi.mock('../src/components/ReadingView', () => ({ ReadingView: () => null }));

vi.mock('../src/components/ArticleListPane', async () => {
  const { useApp } = await import('../src/state');
  return { ArticleListPane: () => { contextRef.value = useApp(); return null; } };
});

let dispose: (() => void) | undefined;
const ctx = () => contextRef.value as AppContext;
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

async function mount(width = 390) {
  window.innerWidth = width;
  history.pushState(null, '', '/');
  document.body.innerHTML = '';
  dispose = render(() => <App />, document.body);
  await vi.waitFor(() => expect(ctx().hydrated()).toBe(true));
  await settle();
}

async function back() {
  history.back();
  await settle();
}

beforeEach(async () => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof window.matchMedia;
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  const now = Date.now();
  for (const id of ['a', 'b']) {
    await upsertFeed({ id, url: `https://${id}.example/feed`, title: id, tags: [`tag-${id}`], lastFetched: now, learnedIntervalMs: 86_400_000 } as unknown as Feed);
    await bulkUpsertItems([1, 2].map((n) => ({
      id: `${id}::${n}`, feedId: id, guid: String(n), title: `${id} ${n}`, link: `https://${id}.example/${n}`, excerpt: '',
      html: '<p>Body</p>', publishedAt: now - n * 1000, updatedAt: now, createdAt: now,
    })) as unknown as Parameters<typeof bulkUpsertItems>[0]);
  }
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  contextRef.value = undefined;
  vi.unstubAllGlobals();
  window.innerWidth = 1024;
});

describe('Back', () => {
  it('leaves no spare entry when an article is closed in the app', async () => {
    await mount();
    const [first, second] = ctx().items();
    await ctx().openItem(first);
    const length = history.length;
    await ctx().closeReading();
    await settle();
    expect(window.location.pathname).toBe('/');
    expect(ctx().state.view).toBe('river');
    await ctx().openItem(second);
    expect(history.length).toBe(length);
    await back();
    expect(ctx().state.view).toBe('river');
  });

  it('returns to the list below several articles opened beside it', async () => {
    await mount(1400);
    const [first, second] = ctx().items();
    await ctx().openItem(first);
    await ctx().openItem(second);
    await ctx().closeReading();
    await settle();
    expect(window.location.pathname).toBe('/');
    expect(ctx().state.view).toBe('river');
  });

  it('closes the drawer and keeps tags chosen in it', async () => {
    await mount();
    ctx().toggleSidebar();
    await settle();
    ctx().toggleTag('tag-a');
    await back();
    expect(ctx().state.sidebarOpen).toBe(false);
    expect(ctx().state.activeTags).toEqual(['tag-a']);
    await back();
    expect(ctx().state.activeTags).toEqual([]);
  });

  it('closes an open modal', async () => {
    await mount();
    ctx().openModal({ kind: 'add-feed' });
    await settle();
    await back();
    expect(ctx().state.modal.kind).toBe('none');
    expect(ctx().state.view).toBe('river');
  });

  it('keeps a busy confirmation open', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    await mount();
    ctx().openModal({ kind: 'confirm', title: 'T', message: 'M', confirmLabel: 'Go', onConfirm: () => new Promise(() => {}) });
    await settle();
    [...document.querySelectorAll<HTMLButtonElement>('.confirm-dialog button')].find((button) => button.textContent?.includes('Go'))?.click();
    await back();
    expect(ctx().state.modal.kind).toBe('confirm');
    expect(history.state).toMatchObject({ overlay: true });
  });

  it('removes the overlay entry when the overlay is closed in the app', async () => {
    await mount();
    ctx().toggleSidebar();
    await settle();
    expect(history.state).toMatchObject({ overlay: true });
    ctx().toggleSidebar();
    await settle();
    expect(history.state).not.toHaveProperty('overlay', true);
  });

  it('skips the drawer when Back returns from a page opened in it', async () => {
    await mount();
    ctx().toggleSidebar();
    await settle();
    const length = history.length;
    ctx().openSettings();
    await settle();
    expect(history.length).toBe(length);
    await back();
    expect(ctx().state.view).toBe('river');
    expect(ctx().state.sidebarOpen).toBe(false);
  });

  it('returns to the previous list after choosing a feed on a narrow screen', async () => {
    await mount();
    ctx().toggleSidebar();
    await settle();
    ctx().setRiverScope('a');
    ctx().setState({ sidebarOpen: false });
    await settle();
    ctx().setRiverScope('b');
    await settle();
    await back();
    expect(ctx().state.riverScope).toBe('a');
    await back();
    expect(ctx().state.riverScope).toBeNull();
  });

  it('restores the chosen feed after Statistics', async () => {
    await mount();
    ctx().setRiverScope('a');
    await settle();
    ctx().openStats();
    await settle();
    await back();
    expect(ctx().state.view).toBe('river');
    expect(ctx().state.riverScope).toBe('a');
  });

  it('adds no entry for a feed chosen on a wide screen', async () => {
    await mount(1400);
    const length = history.length;
    ctx().setRiverScope('a');
    await settle();
    expect(history.length).toBe(length);
  });
});
