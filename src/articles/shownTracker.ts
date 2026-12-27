const DWELL_MS = 1000;
const FLUSH_MS = 1000;

export interface ShownTracker {
  observe: (row: Element, id: string) => () => void;
  dispose: () => void;
}

/** Reports articles whose rows have been at least half visible for a second while the page is visible. */
export function createShownTracker(record: (ids: string[]) => void): ShownTracker {
  if (typeof IntersectionObserver === 'undefined') return { observe: () => () => {}, dispose: () => {} };
  const ids = new Map<Element, string>();
  const visible = new Set<Element>();
  const dwelling = new Map<Element, ReturnType<typeof setTimeout>>();
  let pending: string[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    record(batch);
  };
  const stop = (row: Element) => {
    clearTimeout(dwelling.get(row));
    dwelling.delete(row);
  };
  const start = (row: Element) => {
    if (dwelling.has(row) || document.visibilityState === 'hidden') return;
    dwelling.set(row, setTimeout(() => {
      dwelling.delete(row);
      const id = ids.get(row);
      if (id === undefined) return;
      pending.push(id);
      flushTimer ??= setTimeout(flush, FLUSH_MS);
    }, DWELL_MS));
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
        if (visible.has(entry.target)) continue;
        visible.add(entry.target);
        start(entry.target);
      } else {
        visible.delete(entry.target);
        stop(entry.target);
      }
    }
  }, { threshold: 0.5 });
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      for (const row of [...dwelling.keys()]) stop(row);
      flush();
    } else {
      for (const row of visible) start(row);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    observe: (row, id) => {
      ids.set(row, id);
      observer.observe(row);
      return () => {
        observer.unobserve(row);
        stop(row);
        ids.delete(row);
        visible.delete(row);
      };
    },
    dispose: () => {
      document.removeEventListener('visibilitychange', onVisibility);
      observer.disconnect();
      for (const row of [...dwelling.keys()]) stop(row);
      flush();
    },
  };
}
