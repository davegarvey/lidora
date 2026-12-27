## Decisions

### Use a fixed one-hour threshold

Coverage already copies the server's poll time into `lastFetched`, so one comparison covers checks by the server and by this browser. The learned interval is not used: it can grow to 24 hours in the browser, which would restore the delay. A fetch updates `lastFetched`, so repeated returns within an hour add no requests.

Alternative: shorten the server's maximum poll interval. Rejected, because it would poll for readers who are away.

## Risks / Trade-offs

- More Worker requests per return for accounts with many quiet feeds. The shared feed cache still absorbs repeated requests for a URL while its copy is fresh.
