## Why

Operating Lidora on Cloudflare Workers incurs D1 write amplification, redundant subrequests, unnecessary Worker invocations, and fixed-cadence polling overhead even when feeds are idle or responses are already cached. Optimizing these paths cuts Cloudflare resource usage substantially without degrading freshness or user experience.

## What Changes

- **Eliminate per-request D1 writes in `origin-governor` and cold-start DDL:** Keep 1s origin spacing and concurrency limits per isolate, only reading/writing D1 `upstream_origin_policy` for `419`/`429` cooldown sharing and resetting `challenge_count` only when positive; fast-path `ensureSchema` checks via `sqlite_master`.
- **Use Workers Rate Limiting bindings for high-frequency sync routes:** Route `/sync/pull`, `/sync/stats/pull`, `/sync/bundle`, `/sync/push`, `/sync/stats/push`, and `/sync/items` through `SYNC_READ_LIMITER`, `SYNC_WRITE_LIMITER`, and `SYNC_ITEMS_LIMITER` bindings when present, falling back to D1.
- **Adaptive feed polling & GUID pre-filtering:** Track `unchanged_streak` on `polled_feeds` to back off unchanged feeds (30m -> 1h -> 2h -> 4h -> 8h -> 12h) and snap back to 30m on new items; honor feed freshness hints (`Cache-Control`, `<ttl>`, `<sy:updatePeriod>`); pre-filter existing GUIDs before `INSERT OR IGNORE`; batch pure-schedule `polled_feeds` updates.
- **Client scheduler & boot-order optimization:** Allow `adaptInterval` to back off quiet feeds (including `304` responses) up to `MAX_LEARNED_INTERVAL_MS` and snap back on new items; await `bootSync()` before `startScheduler()` so `coveredIds` suppresses redundant `/feed` fetches on startup.
- **Edge caching & DNS cache:** Check `memoryFeedStore` before `caches.default` (bounding in-memory feed cache to 12 MiB on Workers); cache DoH target decisions in `caches.default` for 30 minutes; edge-cache successful `/img` responses in `caches.default`.
- **Sync query batching & `/sync/bundle`:** Batch read queries in `/sync/pull` and `/sync/stats/pull`, eliminate N+1 reads in `/sync/stats/push`, short-circuit `/sync/items` when `from >= maxSeq`, support `?covered=0`, and coalesce regular sync pulls into `GET /sync/bundle`.
- **Observability:** Enable Workers Logs and Traces sampling in `wrangler.toml`.

## Capabilities

### Modified Capabilities

- `server-feed-polling`: Adaptive server polling intervals with freshness hints, boot-order deferral to `bootSync()`, and combined `/sync/bundle` pull support.
- `upstream-request-governance`: Isolate-local origin pacing with D1 persistence reserved for `419`/`429` cooldowns, and bidirectional client `adaptInterval` backoff.
- `cloudflare-feed-cache`: Memory-first lookup, `/img` edge caching, DoH target validation caching, and D1 origin-cooldown sharing boundaries.

## Impact

Affects `wrangler.toml`, `server/worker.ts`, `server/handle.ts`, `server/fetch.ts`, `server/origin-governor.ts`, `server/feed-state.ts`, `server/feed-poller.ts`, `server/migrations-poll/0004_adaptive_polling.sql`, `server/sync/schema.ts`, `server/sync/ratelimit.ts`, `server/sync/routes.ts`, `src/feeds/scheduler.ts`, `src/state.tsx`, `src/sync/capabilities.ts`, `src/sync/client.ts`, `src/sync/merge.ts`, and `README.md`.
