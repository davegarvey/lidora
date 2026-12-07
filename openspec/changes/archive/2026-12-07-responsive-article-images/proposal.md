## Why

Article images are constrained to the reading column, yet publisher sizing hints can cause the browser to request much larger files. When the image proxy refuses an oversized original, the reader should retain the surrounding article and its link to the publisher.

## What Changes

- Let the browser use publisher-provided image variants with a size hint based on Lidora's reading column.
- Retain same-image variants when extraction restores a lead image.
- Keep captions and the original article link available when an inline image fails.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `article-reader` describes responsive image selection and the unavailable image fallback.

## Impact

Affects feed HTML, extracted articles, cached article HTML and the reading view. The existing image proxy limit continues to apply.
