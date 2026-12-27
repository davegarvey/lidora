// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'solid-js/store';
import { render } from 'solid-js/web';
import { ReadingView } from '../src/components/ReadingView';
import type { AppContext, AppState } from '../src/state';
import type { Item } from '../src/db/types';

const contextRef = vi.hoisted(() => ({ value: null as AppContext | null }));
const openItemForReading = vi.hoisted(() => vi.fn());

vi.mock('../src/articles/service', () => ({ openItemForReading }));

vi.mock('../src/state', () => ({
  useApp: () => {
    if (!contextRef.value) throw new Error('test context not set');
    return contextRef.value;
  },
}));

describe('reading view focus-mode navigation', () => {
  let dispose: (() => void) | undefined;
  let originalMatchMedia: typeof window.matchMedia | undefined;

  beforeEach(() => {
    document.body.innerHTML = '';
    originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: () => ({ matches: false }),
    });

    const [state, setStore] = createStore<AppState>({
      view: 'reading',
      riverScope: null,
      activeTags: [],
      currentItem: null,
      sidebarOpen: false,
      sidebarHiddenDesktop: false,
      articleListWidth: 432,
      articleListWidthCustomized: false,
      focusMode: true,
      focusedIndex: -1,
      starredOnly: false,
    readMode: 'all',
      modal: { kind: 'none' },
      returnToItemId: null,
      settingsPath: null,
      pairResult: null,
    });
    const closeReading = vi.fn(async () => {});
    contextRef.value = {
      state,
      setState: (patch: Partial<AppState>) => setStore(patch),
      settings: () => ({ feedRankingFeedback: {} }),
      feeds: () => [],
      items: () => [],
      closeReading,
      pendingUpdateLabel: () => null,
      pendingAnnouncement: () => '',
      refreshNotice: () => '',
      arrivalsAbove: () => 0,
      goToArrivalsAbove: () => {},
      noteListInput: () => {},
      recomputeArrivalsAbove: () => {},
      showPendingUpdates: vi.fn(async () => {}),
      libraryUpdating: () => false,
      saveSettingsPatch: vi.fn(async () => {}),
      setFeedRankingFeedback: vi.fn(async () => {}),
    } as unknown as AppContext;
    dispose = render(() => <ReadingView />, document.body);
  });

  afterEach(() => {
    dispose?.();
    contextRef.value = null;
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', { configurable: true, value: originalMatchMedia });
    } else {
      delete (window as Partial<Window>).matchMedia;
    }
  });

  it('shows a back action in focus mode that returns to the river', () => {
    const back = document.querySelector<HTMLButtonElement>('.reading-chrome .back');
    expect(back?.getAttribute('aria-label')).toBe('Back');
    expect(document.querySelector<HTMLButtonElement>('.focus-mode-toggle')?.title).toBe('Disable focus mode');

    back?.click();
    expect(contextRef.value?.closeReading).toHaveBeenCalledOnce();
    expect(contextRef.value?.state.focusMode).toBe(true);
  });
});

describe('reading view article body', () => {
  let dispose: (() => void) | undefined;

  afterEach(() => {
    dispose?.();
    contextRef.value = null;
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
  });

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    HTMLElement.prototype.scrollTo = () => {};
    openItemForReading.mockResolvedValue({
      bodyHtml: '<figure><img src="/img?url=x" onerror="alert(1)" alt="A"><figcaption>Cap</figcaption></figure><script>alert(2)</script>',
      extracted: true,
      extractionFailed: false,
    });
    const item: Item = {
      id: 'f1::g1',
      feedId: 'f1',
      guid: 'g1',
      title: 'Title',
      link: 'https://example.com/article',
      excerpt: '',
      publishedAt: 1000,
      updatedAt: 1000,
      read: true,
      starred: false,
      createdAt: 1000,
    };
    const [state, setStore] = createStore<AppState>({
      view: 'reading',
      riverScope: null,
      activeTags: [],
      currentItem: item,
      sidebarOpen: false,
      sidebarHiddenDesktop: false,
      articleListWidth: 432,
      articleListWidthCustomized: false,
      focusMode: false,
      focusedIndex: 0,
      starredOnly: false,
      readMode: 'all',
      modal: { kind: 'none' },
      returnToItemId: null,
      settingsPath: null,
      pairResult: null,
    });
    contextRef.value = {
      state,
      setState: (patch: Partial<AppState>) => setStore(patch),
      settings: () => ({ feedRankingFeedback: {} }),
      feeds: () => [],
      items: () => [item],
      closeReading: vi.fn(async () => {}),
      pendingUpdateLabel: () => null,
      pendingAnnouncement: () => '',
      refreshNotice: () => '',
      arrivalsAbove: () => 0,
      goToArrivalsAbove: () => {},
      noteListInput: () => {},
      recomputeArrivalsAbove: () => {},
      showPendingUpdates: vi.fn(async () => {}),
      libraryUpdating: () => false,
      saveSettingsPatch: vi.fn(async () => {}),
      setFeedRankingFeedback: vi.fn(async () => {}),
    } as unknown as AppContext;
    document.body.innerHTML = '';
    dispose = render(() => <ReadingView />, document.body);
  });

  it('offers feed feedback from one menu in the desktop chrome and one in the mobile bar', () => {
    for (const bar of ['.reading-chrome', '.reading-bottom-bar']) {
      const button = document.querySelector<HTMLButtonElement>(`${bar} button[aria-label="More actions"]`)!;
      const dialog = document.querySelector<HTMLDialogElement>(`${bar} dialog`)!;
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
      button.click();
      expect(button.getAttribute('aria-expanded')).toBe('true');
      const [more, less] = dialog.querySelectorAll<HTMLButtonElement>('button');
      expect(more.textContent).toContain('More from');
      expect(more.getAttribute('aria-pressed')).toBe('false');
      expect(less.textContent).toContain('Less from');
      less.click();
      expect(contextRef.value?.setFeedRankingFeedback).toHaveBeenLastCalledWith('f1', 'less');
      expect(button.getAttribute('aria-expanded')).toBe('false');
    }
    expect(document.querySelectorAll('.ranking-feedback')).toHaveLength(0);
  });

  it('renders the body through the sanitiser', async () => {
    await vi.waitFor(() => expect(document.querySelector('.reading-content figure')).not.toBeNull());
    const img = document.querySelector('.reading-content figure img')!;
    expect(img.getAttribute('src')).toBe('/img?url=x');
    expect(img.hasAttribute('onerror')).toBe(false);
    expect(document.querySelector('.reading-content figcaption')?.textContent).toBe('Cap');
    expect(document.querySelector('.reading-content script')).toBeNull();
  });

  it('keeps the caption and publisher link when an image fails', async () => {
    await vi.waitFor(() => expect(document.querySelector('.reading-content figure img')).not.toBeNull());
    const img = document.querySelector('.reading-content figure img')!;
    img.dispatchEvent(new Event('error'));

    expect(img.hasAttribute('data-image-unavailable')).toBe(true);
    expect(document.querySelector('.reading-content figcaption')?.textContent).toBe('Cap');
    expect(document.querySelector('.reading-chrome a[aria-label="Open original"]')?.getAttribute('href'))
      .toBe('https://example.com/article');

    img.dispatchEvent(new Event('load'));
    expect(img.hasAttribute('data-image-unavailable')).toBe(false);
  });

  it('shows unknown for an invalid stored date and keeps the article readable', async () => {
    const ctx = contextRef.value!;
    ctx.setState({ currentItem: { ...ctx.state.currentItem!, publishedAt: 1e16 } });

    await vi.waitFor(() => expect(document.querySelector('.byline')?.textContent).toContain('unknown'));
    expect(document.querySelector('.byline time')).toBeNull();
    expect(document.querySelector('.reading-content figure')).not.toBeNull();
  });

  it('identifies the exact first-seen timestamp when the feed supplied no publication date', async () => {
    const ctx = contextRef.value!;
    ctx.setState({ currentItem: { ...ctx.state.currentItem!, dateFallback: true } });

    await vi.waitFor(() => {
      const time = document.querySelector<HTMLTimeElement>('.byline time');
      expect(time?.dateTime).toBe('1970-01-01T00:00:01.000Z');
      expect(time?.title).toMatch(/^First seen: /);
    });
  });

  it('shows the summary while the full article is fetched, then replaces it', async () => {
    let finish: ((value: unknown) => void) | undefined;
    openItemForReading.mockImplementation((_id: string, onExtracting: () => void) => {
      onExtracting();
      return new Promise((resolve) => { finish = resolve; });
    });
    const ctx = contextRef.value!;
    ctx.setState({ currentItem: { ...ctx.state.currentItem!, id: 'f1::g2', excerpt: 'Short summary' } });

    await vi.waitFor(() => expect(document.querySelector('.reading-content')?.textContent).toContain('Short summary'));
    expect(document.querySelector('.reading-content [role="status"]')?.textContent).toContain('Loading the full article');

    finish?.({ bodyHtml: '<p>Full text</p>', extracted: true, extractionFailed: false });
    await vi.waitFor(() => expect(document.querySelector('.reading-content')?.textContent).toContain('Full text'));
    expect(document.querySelector('.reading-content')?.textContent).not.toContain('Short summary');
    expect(document.querySelector('.reading-content [role="status"]')).toBeNull();
  });

  it('offers a labelled link to the original when the article cannot be fetched', async () => {
    openItemForReading.mockResolvedValue({ bodyHtml: 'Short summary', extracted: false, extractionFailed: true });
    const ctx = contextRef.value!;
    ctx.setState({ currentItem: { ...ctx.state.currentItem!, id: 'f1::g3' } });

    await vi.waitFor(() => expect(document.querySelector('.extraction-notice a')?.textContent).toContain('Read original'));
    expect(document.querySelector('.extraction-notice a')?.getAttribute('href')).toBe('https://example.com/article');
  });
});
