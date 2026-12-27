## Decisions

### One rule for all feeds on arrival

Covered feeds already follow a one-hour rule on arrival. Applying it to every feed removes a special case and covers the feed being viewed as well as All. Learned intervals still govern refreshes while the app stays open, and failed feeds still wait for their retry time.

Alternative: apply it only to the selected feed or tag. Rejected, because with All selected every feed is being viewed.

### Ignore `s-maxage`

`s-maxage` addresses shared caches, which Lidora's technically is, but publishers set values of a month or a year because they purge their own CDN on publication. They cannot purge Lidora's cache. `max-age` states how long a copy that cannot be purged should be kept.

Alternative: use `s-maxage` only when `max-age` is absent. Rejected, because a one-year value would still hold the feed for 24 hours.

### Fetch the most overdue feeds first

Checking every feed on arrival delays feeds that post often behind quiet ones when All is selected. Ordering by time since the last check divided by learned interval puts the feeds most likely to have new posts first. The first reconciliation then runs after 250 ms, and later ones keep the 1-second spacing.

### Skip the second size check

Cached and newly stored bodies are already limited to 8 MiB when read. Passing them through a JavaScript transform again used about 45% of the CPU time of a `200` response in a local `workerd` comparison.

Alternative: answer a matching conditional request from cache headers without loading the body. Rejected, because the entry then never reaches memory and repeated requests cost as much as was saved.

## Risks / Trade-offs

- Each arrival can add one `/feed` request per quiet feed per device per hour. The shared cache, the origin governor and the limit of four concurrent fetches still apply.
- CPU time for the feed route rises with the number of feeds checked. On lidora.app a check used about 4 ms for a cached `304` and about 12 ms for a refetch with a body.
- Publishers that send only a long `s-maxage` are contacted as often as every 15 minutes, the existing minimum.
