import { describe, expect, it } from 'vitest';
import {
  POLL_MAX_INTERVAL_MS,
  POLL_MIN_INTERVAL_MS,
  countNewPosts,
  initialPostRate,
  pollDelayMs,
  updatePostRate,
} from '../server/poll-schedule';

const DAY = 24 * 60 * 60_000;
const HOUR = 60 * 60_000;
const NOW = Date.UTC(2026, 11, 27, 12);
const every = (gap: number, count: number) => Array.from({ length: count }, (_, i) => NOW - (i + 0.5) * gap);

describe('poll schedule', () => {
  it('estimates a steady posting rate from entry dates', () => {
    expect(initialPostRate(every(DAY / 4, 200), NOW).daily).toBeCloseTo(3.3, 0);
    expect(initialPostRate(every(30 * DAY, 10), NOW).daily).toBeLessThan(0.15);
  });

  it('waits less for feeds that post more, within fixed limits', () => {
    const wait = (daily: number) => pollDelayMs(daily, 10);
    expect(wait(0)).toBe(POLL_MAX_INTERVAL_MS);
    expect(wait(1 / 365)).toBe(POLL_MAX_INTERVAL_MS);
    expect(wait(4)).toBeLessThan(POLL_MAX_INTERVAL_MS);
    expect(wait(16)).toBeCloseTo(wait(4) / 2, -1);
    expect(wait(100_000)).toBe(POLL_MIN_INTERVAL_MS);
    expect(POLL_MAX_INTERVAL_MS).toBe(6 * HOUR);
  });

  it('keeps a steady rate steady and lets it fade when posts stop', () => {
    let rate = { daily: 4, at: NOW };
    for (let i = 1; i <= 400; i++) rate = updatePostRate(rate, 1, NOW + i * 6 * HOUR);
    expect(rate.daily).toBeCloseTo(4, 0);
    const later = updatePostRate(rate, 0, rate.at + 60 * DAY);
    expect(later.daily).toBeLessThan(0.1);
    expect(pollDelayMs(later.daily, 10)).toBe(POLL_MAX_INTERVAL_MS);
  });

  it('checks a quiet feed sooner after a post, relaxing to the maximum', () => {
    const waits = [0, 1, 2, 3, 40].map((streak) => pollDelayMs(1 / 30, streak));
    expect(waits).toEqual([1.5 * HOUR, 3 * HOUR, 6 * HOUR, 6 * HOUR, 6 * HOUR]);
  });

  it('keeps a busy feed at its own pace after a post', () => {
    expect(pollDelayMs(80, 0)).toBe(pollDelayMs(80, 5));
    expect(pollDelayMs(80, 0)).toBeLessThan(HOUR);
  });

  it('assumes a moderate rate when no entry has a date', () => {
    expect(initialPostRate([null, null], NOW).daily).toBe(1);
    expect(initialPostRate([], NOW).daily).toBe(1);
  });

  it('treats future dates as current', () => {
    expect(initialPostRate([NOW + 365 * DAY], NOW).daily).toBeCloseTo(initialPostRate([NOW], NOW).daily);
  });

  it('ignores expired entries and counts undated ones once', () => {
    const oldest = NOW - 7 * DAY;
    expect(countNewPosts([NOW, NOW - DAY, NOW - 30 * DAY], oldest)).toBe(2);
    expect(countNewPosts([null, null, null], oldest)).toBe(1);
    expect(countNewPosts([NOW - 30 * DAY], oldest)).toBe(0);
  });
});
