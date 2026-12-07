## Why

NASA's Image of the Day feed attaches photos as RSS enclosures, which Lidora currently misses when choosing a thumbnail. Some of the originals also exceed the image proxy's 10 MiB limit, leaving otherwise valid photos unavailable in Lidora.

## What Changes

- Use the first valid RSS image enclosure as a thumbnail fallback.
- Raise the image proxy cap to 20 MiB and retain enforcement for both declared and streamed sizes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `feed-image-thumbnails`: Use RSS image enclosures when existing image sources yield no thumbnail.
- `hero-image-injection`: Include the enclosure fallback in the stored thumbnail contract.
- `secure-upstream-fetch`: Allow image responses up to 20 MiB.

## Impact

The shared feed parser, existing thumbnail consumers, image proxy, and README are affected.
