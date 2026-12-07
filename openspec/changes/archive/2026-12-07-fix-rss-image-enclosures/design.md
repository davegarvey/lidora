## Context

The browser and server poller use the shared parser. The parser already picks a thumbnail from media tags or inline images. The image proxy uses one byte cap for declared sizes, streamed bodies and image type detection.

## Goals / Non-Goals

Recover image enclosures through the existing thumbnail field and serve originals up to 20 MiB. Resizing and transcoding are outside this change.

## Decisions

- Try enclosures after the current thumbnail sources. Check the declared MIME type, resolve the URL using the effective XML base and accept HTTP and HTTPS. Keep the first usable candidate.
- Change the shared image cap to 20 MiB. This applies to the existing proxy safeguards across adapters and leaves the feed and article caps at their current values.
- Let regular feed parsing and refresh populate thumbnails. No schema migration is needed.

## Risks / Trade-offs

An individual image may now transfer up to twice as many bytes as before. The proxy still enforces a fixed limit, including when the upstream omits or understates its length.
