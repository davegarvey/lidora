## 1. D1 Write Elimination, Rate Limiters, Schema Fast-Path & Observability
- [x] Update `server/origin-governor.ts` to keep pacing in-isolate, read D1 cooldowns on a 60s TTL, write D1 only on `419`/`429` or `challenge_count > 0` reset, and fast-path `ensureSchema`.
- [x] Fast-path `ensureSchema` in `server/sync/schema.ts` and `server/feed-state.ts` using `sqlite_master`.
- [x] Add `SYNC_READ_LIMITER`, `SYNC_WRITE_LIMITER`, `SYNC_ITEMS_LIMITER`, and `[observability]` to `wrangler.toml`.
- [x] Wire `SyncLimiters` through `server/worker.ts`, `server/handle.ts`, `server/sync/routes.ts`, and `server/sync/ratelimit.ts`.

## 2. Adaptive Feed Polling, GUID Pre-Filtering & Client Scheduler
- [x] Add `server/migrations-poll/0004_adaptive_polling.sql` and update `tests/poll-db.ts`, `tests/self-hosted-sqlite.test.ts`, and `server/migrations/README.md`.
- [x] Update `server/fetch.ts` for memory-first lookup, 12 MiB Workers cache cap, `X-Lidora-Fresh-Until` header, and `caches.default` DoH target cache.
- [x] Update `server/feed-poller.ts` for adaptive polling (`unchanged_streak`), honoring `X-Lidora-Fresh-Until`, GUID pre-filtering, and batched schedule updates.
- [x] Update `src/feeds/scheduler.ts` for bidirectional `adaptInterval` (including `304` responses) and `src/state.tsx` to await `bootSync()` before `startScheduler()`.

## 3. Edge Caching & Sync Endpoint Efficiency
- [x] Add `caches.default` edge caching for `/img` in `server/handle.ts`.
- [x] Optimize `/sync/pull`, `/sync/stats/pull`, `/sync/stats/push`, `/sync/items`, and add `/sync/bundle` in `server/sync/routes.ts` and `/sync/capabilities`.
- [x] Update `src/sync/capabilities.ts`, `src/sync/client.ts`, and `src/sync/merge.ts` to use `/sync/bundle`.

## 4. Docs, Tests & Verification
- [x] Update `README.md` for adaptive polling, sync rate-limit bindings, and observability.
- [x] Update and expand tests, archive OpenSpec change, and verify `spec:validate`, `typecheck`, `lint`, `test`, and `build`.
