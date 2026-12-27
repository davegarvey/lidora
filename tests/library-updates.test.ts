import { describe, expect, it } from 'vitest';
import { reuseUnchangedRecords } from '../src/libraryUpdates';
import type { Item } from '../src/db/types';

const item = (id: string, over: Partial<Item> = {}): Item => ({ id, feedId: 'feed', guid: id, title: id, publishedAt: 1, updatedAt: 1, excerpt: '', read: false, starred: false, createdAt: 1, lastSeenAt: 1, ...over });

describe('reuseUnchangedRecords', () => {
  it('keeps the presented record when only the last-seen time differs', () => {
    const presented = [item('a'), item('b')];
    const result = reuseUnchangedRecords(presented, [item('b', { lastSeenAt: 2 }), item('a', { lastSeenAt: 2 })]);
    expect(result[0]).toBe(presented[1]);
    expect(result[1]).toBe(presented[0]);
  });

  it('takes the new record when any other field changes, appears or disappears', () => {
    const presented = [item('a'), item('b'), item('c', { author: 'Someone' })];
    const next = [item('a', { read: true }), item('b', { firstOpenedAt: 5 }), item('c')];
    const result = reuseUnchangedRecords(presented, next);
    result.forEach((entry, index) => expect(entry).toBe(next[index]));
  });

  it('follows the membership and order of the next list', () => {
    const presented = [item('a'), item('b')];
    const result = reuseUnchangedRecords(presented, [item('new'), item('b')]);
    expect(result.map((entry) => entry.id)).toEqual(['new', 'b']);
  });
});
