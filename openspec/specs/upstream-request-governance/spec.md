# upstream-request-governance Specification

## Purpose
This capability limits unnecessary upstream traffic across Lidora's refresh scheduler and proxy fetch paths, and makes rate-limit and challenge responses diagnosable without persisting feed URLs or content.

## Requirements

### Requirement: Learn refresh cadence from newly observed items

The browser refresh scheduler SHALL calculate learned cadence using only newly observed items and elapsed time, never snapshot size or item age alone. Refreshes after the learned interval that observe zero new items (including `304`) MAY lengthen the interval up to `24h`, returning toward `60m` when new items arrive.

#### Scenario: Large unchanged snapshot does not accelerate polling

- **WHEN** a feed returns many items that are already stored
- **THEN** the scheduler SHALL treat the refresh as having observed no new items
- **AND** the learned interval SHALL NOT be shortened because of the snapshot size

#### Scenario: Quiet feed backs off gradually

- **WHEN** a previously fetched feed returns `304` or zero new items after its learned interval has elapsed
- **THEN** its learned interval SHALL lengthen up to the configured maximum interval (`24h`)
- **AND** when a later refresh observes new items, the interval SHALL return toward the default (`60m`) or shorten if high-volume

#### Scenario: New entries are measured across observations

- **WHEN** a successful refresh discovers new item IDs
- **THEN** cadence learning SHALL use those newly discovered IDs and the elapsed time since the prior successful observation
- **AND** the next automatic refresh SHALL not occur before the configured minimum interval

### Requirement: Stagger automatic refreshes

The scheduler SHALL distribute scheduled feed refreshes over time using a stable per-feed jitter while the app stays open. Jitter SHALL NOT cause a feed to be refreshed before its learned interval has elapsed. A feed that has never been fetched and has no pending retry SHALL be due immediately, without jitter.

#### Scenario: Several feeds become due together

- **WHEN** multiple feeds reach their learned refresh time together while the app stays open
- **THEN** their automatic requests SHALL be spread across the configured jitter window
- **AND** each feed SHALL remain no earlier than its learned interval

#### Scenario: Feed never fetched

- **WHEN** the scheduler evaluates a feed with no last-fetched time and no pending retry
- **THEN** the feed SHALL be due at once, regardless of its jitter

### Requirement: Govern every Lidora upstream request by origin

Every upstream HTTP request initiated by Lidora through feed, article, image, discovery, and MCP functionality SHALL use the same origin-scoped request policy. The policy key SHALL consist of the normalized scheme, hostname, and effective port, independent of path and query. Every redirect destination SHALL pass through the policy for its destination origin.

#### Scenario: Shared origin budget, coalescing and queue bound
- **WHEN** upstream requests compete for slots
- **THEN** the policy SHALL enforce a configured minimum spacing between request starts and a bounded in-flight request limit within each runtime isolate, and share `419`/`429` cooldowns across isolates when D1 is available
- **AND** Concurrent requests for the same complete URL SHALL be coalesced where their request semantics match
- **AND** If a request cannot obtain a slot within the configured queue bound, Lidora SHALL return a local `429` response with `Retry-After` and SHALL not contact the upstream origin.

#### Scenario: Different feed paths share one origin budget

- **WHEN** requests target different paths or query strings on the same origin
- **THEN** all requests SHALL consume the same origin request budget
- **AND** the budget SHALL not be reset by changing the feed URL path or query

#### Scenario: Redirect reaches another origin

- **WHEN** an upstream response redirects to a different origin
- **THEN** the redirect destination request SHALL acquire a slot from that destination origin's policy

#### Scenario: Origin queue is full

- **WHEN** an upstream request cannot obtain an origin slot within the configured queue bound
- **THEN** Lidora SHALL return a local `429` response with `Retry-After` and request-source diagnostics
- **AND** Lidora SHALL not send that request upstream

### Requirement: Honor origin retry delays across statuses

Lidora SHALL parse and preserve valid `Retry-After` values on upstream and locally generated cooldown responses for every status subject to cooldown. The browser SHALL persist the returned retry time for feed failures and SHALL not let manual refresh bypass an active server cooldown. A valid upstream delay SHALL not be shortened by a Lidora retry cap.

#### Scenario: Generated retry delay is returned
- **WHEN** Lidora establishes a cooldown because the upstream omitted `Retry-After`
- **THEN** the proxy SHALL return a `Retry-After` value for the effective cooldown on the initial failure and subsequent cooldown responses

#### Scenario: Origin cooldown fallback and jitter
- **WHEN** an upstream request receives `429` or `419`
- **THEN** upstream `429` and `419` responses SHALL activate an origin-wide cooldown across all Lidora upstream fetch paths
- **AND** A `419` without a valid `Retry-After` SHALL use progressive backoff beginning at no less than six hours and increasing after repeated challenge responses, capped at 24 hours
- **AND** A `429` without a valid `Retry-After` SHALL use the configured origin fallback delay. Jitter MAY extend a valid delay but SHALL not cause an earlier retry.

#### Scenario: 419 includes Retry-After

- **WHEN** an upstream request returns `419` with a valid `Retry-After`
- **THEN** Lidora SHALL suppress requests to that origin across feed, article, image, discovery, and MCP paths until at least that time
- **AND** manual refresh SHALL not contact the origin during the cooldown

#### Scenario: Repeated 419 has no Retry-After

- **WHEN** the same origin returns another `419` after its prior cooldown expires and provides no valid `Retry-After`
- **THEN** the next origin cooldown SHALL increase according to the configured progressive backoff
- **AND** the cooldown SHALL not exceed 24 hours

#### Scenario: Initial 419 has no Retry-After

- **WHEN** an upstream returns `419` without a valid `Retry-After`
- **THEN** Lidora SHALL establish the configured progressive cooldown
- **AND** the initial proxy response SHALL include a `Retry-After` for that cooldown

#### Scenario: 429 delay is honored by the client

- **WHEN** an upstream or Lidora-generated cooldown response returns `429` with `Retry-After`
- **THEN** the browser SHALL persist that retry time
- **AND** background and manual feed refreshes SHALL not retry before it

### Requirement: Do not cache upstream failures

Proxy responses for upstream or Lidora-generated failures SHALL include `Cache-Control: no-store`. Successful response caching SHALL remain separate from failure cooldown storage. The `/img` route SHALL apply long-lived immutable cache headers only to successful responses.

#### Scenario: Image origin returns a rate limit

- **WHEN** an image upstream returns a non-success response such as `429` or `419`
- **THEN** the Lidora image response SHALL not be stored as a long-lived immutable response
- **AND** the response SHALL include `Cache-Control: no-store`

#### Scenario: Feed cooldown is active

- **WHEN** Lidora returns a cached cooldown response for a feed URL
- **THEN** browser or intermediary caching SHALL not outlive or bypass the server cooldown state

### Requirement: Expose privacy-safe upstream diagnostics

Proxy error responses SHALL distinguish an upstream response from a URL cooldown, an origin cooldown, and a local request-governor response. They SHALL expose the upstream status when one exists, the retry delay when applicable, and the route-level cache or policy outcome.

#### Scenario: Persist only allowlisted diagnostic metadata
- **WHEN** the proxy records a persistent diagnostic
- **THEN** persistent diagnostics SHALL contain only a one-way origin or URL hash, endpoint category, status, timing metadata, and an allowlist of non-sensitive upstream response metadata needed to distinguish origin responses from intermediary or local cooldown responses; they SHALL NOT contain raw URLs, query strings, article identifiers, arbitrary response headers, or response bodies.

#### Scenario: Upstream returns a 419

- **WHEN** the first upstream response for a request is `419`
- **THEN** the proxy response SHALL identify the upstream status and the initial upstream outcome
- **AND** persistent diagnostics SHALL not contain the raw URL or response body

#### Scenario: Later request is blocked by cooldown

- **WHEN** a request is rejected because an origin cooldown is active
- **THEN** the response SHALL identify the origin-cooldown outcome and include the remaining `Retry-After`
- **AND** the diagnostic SHALL distinguish the Lidora response from a new upstream response

### Requirement: Apply client limits before origin governance

The same-site check and the per-client limit for `/feed`, `/article` and `/img` SHALL run before the proxy validates the target, consults a cache, or asks the origin governor for a slot. A request rejected by either SHALL NOT consume an origin in-flight slot, reserve an origin request slot, create or advance origin cooldown state, or write to D1.

#### Scenario: Limited client does not consume origin slots

- **WHEN** a client over its per-client budget requests a proxy URL
- **THEN** the origin governor SHALL not be invoked for that request
- **AND** the origin's spacing, in-flight count and cooldown state SHALL be unchanged

#### Scenario: Cross-site request does not reach the governor

- **WHEN** a request is rejected by the same-site check
- **THEN** the origin governor SHALL not be invoked for that request

#### Scenario: Local rejections are distinguishable

- **WHEN** a proxy request is rejected by the same-site check or the per-client limit
- **THEN** `X-Lidora-Request-Source` SHALL be `same-site-check` or `client-limit`, distinct from `local-gate`, `origin-cooldown` and `url-cooldown`

### Requirement: Identify feed requests without disclosing audience size

Lidora upstream requests SHALL use one descriptive User-Agent whose version matches the application package version and whose information URL points to the public About page. The User-Agent SHALL NOT include subscriber counts or other audience-size estimates, and the application SHALL NOT offer a setting to enable them, because those counts disclose reader activity to feed publishers.

#### Scenario: Feed request identifies Lidora
- **WHEN** Lidora makes an upstream request
- **THEN** its User-Agent SHALL identify Lidora with the current package version and About URL

#### Scenario: Subscriber count is not exposed
- **WHEN** Lidora fetches a feed followed by synced accounts
- **THEN** the User-Agent SHALL NOT include the number of accounts following that URL

### Requirement: Expose permanent feed redirect destinations

When a feed request follows a 301 or 308 redirect, the proxy SHALL expose the validated final URL with the successful feed response. Every redirect destination SHALL continue to pass the existing upstream target validation.

#### Scenario: Unsafe permanent redirect
- **WHEN** a permanent redirect points to a URL that fails upstream target validation
- **THEN** Lidora SHALL reject the redirect and SHALL NOT expose or store that destination

### Requirement: Confirm permanent redirects before changing subscriptions

A local subscription URL SHALL change only after two independent upstream fetches report the same final URL through a chain containing 301 or 308. Cache hits SHALL NOT count as independent observations. Temporary redirects SHALL NOT change a subscription URL.

#### Scenario: Repeated permanent redirect
- **WHEN** two independent feed fetches for the same subscription follow 301 or 308 responses to the same validated final URL
- **THEN** the local subscription SHALL adopt that URL while retaining its stable feed ID

#### Scenario: Cached response does not confirm a redirect
- **WHEN** a feed response with redirect metadata is served from cache
- **THEN** the response SHALL NOT count as a new redirect observation

#### Scenario: Temporary redirect
- **WHEN** a feed fetch follows only temporary redirects
- **THEN** the subscription URL SHALL remain unchanged

### Requirement: Refresh due feeds on arrival

A refresh caused by the reader arriving (launch, return to the page, idle catch-up or reconnection) SHALL fetch every feed whose learned interval has elapsed, and every feed last checked more than an hour ago, without waiting for jitter, using the normal fetch concurrency limit. Overlapping arrival refreshes SHALL NOT fetch a feed twice. A failed feed SHALL still wait for its retry time.

#### Scenario: Launch with overdue feeds
- **WHEN** the app launches with feeds whose learned interval has elapsed
- **THEN** they SHALL start refreshing at once, no more than four at a time
- **AND** feeds checked within the past hour whose learned interval has not elapsed SHALL NOT be fetched

#### Scenario: Return to a quiet feed
- **WHEN** the reader returns and a feed with a 24-hour learned interval was last checked 3 hours ago
- **THEN** the client SHALL request `/feed` for it

#### Scenario: Scheduled run with a quiet feed
- **WHEN** a scheduled refresh runs while the app stays open and the same feed's learned interval has not elapsed
- **THEN** the client SHALL NOT request `/feed` for it

### Requirement: Retry soon when the Lidora server is unreachable

Automatic refreshes SHALL NOT start while the browser reports that it is offline. When a feed request cannot reach the Lidora server, the client SHALL retry after 1 minute, doubling on repeated failures up to the existing ceiling, without jitter. Failures reported by the server SHALL keep their existing backoff.

#### Scenario: Device wakes before its network is ready
- **WHEN** an automatic refresh would start while the browser is offline
- **THEN** no feed SHALL be requested or marked as failed

#### Scenario: Request does not reach the server
- **WHEN** a feed request is rejected by the network
- **THEN** the feed's first retry SHALL be due 1 minute later

### Requirement: Requested refreshes after connection faults
A refresh of the current selection requested while the browser reports that it is offline SHALL request no feed and SHALL mark no feed as failed. When a feed's last request could not reach the Lidora server, a requested refresh SHALL try that feed again before its retry time. Retry times set after a response from the server SHALL still apply.

#### Scenario: Requested while offline
- **WHEN** the user requests a refresh while offline
- **THEN** no feed is requested or marked as failed

#### Scenario: Connection returns
- **WHEN** a refresh failed to reach the server and the user requests another within a minute
- **THEN** the feeds are requested again
