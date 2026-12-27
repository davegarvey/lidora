## Context

Polling accounts for most of the Worker's recorded CPU time, and parsing changed bodies accounts for most of that. More frequent checks across the board would shorten delays at a proportional cost, so the aim is to place a similar number of checks better.

## Decisions

### Scale the wait with the square root of the posting rate

For a fixed number of checks, total delay across posts is lowest when each feed's check frequency is proportional to the square root of its posting rate. The wait is `sqrt(2 × 100 min × 1 day / posts per day)`, limited to 30 minutes–6 hours. A feed with two posts a day or fewer waits up to 6 hours, one with 8 a day about 3 hours and one with 80 a day an hour.

Scaling directly with the rate was rejected because it gives most checks to feeds that are already prompt.

### Keep one decaying average

The rate is an exponentially decaying average with a 14-day time constant. It needs two columns and constant work per poll, and it adds no query. An hour-of-day profile improved the replay little and was left out.

### React to a quiet feed that starts posting

The average alone responds slowly to a change. After a new post the wait is limited to 90 minutes, then 3 and 6 hours as polls find nothing further. This uses the existing `unchanged_streak` column.

### Keep busy feeds as prompt as before

Busy feeds post in bursts, so the square-root rule alone doubled their average delay in the replay, from about 20 to 40 minutes. Feeds with at least 12 posts a day therefore start at 30 minutes after a new post, as before, and double up to the wait their rate gives. This keeps their delay at its previous level and accounts for most of the added cost: modelled polling CPU time rises by 19% for the live feeds and falls by 6% for a set of public feeds.

### Set a 6-hour maximum

A long-run average cannot predict when a quiet feed will resume, so the maximum applies regardless of the estimate. Halving the previous maximum costs little because quiet feeds are cheap to check while unchanged.

### Count only recent posts

Expired items are stored again when a changed body still lists them. Counting those would make a quiet feed look busy, so entries dated before the 7-day retention cutoff do not count. Undated entries cannot be placed in time, so a batch of them counts once.

## Risks and trade-offs

- Polling uses somewhat more CPU time for a library with several busy feeds, in exchange for roughly half the average delay elsewhere.
- The replay omits failures and upstream freshness hints, and models rather than measures CPU time.

## Migration

`0005_post_rates.sql` adds the columns and seeds existing feeds from retained items of the last 7 days. It runs before the Worker deploys; the previous Worker ignores the new columns.
