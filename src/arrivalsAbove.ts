import type { NewArticlesMode } from './db/types';

export const IDLE_JUMP_MS = 3000;
export const LARGE_COUNT = 99;

export function normalizeNewArticles(stored: { newArticles?: unknown; automaticallyShowNewArticles?: unknown }): NewArticlesMode {
  if (stored.newArticles === 'add' || stored.newArticles === 'top' || stored.newArticles === 'wait') return stored.newArticles;
  return stored.automaticallyShowNewArticles === true ? 'add' : 'wait';
}

export function addArrivals(unseen: ReadonlySet<string>, previousIds: Iterable<string>, nextIds: Iterable<string>): Set<string> {
  const previous = new Set(previousIds);
  const next = new Set(unseen);
  for (const id of nextIds) if (!previous.has(id)) next.add(id);
  return next;
}

export interface RowRect {
  id: string;
  bottom: number;
}

export function countAbove(unseen: ReadonlySet<string>, rows: readonly RowRect[], viewportTop: number, scrollTop: number): { count: number; remaining: Set<string> } {
  if (scrollTop <= 0) return { count: 0, remaining: new Set() };
  const bottoms = new Map(rows.map((row) => [row.id, row.bottom]));
  const remaining = new Set<string>();
  for (const id of unseen) {
    const bottom = bottoms.get(id);
    if (bottom !== undefined && bottom <= viewportTop) remaining.add(id);
  }
  return { count: remaining.size, remaining };
}

export function arrivalsLabel(count: number): string {
  return count > LARGE_COUNT ? 'New above' : `${count} new above`;
}

export function arrivalsAriaLabel(count: number): string {
  return `${count} new articles above, go to top`;
}

export interface IdleJump {
  arm: () => void;
  cancel: () => void;
  noteInput: () => void;
  recheck: () => void;
  armed: () => boolean;
}

export function createIdleJump(options: { delayMs?: number; ready: () => boolean; run: () => void; now?: () => number }): IdleJump {
  const delayMs = options.delayMs ?? IDLE_JUMP_MS;
  const now = options.now ?? Date.now;
  let lastInputAt = now();
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const check = () => {
    clearTimer();
    if (!armed || !options.ready()) return;
    const wait = delayMs - (now() - lastInputAt);
    if (wait <= 0) {
      armed = false;
      options.run();
      return;
    }
    timer = setTimeout(check, wait);
  };
  return {
    arm: () => { armed = true; check(); },
    cancel: () => { armed = false; clearTimer(); },
    noteInput: () => { lastInputAt = now(); if (armed) check(); },
    recheck: check,
    armed: () => armed,
  };
}
