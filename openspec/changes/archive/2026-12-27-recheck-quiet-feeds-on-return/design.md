## Decisions

### One rule for all feeds on arrival

Covered feeds already follow a one-hour rule on arrival. Applying it to every feed removes a special case and covers the feed being viewed as well as All. Learned intervals still govern refreshes while the app stays open, and failed feeds still wait for their retry time.

Alternative: apply it only to the selected feed or tag. Rejected, because with All selected every feed is being viewed.

### Ignore `s-maxage`

`s-maxage` addresses shared caches, which Lidora's technically is, but publishers set values of a month or a year because they purge their own CDN on publication. They cannot purge Lidora's cache. `max-age` states how long a copy that cannot be purged should be kept.

Alternative: use `s-maxage` only when `max-age` is absent. Rejected, because a one-year value would still hold the feed for 24 hours.

## Risks / Trade-offs

- Each arrival can add one `/feed` request per quiet feed per device per hour. The shared cache, the origin governor and the limit of four concurrent fetches still apply.
- Publishers that send only a long `s-maxage` are contacted as often as every 15 minutes, the existing minimum.
