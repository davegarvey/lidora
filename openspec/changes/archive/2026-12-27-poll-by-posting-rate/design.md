## Context

Polling accounts for most of the Worker's recorded CPU time, and parsing changed bodies accounts for most of that. More frequent checks across the board would shorten delays at a proportional cost, so the aim is to place a similar number of checks better.

## Decisions

### Scale the wait with the square root of the posting rate

For a fixed number of checks, total delay across posts is lowest when each feed's check frequency is proportional to the square root of its posting rate. The wait is `sqrt(2 × 60 min × 1 day / posts per day)`, limited to 30 minutes–6 hours. A daily feed waits about 6 hours and a feed with 20 posts a day about 1.5 hours.

Scaling directly with the rate was rejected because it gives most checks to feeds that are already prompt.

### Keep one decaying average

The rate is an exponentially decaying average with a 14-day time constant. It needs two columns and constant work per poll, and it adds no query. An hour-of-day profile improved the replay little and was left out.

### React to a quiet feed that starts posting

The average alone responds slowly to a change. After a new post the wait is limited to 90 minutes, then 3 and 6 hours as polls find nothing further. This uses the existing `unchanged_streak` column.

### Set a 6-hour maximum

A long-run average cannot predict when a quiet feed will resume, so the maximum applies regardless of the estimate. Halving the previous maximum costs little because busy feeds are checked less often in return.

### Count only recent posts

Expired items are stored again when a changed body still lists them. Counting those would make a quiet feed look busy, so entries dated before the 7-day retention cutoff do not count. Undated entries cannot be placed in time, so a batch of them counts once.

## Risks and trade-offs

- Feeds with 20 or more posts a day are checked less often. Their average delay rises from roughly 20–30 minutes to 40–55 minutes in the replay.
- The replay omits failures and upstream freshness hints, and models rather than measures CPU time.

## Migration

`0005_post_rates.sql` adds the columns and seeds existing feeds from retained items of the last 7 days. It runs before the Worker deploys; the previous Worker ignores the new columns.
