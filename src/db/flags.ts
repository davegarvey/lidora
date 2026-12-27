import { getDb } from './open';

export const READ_UNREAD = 0;
export const READ_READ = 1;
export const STAR_UNSTARRED = 0;
export const STAR_STARRED = 1;
export const FLAGS_RECONCILED_KEY = 'item-flags-reconciled';

export interface ItemFlag {
  id: string;
  feedId: string;
  read: 0 | 1;
  starred: 0 | 1;
}

export function readToFlag(b: boolean): 0 | 1 {
  return b ? READ_READ : READ_UNREAD;
}

export function flagToRead(n: number): boolean {
  return n === READ_READ;
}

export function starToFlag(b: boolean): 0 | 1 {
  return b ? STAR_STARRED : STAR_UNSTARRED;
}

export function flagToStar(n: number): boolean {
  return n === STAR_STARRED;
}

export async function getFlag(id: string): Promise<ItemFlag | undefined> {
  const db = await getDb();
  return db.get('itemFlags', id);
}

export async function getItemFlags(): Promise<ItemFlag[]> {
  const db = await getDb();
  return db.getAll('itemFlags');
}

export async function setFlag(flag: ItemFlag): Promise<void> {
  const db = await getDb();
  await db.put('itemFlags', flag);
}

export async function bulkSetFlags(flags: ItemFlag[]): Promise<void> {
  if (flags.length === 0) return;
  const db = await getDb();
  const tx = db.transaction(['items', 'itemFlags'], 'readwrite');
  const itemsStore = tx.objectStore('items');
  const flagsStore = tx.objectStore('itemFlags');
  for (const flag of flags) {
    await flagsStore.put(flag);
    const item = await itemsStore.get(flag.id);
    const read = flagToRead(flag.read);
    const starred = flagToStar(flag.starred);
    if (item && (item.read !== read || item.starred !== starred)) await itemsStore.put({ ...item, read, starred });
  }
  await tx.done;
}

/**
 * Aligns article records with their flags once per library, so the flag
 * indexes can answer filtered lists. Flags win because sync writes them for
 * every article; earlier versions left older article records behind.
 */
export async function reconcileItemFlags(): Promise<void> {
  const db = await getDb();
  if ((await db.get('meta', FLAGS_RECONCILED_KEY))?.value === true) return;
  const tx = db.transaction(['items', 'itemFlags', 'meta'], 'readwrite');
  const itemsStore = tx.objectStore('items');
  const flagsStore = tx.objectStore('itemFlags');
  const [items, flags] = await Promise.all([itemsStore.getAll(), flagsStore.getAll()]);
  const flagById = new Map(flags.map((flag) => [flag.id, flag]));
  for (const item of items) {
    const flag = flagById.get(item.id);
    if (!flag) {
      await flagsStore.put({ id: item.id, feedId: item.feedId, read: readToFlag(item.read), starred: starToFlag(item.starred) });
      continue;
    }
    const read = flagToRead(flag.read);
    const starred = flagToStar(flag.starred);
    if (item.read !== read || item.starred !== starred) await itemsStore.put({ ...item, read, starred });
  }
  await tx.objectStore('meta').put({ key: FLAGS_RECONCILED_KEY, value: true });
  await tx.done;
}

export async function deleteFlagsByFeed(feedId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('itemFlags', 'readwrite');
  let cursor = await tx.store
    .index('by-feed-id')
    .openCursor(IDBKeyRange.only(feedId));
  while (cursor) {
    cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}
