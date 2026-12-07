## Context

The browser already receives proxied image candidates. Publisher sizing hints describe the publisher's layout and can overstate the width available in Lidora. The hero fallback currently copies only one URL.

## Goals / Non-Goals

- Give browser image selection the actual reading column width.
- Preserve publisher-provided candidates for a restored lead image by exact URL match.
- Keep the existing proxy budget and preserve access to the source article.

## Decisions

Set the width hint before inserting article HTML and update the attributes in place on resize. Reuse the existing source-set parsing and proxy rewriting. Hide a failed image without removing its figure or caption. Publishers that only expose an oversized original on the page linked by the feed remain accessible through Open original.

## Risks / Trade-offs

Image variants are limited to those the publisher declares on the page being read. Very narrow images nested in wide article content may use a larger candidate than strictly necessary.
