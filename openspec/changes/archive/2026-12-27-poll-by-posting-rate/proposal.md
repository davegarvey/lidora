## Why

Server polling doubles its wait each time a feed is unchanged, up to 12 hours, and returns to 30 minutes after any new post. It remembers nothing about how often the feed posts. A feed that posts daily is therefore checked often just after a post, when another is unlikely, and rarely when the next one is due.

Replaying real post times shows that spreading the same number of checks by posting rate roughly halves the average delay.

## What Changes

- Estimate each feed's posts per day and derive its wait from that estimate, between 30 minutes and 6 hours.
- Check again 90 minutes after finding a new post, or 30 minutes for feeds with at least 12 posts a day, then lengthen the wait while nothing further appears.
- Reduce the longest ordinary wait from 12 to 6 hours, however rarely a feed posts.
- Store the estimate on the polled feed and seed existing feeds from retained items.
- Ignore entries older than the 7-day retention period when deciding whether a feed has posted.

Failure back-off, retry delays and upstream freshness hints are unchanged and can still lengthen a wait to 24 hours.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `server-feed-polling`: successful polls are scheduled from each feed's posting rate, with a 6-hour maximum.

## Impact

- `server/feed-poller.ts`, new `server/poll-schedule.ts`, and poll migration `0005_post_rates.sql`.
- No client, API or dependency changes.
