## Decision

Subtract one minute from the posting-rate wait only. Selecting feeds due within the next minute would be simpler, but would also poll feeds before a publisher's freshness period or `Retry-After` had ended.

One minute exceeds the measured gap: feeds are polled between 39.6 and 41.7 seconds after the 10-minute mark, and runs start at about 39 to 40 seconds.

## Trade-off

Replaying real post times with the measured timing gives about 4% more polls, because feeds are again checked as often as the schedule intends.
