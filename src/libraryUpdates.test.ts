import { describe, expect, it } from 'vitest';
import type { Item } from './db/types';
import { pendingPresentation } from './libraryUpdates';

const item = (id: string): Item => ({
  id,
  feedId: 'feed',
  guid: id,
  title: id,
  publishedAt: 1,
  updatedAt: 1,
  excerpt: '',
  read: false,
  starred: false,
  createdAt: 1,
});

describe('pendingPresentation', () => {
  it('counts additions when they only push the oldest articles past the limit', () => {
    expect(pendingPresentation([item('a'), item('b'), item('c')], [item('n'), item('a'), item('b')], 3)).toBe('Show 1 new');
    expect(pendingPresentation([item('a'), item('b')], [item('m'), item('n')], 2)).toBe('Show 2 new');
  });

  it('uses mixed wording when a full list lost articles for another reason', () => {
    expect(pendingPresentation([item('a'), item('b'), item('c')], [item('n'), item('b'), item('c')], 3)).toBe('Show updates');
    expect(pendingPresentation([item('a'), item('b'), item('c')], [item('n'), item('a')], 2)).toBe('Show updates');
    expect(pendingPresentation([item('a'), item('b')], [item('n'), item('a')], 3)).toBe('Show updates');
  });

  it('counts distinct candidate additions and ignores repeated batches', () => {
    expect(pendingPresentation([item('a')], [item('b'), item('a'), item('b')], 500)).toBe('Show 1 new');
  });

  it('describes removals and reordering as updates', () => {
    expect(pendingPresentation([item('a'), item('b')], [item('b')], 500)).toBe('Show updates');
    expect(pendingPresentation([item('a'), item('b')], [item('b'), item('a')], 500)).toBe('Show updates');
  });

  it('clears when the candidate matches the presented IDs', () => {
    expect(pendingPresentation([item('a')], [item('a')], 500)).toBeNull();
  });
});
