import { createEffect, createSignal, onCleanup, onMount, untrack } from 'solid-js';
import { isNarrowViewport } from './desktopLayout';
import { historyState, onOverlayEntry, sameListScope, type ListScope } from './routing';

interface Overlay {
  open: () => boolean;
  close: () => void;
}

interface OverlayHistoryContext {
  ready: () => boolean;
  onList: () => boolean;
  scope: () => ListScope;
}

const POP_TIMEOUT_MS = 1000;
const [overlays, setOverlays] = createSignal<readonly Overlay[]>([]);

/** Makes the browser's Back close this overlay instead of leaving the page beneath it. */
export function useBackToClose(open: () => boolean, close: () => void): void {
  const overlay: Overlay = { open, close };
  onMount(() => setOverlays((current) => [...current, overlay]));
  onCleanup(() => setOverlays((current) => current.filter((entry) => entry !== overlay)));
}

/**
 * Keeps browser history in step with open overlays and, on narrow screens, the
 * selected feed or tags. An open overlay holds one extra entry for the same URL.
 * Closing it in the app removes that entry, or reuses it for a new selection.
 */
export function createOverlayHistory(ctx: OverlayHistoryContext): () => boolean {
  let started = false;
  let overlayHref: string | null = null;
  let popTimeout: ReturnType<typeof setTimeout> | undefined;
  let syncTimeout: ReturnType<typeof setTimeout> | undefined;
  const anyOpen = () => overlays().filter((overlay) => overlay.open()).length > 0;

  const removeEntry = () => {
    popTimeout = setTimeout(() => { popTimeout = undefined; schedule(); }, POP_TIMEOUT_MS);
    history.back();
  };

  const sync = () => {
    if (!ctx.ready() || popTimeout !== undefined) return;
    const scope = ctx.scope();
    const onList = ctx.onList() && window.location.pathname === '/';
    if (!started) {
      started = true;
      if (onList || onOverlayEntry()) history.replaceState({ ...historyState(), overlay: undefined, list: onList ? scope : undefined }, '');
    }
    const current = historyState();
    const list = current.list;
    if (anyOpen()) {
      if (onOverlayEntry()) return;
      if (onList && !list) history.replaceState({ ...current, list: scope }, '');
      overlayHref = window.location.href;
      history.pushState({ ...historyState(), overlay: true }, '');
      return;
    }
    const changed = onList && !sameListScope(list, scope);
    const addsEntry = changed && list !== undefined && isNarrowViewport();
    if (onOverlayEntry()) {
      if (addsEntry) history.replaceState({ list: scope }, '');
      else removeEntry();
    } else if (addsEntry) {
      history.pushState({ list: scope }, '');
    } else if (changed) {
      history.replaceState({ ...current, list: scope }, '');
    }
  };

  const schedule = () => {
    clearTimeout(syncTimeout);
    syncTimeout = setTimeout(() => untrack(sync), 0);
  };

  createEffect(() => {
    ctx.ready();
    ctx.onList();
    ctx.scope();
    anyOpen();
    schedule();
  });
  onCleanup(() => {
    clearTimeout(syncTimeout);
    clearTimeout(popTimeout);
  });

  return () => {
    clearTimeout(popTimeout);
    popTimeout = undefined;
    schedule();
    if (untrack(anyOpen)) {
      for (const overlay of untrack(overlays)) if (overlay.open()) overlay.close();
      return window.location.href === overlayHref;
    }
    if (!onOverlayEntry()) return false;
    removeEntry();
    return true;
  };
}
