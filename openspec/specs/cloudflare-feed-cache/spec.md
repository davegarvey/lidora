# cloudflare-feed-cache Specification

## Purpose

This capability improves feed-cache reuse on Cloudflare Workers without introducing persistent application storage, global coordination, or changes to Lidora's browser-local and sync data model.

## Requirements

### Requirement: Use the Worker Cache API when available

The Worker deployment SHALL use the Cloudflare Cache API as the backing store for successful `/feed` representations when the runtime exposes a usable default cache. The existing runtime-local memory cache SHALL remain available as a fallback and SHALL continue to serve Node/Bun deployments.

#### Scenario: Worker Cache API hit survives isolate replacement

- **WHEN** a successful feed representation has been stored in the Worker Cache API
- **AND** a later request reaches a new Worker isolate in the same cache location before the representation expires
- **THEN** the proxy SHALL be able to serve the cached representation without requiring the in-memory cache from the previous isolate

#### Scenario: Node deployment retains memory behavior

- **WHEN** the server runtime does not expose the Worker Cache API
- **THEN** the proxy SHALL use the existing runtime-local memory cache
- **AND** `/feed` behavior SHALL remain available without a Cloudflare storage binding

### Requirement: Preserve complete URL identity in the Worker cache

The Worker Cache API key SHALL preserve the complete validated upstream feed URL, including meaningful query parameters. The key SHALL be a GET cache key and SHALL not include per-client conditional headers as part of representation identity.

#### Scenario: Query-specific feed representations remain isolated

- **WHEN** two `/feed` requests contain distinct validated upstream query URLs
- **THEN** the Worker cache SHALL use distinct representations
- **AND** a hit for one query URL SHALL not return the other query URL's body

#### Scenario: Client validators do not fragment the Worker cache

- **WHEN** two clients request the same upstream URL with different `If-None-Match` values
- **THEN** both requests SHALL address the same Worker cache representation
- **AND** each client SHALL still receive its own correct `200` or `304` response

### Requirement: Keep internal cache policy separate from browser policy

The representation stored in the Worker Cache API SHALL carry enough metadata to reconstruct `Age`, ETag, Last-Modified and the time at which the representation stops being fresh. Its Cache API lifetime SHALL cover the freshness lifetime plus the 24-hour retention window. The externally returned `/feed` response SHALL retain Lidora's `Cache-Control: no-cache, no-store` policy.

#### Scenario: Cache API expiry is independent of browser caching

- **WHEN** a Worker stores a successful feed representation
- **THEN** the Worker Cache API representation SHALL remain available until 24 hours after its freshness ends
- **AND** the response returned to the browser SHALL not become a browser-persistent shared cache entry solely because of the internal cache policy

#### Scenario: Cache age is restored after in-memory loss

- **WHEN** a cached representation is read from the Worker Cache API after the in-memory state was lost
- **THEN** the proxy SHALL derive its cache age and freshness from stored metadata
- **AND** the returned response SHALL expose the same non-authoritative cache diagnostics as an in-memory hit

#### Scenario: Entry without freshness metadata

- **WHEN** a Worker Cache API entry lacks freshness metadata
- **THEN** the proxy SHALL treat it as a miss

### Requirement: Fall back safely when Cache API operations fail

Cache API availability, read, and write failures SHALL not make `/feed` unavailable. A failed cache read SHALL proceed to upstream revalidation, and a failed cache write SHALL still return the successful upstream response while retaining any runtime-local cache state that can be used.

#### Scenario: Cache API write failure does not fail the feed request

- **WHEN** upstream returns a cacheable successful feed but the Worker Cache API rejects the write
- **THEN** `/feed` SHALL return the successful feed response
- **AND** the proxy SHALL retain or use the runtime-local fallback where possible

#### Scenario: Cache API is unavailable outside Workers

- **WHEN** the runtime does not provide `caches.default`
- **THEN** the proxy SHALL not attempt a Worker-specific cache operation
- **AND** the existing memory-cache path SHALL handle the request

### Requirement: Preserve runtime-local coordination boundaries

Successful feed representations SHALL remain data-center-local when stored in
the Worker Cache API, and in-flight successful revalidation MAY remain
runtime-local. When D1 is available, failure status and retry timing SHALL be
shared across Worker requests and isolates using hashed complete upstream URLs.
The shared failure state SHALL not store feed bodies or become part of sync
data. A cache miss in another Cloudflare data center MAY perform its own
successful upstream request.

#### Scenario: Cache locations miss independently

- **WHEN** the same feed representation is absent from two Cloudflare cache locations
- **THEN** each location MAY perform one local revalidation
- **AND** the proxy SHALL continue to return correct feed representations without treating the locations as a single strongly consistent cache

#### Scenario: Failure cooldown is shared through D1

- **WHEN** one Worker request records a `4xx` or `5xx` upstream failure for a URL
- **AND** another isolate receives the same URL before the retry timestamp
- **THEN** the second isolate SHALL honor the shared cooldown
- **AND** it SHALL not request the upstream URL

#### Scenario: Rate-limit state remains local

- **WHEN** the Worker has no usable D1 binding
- **THEN** failure suppression SHALL remain runtime-local
- **AND** the feed proxy SHALL retain its existing memory and Worker Cache API fallbacks

### Requirement: Keep storage and endpoint boundaries unchanged

The Worker Cache API feed representation store SHALL store only cacheable `/feed` representations and their metadata. It SHALL not store sync payloads, user reading state, parsed items, or article HTML. `/img` MAY use a separate `/img` cache key namespace in `caches.default`.

#### Scenario: Feed cache does not alter sync data

- **WHEN** a feed response is stored in the Worker Cache API
- **THEN** the response body SHALL not be added to D1 sync tables or sync payloads
- **AND** browser-local parsing and item storage SHALL remain the source of feed items

#### Scenario: Article and image routes do not use the feed cache

- **WHEN** a request targets `/article` or `/img`
- **THEN** the Worker Cache API feed representation store SHALL not be read or written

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
