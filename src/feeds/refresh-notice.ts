import type { Feed } from '../db/types';
import type { RefreshTarget } from './scope';

export const REFRESH_NOTICE_MS = 6000;
export const OFFLINE_NOTICE = 'You’re offline. Showing saved articles.';
export const REFRESH_FAILED_NOTICE = 'Couldn’t refresh your feeds. Lidora will keep trying.';

export function refreshNotice(feeds: readonly Feed[], target: RefreshTarget): string {
  const requested = feeds.filter((feed) => target.has(feed.id) && Boolean(feed.url) && feed.removedAt == null);
  const failed = requested.filter((feed) => feed.refreshError);
  if (failed.length === 0 || failed.length * 2 < requested.length) return '';
  if (requested.length === 1) return `Couldn’t refresh ${requested[0].title}. Lidora will keep trying.`;
  if (failed.length === requested.length) return REFRESH_FAILED_NOTICE;
  return `Couldn’t refresh ${failed.length} of ${requested.length} feeds. Lidora will keep trying.`;
}
