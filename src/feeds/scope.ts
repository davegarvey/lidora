import type { Feed } from '../db/types';
import { normalizeTag } from '../util/tags';

export type RefreshTarget = ReadonlySet<string>;

export interface RefreshTiers {
  river: RefreshTarget;
  tags: RefreshTarget;
  rest: RefreshTarget;
}

export function feedsMatchingTags(feeds: Feed[], activeTags: readonly string[]): Feed[] {
  const tagSet = new Set(
    activeTags
      .map((tag) => normalizeTag(tag))
      .filter((tag): tag is string => tag !== null && tag.length > 0),
  );
  if (tagSet.size === 0) return [];
  return feeds.filter((feed) => feed.tags?.some((tag) => {
    const normalized = normalizeTag(tag);
    return normalized !== null && tagSet.has(normalized);
  }));
}

export function refreshTargetForSelection(
  feeds: Feed[],
  riverScope: string | null,
  activeTags: readonly string[],
): RefreshTarget {
  if (activeTags.length === 0) {
    return riverScope === null ? new Set(feeds.map((feed) => feed.id)) : new Set([riverScope]);
  }
  const matching = new Set(feedsMatchingTags(feeds, activeTags).map((feed) => feed.id));
  if (riverScope !== null) return matching.has(riverScope) ? new Set([riverScope]) : new Set();
  return matching;
}

export function refreshTiersForSelection(
  feeds: Feed[],
  riverScope: string | null,
  activeTags: readonly string[],
): RefreshTiers {
  const rest = new Set(feeds.map((feed) => feed.id));
  if (riverScope === null && activeTags.length === 0) {
    return { river: new Set(), tags: new Set(), rest };
  }
  const river = new Set(
    [...refreshTargetForSelection(feeds, riverScope, activeTags)].filter((id) => rest.has(id)),
  );
  const tags = new Set(feedsMatchingTags(feeds, activeTags).map((feed) => feed.id));
  for (const id of river) {
    tags.delete(id);
    rest.delete(id);
  }
  for (const id of tags) rest.delete(id);
  return { river, tags, rest };
}

export function refreshActionLabel(riverScope: string | null, activeTags: readonly string[]): string {
  if (riverScope !== null) return 'Refresh selected feed';
  if (activeTags.length > 0) return 'Refresh selected feeds';
  return 'Refresh all feeds';
}
