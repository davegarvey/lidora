import { describe, expect, it } from 'vitest';
import type { Item } from '../db/types';
import { feedPreferences, insertArrivals, rankForYou, type RankingContext } from './feedRanking';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1000 * DAY;

function item(id: string, feedId: string, ageDays: number, patch: Partial<Item> = {}): Item {
  const at = NOW - ageDays * DAY;
  return { id, feedId, guid: id, title: id, excerpt: '', publishedAt: at, updatedAt: at, createdAt: at, read: false, starred: false, ...patch };
}

function context(patch: Partial<RankingContext> = {}): RankingContext {
  return { preferences: new Map(), feedback: {}, shown: new Map(), ...patch };
}

const rank = (items: Item[], patch: Partial<RankingContext> = {}, limit?: number) => rankForYou(items, context(patch), limit, NOW).map((entry) => entry.id);
const series = (feedId: string, count: number, ageDays: (index: number) => number, patch?: Partial<Item>) =>
  Array.from({ length: count }, (_, index) => item(`${feedId}${index}`, feedId, ageDays(index), patch));

describe('feed preferences', () => {
  it('is neutral without any opened articles', () => {
    expect(feedPreferences(series('a', 20, () => 5), NOW).size).toBe(0);
  });

  it('prefers feeds the reader opens more often, whatever their volume', () => {
    const articles = [
      ...series('busy', 200, () => 5).map((entry, index) => ({ ...entry, read: index < 6 })),
      ...series('quiet', 10, () => 5).map((entry, index) => ({ ...entry, read: index < 5 })),
    ];
    const preferences = feedPreferences(articles, NOW);
    expect(preferences.get('quiet')).toBeGreaterThan(1);
    expect(preferences.get('busy')).toBeLessThan(0);
  });

  it('pulls small samples toward the average', () => {
    const liked = series('large', 40, () => 5).map((entry, index) => ({ ...entry, read: index < 20 }));
    const small = [item('small', 'small', 5, { read: true })];
    const ignored = series('ignored', 200, () => 5);
    const preferences = feedPreferences([...liked, ...small, ...ignored], NOW);
    expect(preferences.get('small')).toBeGreaterThan(0);
    expect(preferences.get('small')).toBeLessThan(preferences.get('large')!);
  });

  it('does not count new arrivals or a subscription back catalogue as ignored', () => {
    const history = [...series('a', 10, () => 5).map((entry, index) => ({ ...entry, read: index < 5 })), ...series('b', 10, () => 5).map((entry, index) => ({ ...entry, read: index < 5 }))];
    const unopened = [
      ...series('fresh', 30, () => 1),
      ...series('catalogue', 30, () => 40, { createdAt: NOW - 5 * DAY }),
    ];
    const preferences = feedPreferences([...history, ...unopened], NOW);
    expect(preferences.has('fresh')).toBe(false);
    expect(preferences.has('catalogue')).toBe(false);
  });
});

const filler = (count: number) => Array.from({ length: count }, (_, index) => item(`filler${index}`, `filler${index}`, index / 100));

describe('For you ranking', () => {
  it('shows newest first when nothing else separates the articles', () => {
    expect(rank([item('old', 'a', 2), item('new', 'b', 0), item('middle', 'c', 1)])).toEqual(['new', 'middle', 'old']);
  });

  it('gives a preferred feed a head start that age still overcomes', () => {
    const preferences = new Map([['liked', 1]]);
    expect(rank([item('other', 'other', 0), item('liked', 'liked', 2.5)], { preferences })).toEqual(['liked', 'other']);
    expect(rank([item('other', 'other', 0), item('liked', 'liked', 3.5)], { preferences })).toEqual(['other', 'liked']);
  });

  it('moves an article down each time it has been shown', () => {
    const items = [item('seen-twice', 'a', 0), item('seen-once', 'b', 0.1), item('unseen', 'c', 2)];
    expect(rank(items, { shown: new Map([['seen-twice', 2], ['seen-once', 1]]) })).toEqual(['unseen', 'seen-once', 'seen-twice']);
  });

  it('prevents runs from a busy feed without holding it back further down', () => {
    const items = [...series('busy', 60, (index) => index / 100), item('quiet', 'quiet', 1)];
    const order = rank(items);
    expect(order.indexOf('quiet')).toBe(1);
    expect(order).toHaveLength(61);
  });

  it('keeps every fifth row for an unseen article from a preferred feed', () => {
    const order = rank([...filler(40), ...series('liked', 4, (index) => 5 + index / 2)], { preferences: new Map([['liked', 0.5]]) });
    expect([4, 9, 14].map((index) => order[index].startsWith('liked'))).toEqual([true, true, true]);
  });

  it('does not reserve rows for shown, neutral, new or week-old articles', () => {
    const fifth = (candidate: Item, patch: Partial<RankingContext>) => rank([...filler(20), candidate], patch)[4] === candidate.id;
    const preferences = new Map([['liked', 0.5]]);
    expect(fifth(item('x', 'liked', 6.5), { preferences })).toBe(true);
    expect(fifth(item('x', 'liked', 6.5), { preferences, shown: new Map([['x', 1]]) })).toBe(false);
    expect(fifth(item('x', 'neutral', 6.5), { preferences })).toBe(false);
    expect(fifth(item('x', 'liked', 7.5), { preferences })).toBe(false);
  });

  it('uses direct feedback as a bounded signal', () => {
    const items = [item('a', 'a', 0), item('b', 'b', 2)];
    expect(rank(items, { feedback: { b: 'more' } })).toEqual(['b', 'a']);
    expect(rank(items, { feedback: { a: 'less' } })).toEqual(['b', 'a']);
    expect(rank([item('a', 'a', 0), item('b', 'b', 5)], { feedback: { b: 'more' } })).toEqual(['a', 'b']);
  });

  it('returns each article once, up to the limit', () => {
    const items = [...series('a', 30, (index) => index), ...series('b', 30, (index) => index)];
    const preferences = new Map([['a', 1]]);
    expect(new Set(rank(items, { preferences })).size).toBe(60);
    expect(rank(items, { preferences }, 12)).toEqual(rank(items, { preferences }).slice(0, 12));
  });
});

describe('insertArrivals', () => {
  it('adds only unknown articles and never reorders the presented ones', () => {
    const [a, b, c, arrival, known] = ['a', 'b', 'c', 'arrival', 'known'].map((id) => item(id, 'feed', 1));
    const result = insertArrivals([a, b, c], [c, arrival, known, a, b], new Set(['a', 'b', 'c', 'known']));
    expect(result.map((entry) => entry.id)).toEqual(['a', 'arrival', 'b', 'c']);
  });
});
