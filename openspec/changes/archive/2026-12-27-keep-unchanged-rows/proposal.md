# Proposal

## Why

Every list reload rebuilds all rows, even when one article changed. With 500 articles at phone width and 4× CPU slowdown, starring one article froze the page for about 850 ms, and switching a filter froze it for about 800 ms.

## What Changes

- Keep the presented record, and so its row, when a reload returns the same article unchanged.
- Skip layout and painting of off-screen rows in browsers with scroll anchoring.
- Update article ages on a timer, since rows are no longer rebuilt by each reload.
- Re-centre the selected article after keyboard scrolling when row heights settle.

## Capabilities

### Modified Capabilities

- `library-updates`: long lists redraw only what changed.

## Impact

`src/libraryUpdates.ts`, `src/state.tsx`, `src/components/River.tsx`, `src/util/time.ts` and `src/styles.css`. No storage, server or sync change.
