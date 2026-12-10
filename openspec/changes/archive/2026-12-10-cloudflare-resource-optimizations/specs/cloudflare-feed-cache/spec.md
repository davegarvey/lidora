## MODIFIED Requirements

### Requirement: Keep storage and endpoint boundaries unchanged

The Worker Cache API feed representation store SHALL store only cacheable `/feed` representations and their metadata. It SHALL not store sync payloads, user reading state, parsed items, or article HTML. `/img` MAY use a separate `/img` cache key namespace in `caches.default`.

#### Scenario: Feed cache does not alter sync data

- **WHEN** a feed response is stored in the Worker Cache API
- **THEN** the response body SHALL not be added to D1 sync tables or sync payloads
- **AND** browser-local parsing and item storage SHALL remain the source of feed items

#### Scenario: Article and image routes do not use the feed cache

- **WHEN** a request targets `/article` or `/img`
- **THEN** the Worker Cache API feed representation store SHALL not be read or written

## REMOVED Requirements

### Requirement: Reserve origin request slots through D1
**Reason**: Per-request D1 writes for healthy origin slot reservations are the single largest source of D1 write amplification; spacing and concurrency are enforced per runtime isolate while D1 persists shared `419`/`429` cooldowns.
**Migration**: Replace per-request D1 slot writes with runtime-local pacing and periodic read-only D1 cooldown checks.

## ADDED Requirements

### Requirement: Coordinate origin cooldowns through D1

The Worker SHALL enforce minimum origin spacing within each runtime isolate without writing to D1 on healthy origins. When D1 is available, the Worker SHALL persist `419` and `429` cooldowns and challenge counts in `upstream_origin_policy` keyed by one-way origin hash, and periodically read D1 cooldown state.

#### Scenario: Healthy origin requests incur no per-request D1 writes

- **WHEN** an upstream request targets an origin with no active cooldown and zero challenge count
- **THEN** the origin governor SHALL enforce runtime-local spacing and concurrency without writing to D1

#### Scenario: Cooldowns and challenges are shared through D1

- **WHEN** an origin returns `419` or `429`
- **THEN** D1 SHALL record the hashed origin cooldown and challenge count
- **AND** other Worker isolates checking D1 cooldown state SHALL honor that cooldown without storing raw URLs or response bodies

#### Scenario: D1 cooldown lookup is unavailable

- **WHEN** D1 cannot be queried
- **THEN** the Worker SHALL apply its runtime-local origin governor and cooldown state

#### Scenario: D1 does not store response bodies

- **WHEN** the Worker records an origin cooldown
- **THEN** D1 SHALL store only hashed origin and policy metadata
- **AND** successful feed, article, and image bodies SHALL remain outside D1

### Requirement: Cache validated images and DNS target checks in the Worker Cache API

When `caches.default` is available, `/img` SHALL cache validated `200` image responses up to 10 MiB under an image-specific namespace and serve hits without contacting upstream, never caching errors. Hostname safety checks MAY be cached in `caches.default` for 30 minutes, and `/feed` lookup SHALL check memory before `caches.default`.

#### Scenario: Validated image hits Worker Cache API

- **WHEN** `/img?url=` receives a request for an image already stored in `caches.default`
- **THEN** the proxy SHALL return the cached image with `X-Lidora-Cache: hit` and the `/img` isolation headers without contacting the upstream origin

#### Scenario: Image error is not cached

- **WHEN** an upstream image request returns `404`, `429`, or a non-image content type
- **THEN** `/img` SHALL NOT write the error response to `caches.default`
