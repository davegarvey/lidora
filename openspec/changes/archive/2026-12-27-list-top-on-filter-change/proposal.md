# Proposal

## Why

Turning on Unread or Starred, or changing the article order, partway down a list left the reader at the old scroll position, in the middle of a different list. Choosing a feed or tag already starts from the top.

## What Changes

- Show the list from the top when the Unread or Starred filter or the article order changes.

## Capabilities

### Modified Capabilities

- `library-updates`: filter and order changes show the list from the top.

## Impact

`src/state.tsx`.
