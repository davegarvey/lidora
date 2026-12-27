import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createShownTracker, type ShownTracker } from '../src/articles/shownTracker';

let notify: (row: Element, ratio: number) => void;
let visibility: DocumentVisibilityState;
let tracker: ShownTracker;
let record: ReturnType<typeof vi.fn<(ids: string[]) => void>>;

function setVisibility(value: DocumentVisibilityState) {
  visibility = value;
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      notify = (target, intersectionRatio) => callback([{ target, intersectionRatio, isIntersecting: intersectionRatio > 0 } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  record = vi.fn<(ids: string[]) => void>();
  tracker = createShownTracker(record);
});
afterEach(() => { tracker.dispose(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function row(id: string) {
  const element = document.createElement('div');
  return { element, release: tracker.observe(element, id) };
}

describe('shown tracker', () => {
  it('reports rows that stay visible, in one batch', () => {
    notify(row('a').element, 1);
    notify(row('b').element, 0.6);
    vi.advanceTimersByTime(3000);
    expect(record.mock.calls).toEqual([[['a', 'b']]]);
  });

  it('ignores rows scrolled past, mostly hidden or removed', () => {
    const passed = row('passed');
    notify(passed.element, 1);
    vi.advanceTimersByTime(500);
    notify(passed.element, 0);
    notify(row('sliver').element, 0.2);
    const removed = row('removed');
    notify(removed.element, 1);
    removed.release();
    vi.advanceTimersByTime(3000);
    expect(record).not.toHaveBeenCalled();
  });

  it('does not count time while the page is hidden', () => {
    notify(row('a').element, 1);
    setVisibility('hidden');
    vi.advanceTimersByTime(5000);
    expect(record).not.toHaveBeenCalled();
    setVisibility('visible');
    vi.advanceTimersByTime(3000);
    expect(record.mock.calls).toEqual([[['a']]]);
  });
});
