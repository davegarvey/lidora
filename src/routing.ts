export function hashId(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export function itemUrl(item: { id: string; title?: string }): string {
  const h = hashId(item.id);
  const slug = item.title ? slugify(item.title) : '';
  return slug ? `/i/${h}/${slug}` : `/i/${h}`;
}

export interface ListScope {
  feedId: string | null;
  tags: string[];
}

interface HistoryState {
  overlay?: boolean;
  list?: ListScope;
  readerDepth?: number;
}

export function historyState(): HistoryState {
  const current: unknown = history.state;
  return typeof current === 'object' && current !== null ? current : {};
}

export function sameListScope(a: ListScope | undefined, b: ListScope): boolean {
  return a !== undefined && a.feedId === b.feedId && a.tags.length === b.tags.length && a.tags.every((tag, index) => tag === b.tags[index]);
}

export function onOverlayEntry(): boolean {
  return historyState().overlay === true;
}

/** Adds an entry, reusing the one held by an open overlay so that Back skips the overlay. */
export function pushEntry(state: unknown, url: string): void {
  if (onOverlayEntry()) history.replaceState(state, '', url);
  else history.pushState(state, '', url);
}

/** Goes back past any overlay entry and then the given number of entries. */
export function leaveEntries(count: number): void {
  const steps = count + (onOverlayEntry() ? 1 : 0);
  if (steps === 1) history.back();
  else history.go(-steps);
}

/** How many entries the open article sits above the article list, or 0 when the list is not below it. */
export function readerDepth(): number {
  return historyState().readerDepth ?? 0;
}

export function writeItemHistory(item: { id: string; title?: string }, replace = false, depth = readerDepth()): void {
  const entry = depth > 0 ? { itemId: item.id, readerDepth: depth } : { itemId: item.id };
  const url = itemUrl(item);
  if (replace) history.replaceState(entry, '', url);
  else pushEntry(entry, url);
}

export function itemIdFromHistoryState(state: unknown, hash: string): string | null {
  if (typeof state !== 'object' || state === null || !('itemId' in state)) return null;
  const itemId = (state as { itemId?: unknown }).itemId;
  return typeof itemId === 'string' && hashId(itemId) === hash ? itemId : null;
}

export function parseItemIdFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/i\/([a-z0-9]+)/);
  return match?.[1] ?? null;
}

export function isStatsPath(pathname: string): boolean {
  return pathname === '/stats' || pathname === '/stats/';
}

export const SETTINGS_SECTIONS = ['appearance', 'subscriptions', 'devices', 'agents', 'storage', 'server-data', 'about'] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export interface SettingsAvailability {
  sync: boolean;
  syncKey: boolean;
}

export function isSettingsSection(value: string): value is SettingsSection {
  return (SETTINGS_SECTIONS as readonly string[]).includes(value);
}

export function settingsSectionAvailable(section: SettingsSection, availability: SettingsAvailability): boolean {
  if (section === 'devices' || section === 'agents') return availability.sync;
  if (section === 'server-data') return availability.sync && availability.syncKey;
  return true;
}

export function availableSettingsSections(availability: SettingsAvailability): SettingsSection[] {
  return SETTINGS_SECTIONS.filter((section) => settingsSectionAvailable(section, availability));
}

export interface SettingsRoute {
  section: SettingsSection | null;
}

export function parseSettingsPath(pathname: string, availability: SettingsAvailability): SettingsRoute | null {
  const match = /^\/settings(?:\/([^/]*))?\/?$/.exec(pathname);
  if (!match) return null;
  const segment = match[1];
  if (segment === undefined || !isSettingsSection(segment)) return { section: null };
  return { section: settingsSectionAvailable(segment, availability) ? segment : null };
}

export function settingsUrl(section: SettingsSection | null): string {
  return section ? `/settings/${section}` : '/settings';
}
