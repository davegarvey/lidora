# Proposal

## Why

The browser's Back is the main way out of a screen on phones, through the Android button or gesture and the iOS edge swipe. In Lidora it often did nothing or left the app. Closing an article with the in-app Back button rewrote its history entry instead of leaving it, so each article closed that way added a Back press with no effect. The feed drawer, search and other modals had no history entry, so Back left the app while they were open. Choosing a feed also added none, so Back could not return to the previous list.

## What Changes

- Closing an article in the app goes back to the list entry below it.
- An open drawer, modal or QR scanner holds a history entry, and Back closes it. Closing it in the app removes the entry.
- On narrow screens, choosing a feed or tags adds a history entry, and Back returns to the previous selection.

## Capabilities

### New Capabilities

- `back-navigation`: what the browser's Back does with articles, overlays and list selections.

## Impact

`src/overlayHistory.ts`, `src/routing.ts`, `src/state.tsx`, `src/App.tsx`, `src/components/QrScannerOverlay.tsx`. No stored data, server or sync change.
