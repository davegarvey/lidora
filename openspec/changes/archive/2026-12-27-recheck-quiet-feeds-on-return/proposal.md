## Why

Measured with 40 real feeds, a feed that is checked on return offers its new posts quickly. The delay lies in feeds that are not checked. A browser without server polling skips a quiet feed until its learned interval of up to 24 hours has passed: returning after 3 hours, it checked 11 or 12 of the 38 feeds that load, and new posts in the feed being viewed did not appear while the page was watched. With this change it checked all 38 and offered them in about a quarter of a second. Separately, the feed proxy treats `s-maxage`, which publishers set for a CDN they can purge, as its own lifetime, so it can hold a feed for 24 hours even when it is checked.

## What Changes

- On arrival (launch, return, idle catch-up or reconnection), the browser fetches every feed last checked more than an hour ago, not only those covered by server polling.
- The feed proxy no longer uses `s-maxage` as a freshness hint. `max-age`, `Expires`, `<ttl>` and `sy:updatePeriod` still apply.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `upstream-request-governance`: feeds are due on arrival an hour after their last check.
- `shared-feed-cache`: `s-maxage` is not a freshness hint.

## Impact

- `src/feeds/scheduler.ts`, `server/fetch.ts`, their tests and the README.
- More `/feed` requests on arrival from browsers with many quiet feeds, and more upstream requests to publishers that send a long `s-maxage`.
