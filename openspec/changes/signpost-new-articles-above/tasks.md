## 1. Preference

- [ ] 1.1 Replace `automaticallyShowNewArticles` with `newArticles: 'wait' | 'add' | 'top'` in `src/db/types.ts`, defaulting to `wait`, and normalise stored settings on load.
- [ ] 1.2 Replace the Appearance switch with a `New articles` segmented control and update its description; keep the existing save-and-revert error handling.
- [ ] 1.3 Update every reader of the old field in `src/state.tsx` and elsewhere.

## 2. Signposting arrivals above

- [ ] 2.1 Track unseen arrival IDs on automatic publications and clear them on non-background publications.
- [ ] 2.2 Compute the count of unseen rows above the viewport on scroll, throttled to an animation frame, and drop IDs once seen or at the top.
- [ ] 2.3 Show `N new above` in the river header slot, with the accessible name, large-count label, go-to-top action, focus move and one announcement per episode.
- [ ] 2.4 Skip anchor restoration when an automatic publication happens with the list at the top.

## 3. Go to top

- [ ] 3.1 Arm a pending jump in `top` mode when unseen arrivals sit above the viewport; run it after three seconds without list input while the list is showing and the document is visible.
- [ ] 3.2 Cancel the pending jump when an article opens; count hidden time as no interaction.

## 4. Tests and wrap-up

- [ ] 4.1 Unit tests for settings normalisation, unseen-arrival bookkeeping, the above-viewport count and the idle jump timing (fake timers).
- [ ] 4.2 Check the header at 320 px and with enlarged text; confirm the toggles do not move.
- [ ] 4.3 Update the README if it describes the switch.
- [ ] 4.4 `npm run typecheck`, `npm run lint`, `npm test`, `openspec validate signpost-new-articles-above --strict`.
