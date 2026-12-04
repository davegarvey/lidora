import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addArrivals, arrivalsAriaLabel, arrivalsLabel, countAbove, createIdleJump, normalizeNewArticles } from './arrivalsAbove';

describe('normalizeNewArticles', () => {
  it('keeps a valid stored mode', () => {
    expect(normalizeNewArticles({ newArticles: 'top' })).toBe('top');
    expect(normalizeNewArticles({ newArticles: 'add' })).toBe('add');
    expect(normalizeNewArticles({ newArticles: 'wait', automaticallyShowNewArticles: true })).toBe('wait');
  });

  it('moves the earlier boolean forward', () => {
    expect(normalizeNewArticles({ automaticallyShowNewArticles: true })).toBe('add');
    expect(normalizeNewArticles({ automaticallyShowNewArticles: false })).toBe('wait');
  });

  it('defaults to wait', () => {
    expect(normalizeNewArticles({})).toBe('wait');
    expect(normalizeNewArticles({ newArticles: 'bogus' })).toBe('wait');
  });
});

describe('addArrivals', () => {
  it('adds only ids absent from the previous presentation and keeps earlier ones', () => {
    const next = addArrivals(new Set(['x']), ['a', 'b'], ['n1', 'a', 'n2', 'b']);
    expect([...next].sort()).toEqual(['n1', 'n2', 'x']);
  });
});

describe('countAbove', () => {
  const rows = [
    { id: 'n1', bottom: -200 },
    { id: 'n2', bottom: 40 },
    { id: 'n3', bottom: 500 },
  ];

  it('counts rows wholly above the viewport and drops the rest', () => {
    const { count, remaining } = countAbove(new Set(['n1', 'n2', 'n3', 'gone']), rows, 60, 300);
    expect(count).toBe(2);
    expect([...remaining].sort()).toEqual(['n1', 'n2']);
  });

  it('falls as rows enter the viewport', () => {
    expect(countAbove(new Set(['n1', 'n2']), rows, 0, 300).count).toBe(1);
  });

  it('clears everything at the top', () => {
    expect(countAbove(new Set(['n1']), rows, 60, 0)).toEqual({ count: 0, remaining: new Set() });
  });
});

describe('labels', () => {
  it('uses the count up to 99 and a short label above', () => {
    expect(arrivalsLabel(3)).toBe('3 new above');
    expect(arrivalsLabel(99)).toBe('99 new above');
    expect(arrivalsLabel(100)).toBe('New above');
    expect(arrivalsAriaLabel(3)).toBe('3 new articles above, go to top');
  });
});

describe('createIdleJump', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(100_000); });
  afterEach(() => { vi.useRealTimers(); });

  it('jumps three seconds after the last input', () => {
    const run = vi.fn();
    const jump = createIdleJump({ ready: () => true, run });
    jump.noteInput();
    jump.arm();
    vi.advanceTimersByTime(2999);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledOnce();
    expect(jump.armed()).toBe(false);
  });

  it('restarts the wait on input', () => {
    const run = vi.fn();
    const jump = createIdleJump({ ready: () => true, run });
    jump.noteInput();
    jump.arm();
    vi.advanceTimersByTime(2000);
    jump.noteInput();
    vi.advanceTimersByTime(2000);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(run).toHaveBeenCalledOnce();
  });

  it('jumps at once when the last input was long ago', () => {
    const run = vi.fn();
    const jump = createIdleJump({ ready: () => true, run });
    vi.advanceTimersByTime(60_000);
    jump.arm();
    expect(run).toHaveBeenCalledOnce();
  });

  it('waits while not ready, then jumps at once if the idle time has passed', () => {
    const run = vi.fn();
    let ready = false;
    const jump = createIdleJump({ ready: () => ready, run });
    jump.noteInput();
    jump.arm();
    vi.advanceTimersByTime(30_000);
    expect(run).not.toHaveBeenCalled();
    ready = true;
    jump.recheck();
    expect(run).toHaveBeenCalledOnce();
  });

  it('does nothing once cancelled', () => {
    const run = vi.fn();
    const jump = createIdleJump({ ready: () => true, run });
    jump.noteInput();
    jump.arm();
    jump.cancel();
    vi.advanceTimersByTime(10_000);
    jump.noteInput();
    jump.recheck();
    expect(run).not.toHaveBeenCalled();
  });
});
