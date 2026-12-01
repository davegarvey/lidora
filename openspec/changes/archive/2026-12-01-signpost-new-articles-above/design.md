## Context

`reloadItems` in `src/state.tsx` either holds a background result (`Wait`) or publishes it and restores the first visible article by ID and pixel offset (automatic). The header already has an action slot between the list title and its toggles, used by `Show N new` and styled as an underlined button. Idle detection (`isIdle`, catch-up) exists, but its threshold is minutes and suits refresh gating, not a three-second scroll decision.

## Decisions

### One preference with three values

`newArticles: 'wait' | 'add' | 'top'` replaces the boolean. A separate "go to top" switch would only be meaningful when the other is on, which is harder to explain than three named choices. Settings are normalised on load: `automaticallyShowNewArticles: true` becomes `add`, anything else `wait`, and the old key is dropped on the next save. The preference stays local to the device.

### Count what is above the viewport, not what arrived

On each automatic publication the client records the IDs that were not in the previous presentation and adds them to an "unseen arrivals" set. The header count is the number of rows in that set whose bottom edge is above the top of the visible list area (below the top bar, or the list header where it is sticky). It is recomputed on scroll, throttled to one animation frame. IDs leave the set once their row has been within the viewport, or when the list scrolls to the top. In `For you` order arrivals can land below the reader; those are not counted, so the action never sends the reader up for nothing.

The set is cleared on any non-background publication (scope or filter change, explicit refresh, Show) and is not persisted.

### Reuse the header slot and Show styling

`N new above` uses the existing `library-update-action` button. Visible text is `N new above`; above 99 it reads `New above`. The accessible name is `N new articles above, go to top`. Activation scrolls the list to the top without smooth scrolling, matching Show, and moves focus to the first article control. `Wait` mode's `Show N new` and this action never appear together, because they belong to different modes.

On phone widths the list header is static and scrolls away with the list, so a header action would be out of sight exactly when articles are above the reader. There, list actions (this one and `Show N new`) render in the top bar's status slot while the list is showing, and the header copy is hidden. They are rendered only while the list view is showing, so the reading chrome stays free of list actions.

Announcements reuse the existing polite live source: once when the action first appears in an episode, not on each count change.

### At the top, show arrivals in view

If the list's scroll position is zero when an automatic publication happens, the client skips anchor restoration so the new articles are visible. Otherwise the existing anchor and focus restoration apply unchanged.

### Go to top waits for three seconds without interaction

In `top` mode, a publication that leaves unseen arrivals above the viewport arms a pending jump. The jump runs once the list has had no scroll, wheel, pointer, touch or key input for three seconds, the list view is showing and the document is visible. Any input restarts the wait. Opening an article cancels the pending jump; the header action remains. Time spent hidden counts as no interaction, so a publication on return after an absence jumps at once.

The jump uses instant scrolling, does not move keyboard focus and clears the unseen set. Reduced motion needs no special case because the scroll is instant.

## Risks

- A jump can still surprise a reader who pauses on a headline for three seconds. This is the behaviour the reader opted into, and `Add` remains for those who do not want it.
- Counting by row geometry depends on rendered rows. The river renders every row, so this holds; a future virtualised list would need the count computed from indices.
