import type { Item } from './db/types';

export function pendingPresentation(current: readonly Item[], candidate: readonly Item[], limit: number): string | null {
  const currentIds = current.map((item) => item.id);
  const nextIds = candidate.map((item) => item.id);
  const currentSet = new Set(currentIds);
  const nextSet = new Set(nextIds);
  const additions = new Set(candidate.filter((item) => !currentSet.has(item.id)).map((item) => item.id)).size;
  const oldSurvivors = currentIds.filter((id) => nextSet.has(id)).join('\0');
  const nextSurvivors = nextIds.filter((id) => currentSet.has(id)).join('\0');
  const firstRemoved = currentIds.findIndex((id) => !nextSet.has(id));
  const removedTail = firstRemoved < 0 ? [] : currentIds.slice(firstRemoved);
  const onlyDisplaced = removedTail.length === 0
    || (candidate.length >= limit && removedTail.length <= additions && removedTail.every((id) => !nextSet.has(id)));
  const onlyAdditions = oldSurvivors === nextSurvivors && onlyDisplaced;
  if (additions > 0 && onlyAdditions) return `Show ${additions} new`;
  return nextIds.join('\0') === currentIds.join('\0') ? null : 'Show updates';
}

export function mergePresentedRecords(presented: readonly Item[], candidate: readonly Item[]): Item[] {
  const candidateById = new Map(candidate.map((item) => [item.id, item]));
  return presented.map((item) => candidateById.get(item.id) ?? item);
}

function sameArticle(a: Item, b: Item): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof Item)[]);
  keys.delete('lastSeenAt');
  for (const key of keys) if (a[key] !== b[key]) return false;
  return true;
}

export function reuseUnchangedRecords(presented: readonly Item[], next: readonly Item[]): Item[] {
  const presentedById = new Map(presented.map((item) => [item.id, item]));
  return next.map((item) => {
    const existing = presentedById.get(item.id);
    return existing && sameArticle(existing, item) ? existing : item;
  });
}
