# Design

## Reusing records

The list renders with `<For>`, which keys rows by object identity. Reloads read new objects from IndexedDB, so every row was rebuilt. `reuseUnchangedRecords` compares each new record with the presented one and keeps the presented object when all fields match. `lastSeenAt` is ignored because each refresh changes it and the interface never shows it.

## Off-screen rows

First load and filter changes still need new rows. `content-visibility: auto` lets the browser skip those off screen. Their heights are estimates until drawn, so content above the viewport can change size while the reader scrolls. Scroll anchoring hides that change. The rule therefore applies only where `overflow-anchor` is supported; Safari before version 27 keeps full layout.

Row lookups use the row container rather than the article inside it. Measuring inside a skipped row would force its layout.

A smooth scroll can finish off centre when rows above change height on the way. One correction runs at `scrollend`, within two seconds of the last selection key. That limit is below the three-second idle jump, so the two do not compete.

## Alternatives

A virtualised list would create fewer elements, but it breaks find-in-page and needs its own scroll and focus handling.
