## Why

With `Automatically show new articles` on, a background update inserts articles above the reader and holds the first visible article in place. The activity icon stops and nothing else changes, so the reader cannot tell that articles have arrived until they scroll up. The manual mode signposts held arrivals with `Show N new`; the automatic mode has no equivalent.

Readers who want the newest articles in front of them have to scroll up after every update. There is no option to return to the top on their behalf.

## What Changes

- While new articles sit above the viewport in automatic mode, the article list header shows `N new above` in the slot used by `Show N new`. Activating it reveals the list from the top. The count falls as the reader scrolls past those articles and the action disappears once none remain above the viewport.
- The `Automatically show new articles` switch becomes a three-way `New articles` preference: `Wait` (today's default), `Add` (today's switch turned on) and `Go to top`.
- `Go to top` publishes arrivals like `Add`, then scrolls the list to the top once the reader has not interacted with it for three seconds. It never interrupts an open article.
- When the list is already at the top, automatic arrivals appear in view instead of being inserted above the viewport.
- No new persistent control is added to the river.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `library-updates`: automatic arrivals above the viewport are signposted, a list at the top shows arrivals in view, and a go-to-top mode is added.
- `settings-page`: the automatic-arrivals switch becomes a three-way preference.

## Impact

- `src/db/types.ts`: `automaticallyShowNewArticles` is replaced by `newArticles: 'wait' | 'add' | 'top'`. Stored settings are moved forward on load (`true` becomes `add`, otherwise `wait`).
- `src/state.tsx`: publication tracks newly added IDs, the go-to-top idle timer and the at-top case.
- `src/components/RiverHeader.tsx`, `src/components/River.tsx`: the header action and the scroll-driven count.
- `src/settings/AppearanceSection.tsx`: the segmented control.
- README, if it describes the switch.
