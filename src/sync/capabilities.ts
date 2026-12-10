/**
 * Server capability detection. Cached per page load (not across reloads)
 * so a server that comes online after a page load is detected on the
 * next page reload.
 */

export interface SyncCapabilities {
  sync: boolean;
  stats: boolean;
  items: boolean;
  bundle?: boolean;
}

let cached: SyncCapabilities | null = null;

export async function getSyncCapabilities(fetchImpl: typeof fetch = fetch): Promise<SyncCapabilities> {
  if (cached !== null) return cached;
  try {
    const res = await fetchImpl('/sync/capabilities', { method: 'GET' });
    if (!res.ok) {
      cached = { sync: false, stats: false, items: false, bundle: false };
      return cached;
    }
    const body = (await res.json()) as { sync?: boolean; stats?: boolean; items?: boolean; bundle?: boolean };
    cached = {
      sync: body.sync === true,
      stats: body.stats === true,
      items: body.items === true,
      bundle: body.bundle === true,
    };
    return cached;
  } catch {
    cached = { sync: false, stats: false, items: false, bundle: false };
    return cached;
  }
}

export async function isSyncAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  return (await getSyncCapabilities(fetchImpl)).sync;
}

export async function isStatsSyncAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const capabilities = await getSyncCapabilities(fetchImpl);
  return capabilities.sync && capabilities.stats;
}

export async function isItemSyncAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const capabilities = await getSyncCapabilities(fetchImpl);
  return capabilities.sync && capabilities.items;
}

export async function isBundleSyncAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const capabilities = await getSyncCapabilities(fetchImpl);
  return capabilities.sync && capabilities.bundle === true;
}

export function resetSyncCapabilityCache(): void {
  cached = null;
}
