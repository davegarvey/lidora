import { getDb } from './open';

export const SHOWN_RETENTION_MS = 60 * 24 * 60 * 60 * 1000;
const REPEAT_INTERVAL_MS = 60 * 60 * 1000;

/** Counts articles as shown, at most once an hour each, so scrolling back and forth is one showing. */
export async function recordShown(ids: readonly string[], now = Date.now()): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('shownArticles', 'readwrite');
  await Promise.all([...new Set(ids)].map(async (id) => {
    const existing = await tx.store.get(id);
    if (existing && now - existing.lastShownAt < REPEAT_INTERVAL_MS) return;
    await tx.store.put({ id, count: (existing?.count ?? 0) + 1, lastShownAt: now });
  }));
  await tx.done;
}

export async function forgetShown(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('shownArticles', id);
}

export async function getShownCounts(): Promise<Map<string, number>> {
  const db = await getDb();
  return new Map((await db.getAll('shownArticles')).map((entry) => [entry.id, entry.count]));
}

export async function pruneShown(now = Date.now()): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('shownArticles', 'readwrite');
  let cursor = await tx.store.index('by-last-shown').openKeyCursor(IDBKeyRange.upperBound(now - SHOWN_RETENTION_MS));
  while (cursor) {
    void tx.store.delete(cursor.primaryKey);
    cursor = await cursor.continue();
  }
  await tx.done;
}
