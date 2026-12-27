# Design

## Score

The unit is one freshness half-life, three days. An article scores its feed's preference, minus its age, minus one for each showing. Feed preference is the base-2 logarithm of the feed's open rate over the average rate, smoothed with 10 average articles and bounded at 1.5. More and Less add or subtract one.

Open rates use the last 60 days. An unopened article counts only after two days in the library. Articles already more than a week old on arrival never count as ignored, so the back catalogue of a new subscription does not count against it.

Each appearance of a feed in the previous 10 rows costs its next article 0.75.

## Why record what was shown

Replays with invented readers compared the parts separately. A slower fade without this record kept offering the same articles: about half of the rows had been shown before, and the reader found fewer new articles than in Latest. Counting showings had the largest effect. The replays assume a reader does not open an article they have already passed over, so they show how the order behaves rather than how much a reader will like it.

A row counts once it has been at least half visible for a second while the page is visible, and at most once an hour. Both orders record showings. Records are local, are not synced, and are dropped 60 days after the last showing. If sync gives a feed a new identity, its records no longer match and its articles count as unseen.

## A stable list

The score changes with time and with each showing, so re-ranking on every background reload would move rows under the reader. Background reloads therefore keep the presented order and admit only articles that were not in the library when the list was built. Refresh, Show, a changed filter or order, More and Less, and reopening the app rebuild it.

## Not included

Matching the wording of articles the reader opens was tested and left out of scope.
