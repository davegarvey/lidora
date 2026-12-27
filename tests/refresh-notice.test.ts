import { describe, expect, it } from 'vitest';
import type { Feed } from '../src/db/types';
import { REFRESH_FAILED_NOTICE, refreshNotice } from '../src/feeds/refresh-notice';

const feed = (id: string, failed = false, overrides: Partial<Feed> = {}): Feed => ({
  id,
  url: `https://${id}.example/feed.xml`,
  title: id,
  learnedIntervalMs: 1,
  lastFetched: 1,
  refreshError: failed ? { retryAt: 1, attempts: 1, lastStatus: 502, lastRetryAfter: null } : null,
  ...overrides,
});
const notice = (feeds: Feed[], target = feeds.map((entry) => entry.id)) => refreshNotice(feeds, new Set(target));

describe('refreshNotice', () => {
  it('stays quiet when fewer than half of the feeds fail', () => {
    expect(notice([feed('a', true), feed('b'), feed('c')])).toBe('');
    expect(notice([])).toBe('');
  });

  it('counts the failures once they reach half', () => {
    expect(notice([feed('a', true), feed('b', true), feed('c')])).toContain('2 of 3 feeds');
  });

  it('reports a complete failure', () => {
    expect(notice([feed('a', true), feed('b', true)])).toBe(REFRESH_FAILED_NOTICE);
  });

  it('names the only requested feed and ignores failures elsewhere', () => {
    expect(notice([feed('a', true), feed('b')], ['a'])).toContain('Couldn’t refresh a.');
    expect(notice([feed('a', true), feed('b')], ['b'])).toBe('');
  });

  it('leaves out feeds removed by their publisher', () => {
    expect(notice([feed('a', true, { removedAt: 1 }), feed('b')])).toBe('');
  });
});
