import { describe, expect, it } from 'vitest';
import type { Feed } from '../src/db/types';
import { refreshActionLabel, refreshTargetForSelection, refreshTiersForSelection } from '../src/feeds/scope';

const feed = (id: string, tags?: string[]): Feed => ({
  id,
  url: `https://${id}.example/feed`,
  title: id,
  tags,
  lastFetched: null,
  learnedIntervalMs: 3_600_000,
});

describe('refresh target selection', () => {
  const feeds = [
    feed('dev', ['Development']),
    feed('design', ['design']),
    feed('untagged'),
  ];

  it('snapshots every feed in All mode', () => {
    expect(refreshTargetForSelection(feeds, null, [])).toEqual(new Set(['dev', 'design', 'untagged']));
  });

  it('targets only the selected feed', () => {
    expect(refreshTargetForSelection(feeds, 'design', [])).toEqual(new Set(['design']));
  });

  it('matches tags case-insensitively with OR semantics', () => {
    expect(refreshTargetForSelection(feeds, null, ['development', 'DESIGN'])).toEqual(new Set(['dev', 'design']));
  });

  it('narrows matching tags to the selected feed', () => {
    expect(refreshTargetForSelection(feeds, 'dev', ['development'])).toEqual(new Set(['dev']));
    expect(refreshTargetForSelection(feeds, 'design', ['development', 'DESIGN'])).toEqual(new Set(['design']));
  });

  it('keeps a selected feed outside the active tags as an empty target', () => {
    expect(refreshTargetForSelection(feeds, 'design', ['development'])).toEqual(new Set());
    expect(refreshTargetForSelection(feeds, 'missing', ['development'])).toEqual(new Set());
  });

  it('keeps an unmatched tag as an empty target', () => {
    expect(refreshTargetForSelection(feeds, null, ['missing'])).toEqual(new Set());
  });

  it('ignores the starred item filter because it is not part of the target', () => {
    expect(refreshTargetForSelection(feeds, null, [])).toEqual(new Set(['dev', 'design', 'untagged']));
  });
});

describe('refresh tiers', () => {
  const feeds = [
    feed('dev', ['Development']),
    feed('design', ['design']),
    feed('untagged'),
  ];

  it('keeps All mode in the normal-order remainder', () => {
    expect(refreshTiersForSelection(feeds, null, [])).toEqual({
      river: new Set(),
      tags: new Set(),
      rest: new Set(['dev', 'design', 'untagged']),
    });
  });

  it('puts a selected feed before every other feed', () => {
    expect(refreshTiersForSelection(feeds, 'design', [])).toEqual({
      river: new Set(['design']),
      tags: new Set(),
      rest: new Set(['dev', 'untagged']),
    });
  });

  it('puts tag matches in the river tier when no feed is selected', () => {
    expect(refreshTiersForSelection(feeds, null, ['development', 'DESIGN'])).toEqual({
      river: new Set(['dev', 'design']),
      tags: new Set(),
      rest: new Set(['untagged']),
    });
  });

  it('puts other tag matches between the selected feed and the remainder', () => {
    expect(refreshTiersForSelection(feeds, 'dev', ['development', 'DESIGN'])).toEqual({
      river: new Set(['dev']),
      tags: new Set(['design']),
      rest: new Set(['untagged']),
    });
  });

  it('skips an empty river tier and limits IDs to the supplied feeds', () => {
    expect(refreshTiersForSelection(feeds, 'design', ['development'])).toEqual({
      river: new Set(),
      tags: new Set(['dev']),
      rest: new Set(['design', 'untagged']),
    });
    expect(refreshTiersForSelection(feeds, 'missing', [])).toEqual({
      river: new Set(),
      tags: new Set(),
      rest: new Set(['dev', 'design', 'untagged']),
    });
  });
});

describe('refresh action labels', () => {
  it('describes All mode', () => {
    expect(refreshActionLabel(null, [])).toBe('Refresh all feeds');
  });

  it('describes a feed scope', () => {
    expect(refreshActionLabel('feed-id', [])).toBe('Refresh selected feed');
  });

  it('describes a tag scope', () => {
    expect(refreshActionLabel(null, ['news'])).toBe('Refresh selected feeds');
  });

  it('describes a combined feed and tag scope as the selected feed', () => {
    expect(refreshActionLabel('feed-id', ['news'])).toBe('Refresh selected feed');
  });
});
