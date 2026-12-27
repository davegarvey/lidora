# Proposal

## Why

Lists show at most 500 articles. Once a list is full, each new article pushes the oldest one out. The client treated that as a removal, so readers with full lists saw `Show updates` instead of `Show N new`.

## What Changes

- Ignore articles pushed past the limit when choosing the pending action's wording.

## Capabilities

### Modified Capabilities

- `library-updates`: the pending action counts additions when the list is full.

## Impact

`src/libraryUpdates.ts`, `src/state.tsx` and a shared limit constant in `src/db/items.ts`.
