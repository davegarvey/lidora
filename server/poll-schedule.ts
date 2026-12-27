/**
 * Chooses how long to wait before polling a feed again, from how often it
 * posts.
 *
 * Each feed keeps a decaying average of its posts per day over about two weeks.
 * The wait is the time over which a feed posting at that rate is expected to
 * build up WAITING_BUDGET_MS of delay, summed over its posts. For a steady rate
 * r that sum is r * wait^2 / 2, so the wait shrinks with the square root of the
 * rate. A poll that finds a new post also limits the next wait to 90 minutes,
 * or 30 for a busy feed, doubling with each unchanged poll, so that posts that
 * come in bursts are collected sooner than the average suggests. No wait
 * exceeds six hours.
 */

const DAY_MS = 24 * 60 * 60_000;

export const POLL_MIN_INTERVAL_MS = 30 * 60_000;
export const POLL_MAX_INTERVAL_MS = 6 * 60 * 60_000;
export const POST_RATE_WINDOW_MS = 14 * DAY_MS;
export const AFTER_POST_INTERVAL_MS = 90 * 60_000;
export const BUSY_POSTS_PER_DAY = 12;
const WAITING_BUDGET_MS = 100 * 60_000;
const DEFAULT_POSTS_PER_DAY = 1;
const PRIOR_DAYS = 0.5;
const MIN_COVERED_MS = DAY_MS / 4;
const PRIOR_POSTS_PER_DAY = 0.1;

export interface PostRate {
  daily: number;
  at: number;
}

export function initialPostRate(publishedTimes: (number | null)[], now: number): PostRate {
  const ages = publishedTimes.filter((time): time is number => time !== null).map((time) => Math.max(0, now - time));
  if (ages.length === 0) return { daily: DEFAULT_POSTS_PER_DAY, at: now };
  const weight = ages.reduce((sum, age) => sum + Math.exp(-age / POST_RATE_WINDOW_MS), 0);
  const coveredMs = ages.reduce((oldest, age) => Math.max(oldest, age), MIN_COVERED_MS);
  const coveredDays = (POST_RATE_WINDOW_MS / DAY_MS) * (1 - Math.exp(-coveredMs / POST_RATE_WINDOW_MS));
  const daily = (weight + PRIOR_POSTS_PER_DAY * PRIOR_DAYS) / (coveredDays + PRIOR_DAYS);
  return { daily, at: now };
}

export function updatePostRate(rate: PostRate, newPosts: number, now: number): PostRate {
  const elapsed = Math.max(0, now - rate.at);
  return {
    daily: rate.daily * Math.exp(-elapsed / POST_RATE_WINDOW_MS) + newPosts * (DAY_MS / POST_RATE_WINDOW_MS),
    at: now,
  };
}

/**
 * Entries older than the retention period are usually ones that expired from
 * the poll database and were stored again, so they do not count as new posts.
 * Undated entries cannot be told apart, so a batch of them counts once.
 */
export function countNewPosts(publishedTimes: (number | null)[], oldestCounted: number): number {
  const dated = publishedTimes.filter((time) => time !== null && time >= oldestCounted).length;
  return dated + (publishedTimes.includes(null) ? 1 : 0);
}

export function pollDelayMs(postsPerDay: number, unchangedStreak: number): number {
  const byRate = postsPerDay > 0 ? Math.sqrt((2 * WAITING_BUDGET_MS * DAY_MS) / postsPerDay) : POLL_MAX_INTERVAL_MS;
  const afterPost = postsPerDay >= BUSY_POSTS_PER_DAY ? POLL_MIN_INTERVAL_MS : AFTER_POST_INTERVAL_MS;
  const sinceLastPost = afterPost * 2 ** Math.max(0, unchangedStreak);
  return Math.max(Math.round(Math.min(byRate, sinceLastPost, POLL_MAX_INTERVAL_MS)), POLL_MIN_INTERVAL_MS);
}
